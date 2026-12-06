import { Actor } from 'apify';
import { chromium } from 'playwright';
import { grailedState, openSession, sealSession, loginWithEmail } from './session.mjs';

const API='https://japansterdam-api.sam-jesse.workers.dev/grailed/worker';
const GRAILED='https://www.grailed.com';
await Actor.init();
let browser;
let diagnosticOnly=false;
let authenticating=false;
let phase='input';
try {
 const input=await Actor.getInput();
 if(input?.connectionTest===true){
  const res=await fetch(API+'/health',{method:'POST',headers:{Authorization:'Bearer '+input.bridgeToken},signal:AbortSignal.timeout(30000)});
  if(!res.ok)throw new Error('Backend connection failed.');
  const result=await res.json();
  if(result.authenticated!==true)throw new Error('Backend authentication was not verified.');
  await Actor.pushData({connectionTest:'authenticated',enabled:result.enabled});
  await Actor.exit();
 }
 diagnosticOnly=input?.selfTest===true;
 if(diagnosticOnly){
  browser=await chromium.launch({headless:true,executablePath:process.env.APIFY_CHROME_EXECUTABLE_PATH});
  const probe=await browser.newPage();
  await probe.setContent('<title>Japansterdam bridge test</title>');
  if(await probe.title()!=='Japansterdam bridge test')throw new Error('Browser self-test failed.');
  await Actor.pushData({selfTest:'browser-ready',version:browser.version()});
  await browser.close();
  await Actor.exit();
 }

 if(!input?.bridgeToken)throw new Error('Configure the private bridge token before running.');
 authenticating=input.authenticateOnly===true;
 phase='session_store';
 const sessionStore=await Actor.openKeyValueStore('japansterdam-grailed-auth-v1');
 // A fresh login explicitly replaces an expired session; normal runs never log in with a password.
 let state;
 if(!authenticating){
  const record=await sessionStore.getValue('SESSION');
  state=record?openSession(record,input.bridgeToken):grailedState(JSON.parse(input.storageState||'null'));
 }
 phase='browser_launch';
 browser=await chromium.launch({headless:true,executablePath:process.env.APIFY_CHROME_EXECUTABLE_PATH});
 const context=await browser.newContext(state?{storageState:state}:{});
 const page=await context.newPage();
 page.setDefaultTimeout(15000);
 let saleIds,activeIds;
 async function call(path,payload={}){
  const res=await fetch(API+path,{method:'POST',headers:{Authorization:'Bearer '+input.bridgeToken,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(30000)});
  if(!res.ok)throw new Error('Bridge request failed ('+res.status+'). Check the bridge status in Japansterdam.');
  return res.json();
 }
 if(authenticating){
  phase='backend_health';
  await call('/health'); // Check backend credentials without enabling stock actions.
  await loginWithEmail(page,input.grailedEmail,input.grailedPassword,value=>{phase=value;});
 }
 async function ownedIds(path,heading) {
  await page.goto(GRAILED+path,{waitUntil:'domcontentloaded',timeout:45000});
  await page.getByRole('heading',{name:heading,exact:true}).waitFor();
  // Identity and seller controls are required, so an anonymous/public page cannot report a sale.
  await page.locator('a[href="/Japansterdam/feedback"]').waitFor();
  const ids=new Set();
  for(let n=0;n<10;n++){
   for(const href of await page.locator('main a[href*="/listings/"]').evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href')))){
    const id=href.match(/\/listings\/(\d+)/)?.[1];if(id)ids.add(id);
   }
   const next=page.getByRole('link',{name:'Next',exact:true});
   if(!await next.count()||!await next.isVisible())break;
   await next.click();await page.getByRole('heading',{name:heading,exact:true}).waitFor();
  }
  return ids;
 }
 async function statuses() {
  phase='verify_sold_overview';
  saleIds=await ownedIds('/sell/sold','Sold');
  phase='verify_active_overview';
  activeIds=await ownedIds('/sell/for-sale','For Sale');
 }
 await statuses(); // Fail before claiming work if the cloud browser is not authenticated.
 // Do not persist unrelated third-party browsing data or plaintext session tokens.
 const captured=await context.storageState();
 phase='save_encrypted_session';
 const cleanState=grailedState({cookies:captured.cookies.filter(c=>/^\.?([\w-]+\.)*grailed\.com$/i.test(c.domain)),origins:captured.origins.filter(o=>o.origin===GRAILED)});
 await sessionStore.setValue('SESSION',sealSession(cleanState,input.bridgeToken));
 if(authenticating){
  await Actor.pushData({authentication:'authenticated',account:'Japansterdam',activeListings:activeIds.size,soldListings:saleIds.size,inventoryActions:false});
  await browser.close();browser=undefined;
  await Actor.exit();
 }
 for(let i=0;i<Math.min(Number(input.maxJobs)||12,30);i++){
  const {job}=await call('/claim');if(!job)break;
  let result;
  try {
   if(job.kind==='check'){
    result=saleIds.has(job.listingId)?{status:'sold',listingId:job.listingId,evidence:'authenticated_sold_list'}:
     activeIds.has(job.listingId)?{status:'available'}:{status:'unknown',message:'Listing is absent from the scanned For Sale and Sold pages. Review it manually.'};
   }else if(input.readOnly!==false){
    result={status:'unknown',message:'Read-only run. Removal/draft requires a reviewed write-enabled worker.'};
   }else if(job.kind==='delist'){
    if(saleIds.has(job.listingId))result={status:'sold',listingId:job.listingId,evidence:'authenticated_sold_list'};
    else {
     const u=new URL(job.url);
     if(u.origin!==GRAILED||!u.pathname.startsWith('/listings/'+job.listingId))throw new Error('Listing identity does not match.');
     await page.goto(job.url,{waitUntil:'domcontentloaded'});
     // Edit proves the logged-in user owns this particular listing.
     await page.getByRole('link',{name:'Edit',exact:true}).waitFor();
     const dialog=page.getByRole('dialog');
     await page.getByRole('button',{name:'Delete',exact:true}).click();
     await Promise.race([
      dialog.waitFor({state:'visible'}),
      page.waitForURL(/\/sell\/for-sale(?:\?|$)/)
     ]);
     if(await dialog.count()){
      const confirmation=dialog.getByRole('button',{name:/^(Delete|Delete listing|Yes, delete)$/i});
      if(await confirmation.count()!==1)throw new Error('Deletion confirmation changed. Review manually.');
      await confirmation.click();
     }
     activeIds=await ownedIds('/sell/for-sale','For Sale');
     if(activeIds.has(job.listingId))throw new Error('Listing removal could not be confirmed.');
     // Seller overview absence alone does not establish a sale.
     result={status:'delisted',message:'Owner delete action completed and listing is absent from For Sale.'};
    }
   }else if(job.kind==='draft'){
    const p=job.payload;
    if(!p.priceUSD||!p.images?.length)throw new Error('Draft needs USD price and photos.');
    await page.goto(GRAILED+'/sell/new',{waitUntil:'domcontentloaded'});
    await page.getByRole('textbox',{name:'Item name',exact:true}).fill(p.title.slice(0,100));
    await page.getByRole('textbox',{name:'Add details about condition, how the garment fits, additional measurements, shipping policies, retail price, link to retail page, etc',exact:true}).fill(p.description);
    await page.getByRole('textbox',{name:'Price (USD)',exact:true}).fill(String(p.priceUSD));
    // Draft only. Category, designer, shipping, origin and size remain subject to seller review.
    const files=[];
    for(const src of p.images.slice(0,9)){
     const u=new URL(src);
     if(u.protocol!=='https:'||!['japansterdam.com','www.japansterdam.com','japansterdam-api.sam-jesse.workers.dev'].includes(u.hostname))throw new Error('Unexpected image host.');
     const res=await fetch(src,{redirect:'error',signal:AbortSignal.timeout(30000)});
     if(!res.ok||!res.headers.get('content-type')?.startsWith('image/'))throw new Error('Product image unavailable.');
     const buffer=Buffer.from(await res.arrayBuffer());
     if(buffer.length>8*1024*1024)throw new Error('Image exceeds upload limit.');
     files.push({name:'photo-'+files.length+'.jpg',mimeType:res.headers.get('content-type').split(';')[0],buffer});
    }
    const upload=page.locator('input[type="file"]');
    if(await upload.count()!==1)throw new Error('Photo upload control changed. Review manually.');
    await upload.setInputFiles(files);
    await page.getByRole('button',{name:'Save as Draft',exact:true}).click();
    await page.goto(GRAILED+'/sell/drafts',{waitUntil:'domcontentloaded'});
    const draft=page.getByRole('link').filter({hasText:p.title.slice(0,100)});
    if(await draft.count()!==1)throw new Error('Draft may have been saved. Check Drafts before trying again.');
    const href=await draft.getAttribute('href');
    if(!/^\/listings\/\d+(?:-[\w-]+)?$/.test(href||''))throw new Error('Draft saved; copy its listing URL into Japansterdam.');
    result={status:'draft',url:GRAILED+href,message:'Draft saved. Review Grailed category, designer, size, origin and shipping before publishing.'};
   }
  }catch{
   result={status:'error',message:'Grailed action could not be verified. Check login and the listing manually before retrying.'};
  }
  await call('/complete',{id:job.id,lease:job.lease,...result});
  await Actor.pushData({jobId:job.id,slug:job.slug,kind:job.kind,status:result.status});
 }
}catch(error){
 if(diagnosticOnly)console.error('Browser self-test: '+error.message);
 if(browser)await browser.close();
 if(authenticating)await Actor.pushData({authentication:'not_verified',phase,inventoryActions:false,errorType:['Error','TypeError','TimeoutError','ApifyApiError'].includes(error?.constructor?.name)?error.constructor.name:'Error',httpStatus:Number(error?.statusCode)||null,...(phase==='login_open_form'&&error.publicLoginDiagnostic?{publicLoginDiagnostic:error.publicLoginDiagnostic}:{}),message:'Login could not be verified. Check the reported phase. No credentials or raw error details are logged.'});
 await Actor.fail('Bridge could not start or complete. Check the encrypted login, worker token and Japansterdam status. No run input is logged.');
}
if(browser)await browser.close();
await Actor.exit();
