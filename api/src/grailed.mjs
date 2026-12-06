// Private inventory bridge. The worker credential can only claim and finish Grailed jobs.
const enc = new TextEncoder();
const hash = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)))].map(b=>b.toString(16).padStart(2,'0')).join('');
const sql = (env,query,...args) => env.DB.prepare(query).bind(...args);
const response = data => Response.json(data,{headers:{'Cache-Control':'no-store'}});
function fail(status,message) { const e=new Error(message); e.name='GrailedError';e.status=status;throw e; }
async function body(request) {
 const text=await request.text();
 if(text.length>100000)fail(413,'Request too large.');
 try { return JSON.parse(text); } catch { fail(400,'Expected JSON.'); }
}
export function listingIdentity(value) {
 if(!value)return {url:'',id:null};
 let u;try{u=new URL(value);}catch{fail(400,'Enter a Grailed listing URL.');}
 const match=u.pathname.match(/^\/listings\/(\d+)(?:-[a-zA-Z0-9-]+)?\/?$/);
 if(u.protocol!=='https:'||!['grailed.com','www.grailed.com'].includes(u.hostname)||u.port||u.username||u.password||!match)fail(400,'Use an https://www.grailed.com/listings/… URL.');
 return {url:'https://www.grailed.com'+u.pathname.replace(/\/$/,''),id:match[1]};
}
export function listingPackage(p,usdPrice) {
 const plain=String(p.description||'').replace(/<\/(?:p|li|h[1-6])>/gi,'\n\n').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;/g,"'").trim();
 const measurements=Object.entries(p.measurements||{}).filter(([,v])=>typeof v==='number').map(([k,v])=>k+': '+v+' cm').join('\n');
 const description=[plain,'Label size: '+p.size,p.fitsLike?.length?'Fits like: '+p.fitsLike.join(' / '):'', 'Condition: '+p.condition+'. '+(p.conditionNotes||''),measurements].filter(Boolean).join('\n\n');
 const images=(p.images||[]).map(src=>new URL(src,'https://japansterdam.com').href).filter(src=> {
  const u=new URL(src);return u.protocol==='https:'&&['japansterdam.com','www.japansterdam.com','japansterdam-api.sam-jesse.workers.dev'].includes(u.hostname);
 });
 return {sku:p.slug,title:p.name,brand:p.brand,category:p.category,labelSize:p.size,fitsLike:p.fitsLike||[],description,priceUSD:usdPrice||null,shopPriceEUR:p.price,images,measurements:p.measurements||{},condition:p.condition};
}
async function enqueue(env,slug,kind,link,payload={}) {
 const id=crypto.randomUUID(),time=Date.now();
 await sql(env,'INSERT OR IGNORE INTO grailed_jobs(id,slug,kind,listing_url,payload,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',id,slug,kind,link?.listing_url||'',JSON.stringify(payload),time,time).run();
 return {ok:true};
}
export async function grailedAdmin(request,env) {
 const path=new URL(request.url).pathname,method=request.method;
 if(path==='/admin/grailed'&&method==='GET'){
  const [settings,links,jobs]=await Promise.all([
   sql(env,"SELECT enabled,task_id,last_contact,token_hash!='' AS configured FROM grailed_settings WHERE id='main'").first(),
   sql(env,'SELECT * FROM grailed_links').all(),sql(env,'SELECT id,slug,kind,state,attempts,detail,created_at,updated_at FROM grailed_jobs ORDER BY created_at DESC LIMIT 100').all()
  ]);
  return response({settings,links:links.results,jobs:jobs.results});
 }
 if(path==='/admin/grailed/settings'&&method==='POST'){
  const input=await body(request);
  if(input.rotateToken===true){
   const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
   await sql(env,"UPDATE grailed_settings SET token_hash=?,enabled=0 WHERE id='main'",await hash(token)).run();
   return response({token});
  }
  const settings=await sql(env,"SELECT * FROM grailed_settings WHERE id='main'").first();
  if(input.enabled===true&&!settings.token_hash)fail(400,'Create a worker token first.');
  const taskId=typeof input.taskId==='string'?input.taskId.trim():settings.task_id;
  if(taskId&&!/^[a-zA-Z0-9_-]{1,100}$/.test(taskId))fail(400,'Enter an Apify task ID.');
  await sql(env,"UPDATE grailed_settings SET enabled=?,task_id=? WHERE id='main'",input.enabled===true?1:0,taskId).run();
  return response({ok:true});
 }
 const match=path.match(/^\/admin\/grailed\/products\/([^/]+)(?:\/(package|queue))?$/);
 if(!match)return null;
 const slug=decodeURIComponent(match[1]),row=await sql(env,'SELECT data FROM products WHERE slug=?',slug).first();
 if(!row)fail(404,'Product not found.');
 const product=JSON.parse(row.data),link=await sql(env,'SELECT * FROM grailed_links WHERE slug=?',slug).first();
 if(match[2]==='package'&&method==='GET')return response(listingPackage(product,link?.usd_price));
 if(!match[2]&&method==='PUT'){
  const input=await body(request),identity=listingIdentity(input.url);
  const price=input.priceUSD===''||input.priceUSD==null?null:Number(input.priceUSD);
  if(price!==null&&(!Number.isFinite(price)||price<=0||price>100000))fail(400,'Enter a valid USD price.');
  if(identity.id&&await sql(env,'SELECT slug FROM grailed_links WHERE listing_id=? AND slug!=?',identity.id,slug).first())fail(409,'This listing is already linked to another piece.');
  if(link&&link.listing_url!==identity.url&&await sql(env,"SELECT id FROM grailed_jobs WHERE slug=? AND state='running'",slug).first())fail(409,'Wait until the running job completes before changing its link.');
  await env.DB.batch([
   sql(env,"UPDATE grailed_jobs SET state='canceled',detail='Listing link changed',updated_at=? WHERE slug=? AND state='queued' AND listing_url!=?",Date.now(),slug,identity.url),
   sql(env,"INSERT INTO grailed_links(slug,listing_url,listing_id,usd_price,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET listing_url=excluded.listing_url,listing_id=excluded.listing_id,usd_price=excluded.usd_price,state=CASE WHEN listing_url=excluded.listing_url THEN state ELSE 'unverified' END,error='',updated_at=excluded.updated_at",slug,identity.url,identity.id,price,Date.now())
  ]);
  if(identity.url)await enqueue(env,slug,product.sold||product.active===false?'delist':'check',{listing_url:identity.url});
  return response({ok:true});
 }
 if(match[2]==='queue'&&method==='POST'){
  const {kind,reviewed}=await body(request);
  if(!['check','delist','draft'].includes(kind))fail(400,'Unknown action.');
  if(kind!=='draft'&&!link?.listing_url)fail(400,'Link the Grailed listing first.');
  if(kind==='draft'&&reviewed!==true&&await sql(env,"SELECT id FROM grailed_jobs WHERE slug=? AND kind='draft' AND state='blocked'",slug).first())fail(409,'Check Grailed Drafts for an existing draft before retrying. Confirm review to queue again.');
  if(kind==='draft'&&(product.sold||product.active===false))fail(409,'Only available pieces can be drafted.');
  if(kind==='draft'&&link?.listing_url)fail(409,'This piece already has a linked listing.');
  if(kind==='draft'&&!link?.usd_price)fail(400,'Set the Grailed USD price first.');
  if(kind==='delist'&&!product.sold&&product.active!==false)fail(409,'Mark the piece sold or inactive before removing its listing.');
  return response(await enqueue(env,slug,kind,link,kind==='draft'?listingPackage(product,link?.usd_price):{}));
 }
 return null;
}
async function authenticate(request,env,allowPaused=false) {
 const token=(request.headers.get('Authorization')||'').replace(/^Bearer /,'');
 const settings=await sql(env,"SELECT * FROM grailed_settings WHERE id='main'").first();
 if(!settings?.token_hash||await hash(token)!==settings.token_hash)fail(401,'Invalid bridge credential.');
 if(!settings.enabled&&!allowPaused)fail(409,'Bridge is paused.');
 await sql(env,"UPDATE grailed_settings SET last_contact=? WHERE id='main'",Date.now()).run();
 return settings;
}
export async function grailedWorker(request,env) {
 if(request.method!=='POST')fail(405,'POST required.');
 const path=new URL(request.url).pathname,time=Date.now();
 const settings=await authenticate(request,env,path==='/grailed/worker/health');
 if(path==='/grailed/worker/health')return response({authenticated:true,enabled:!!settings.enabled});
 if(path==='/grailed/worker/claim'){
  // A timed-out draft may already exist on Grailed. Require review before recreating it.
  await sql(env,"UPDATE grailed_jobs SET state=CASE WHEN kind='draft' OR attempts>=3 THEN 'blocked' ELSE 'queued' END,detail='Previous run expired; check Grailed before retrying drafts.',updated_at=? WHERE state='running' AND lease_until<?",time,time).run();
  await sql(env,"INSERT OR IGNORE INTO grailed_jobs(id,slug,kind,listing_url,created_at,updated_at) SELECT lower(hex(randomblob(16))),g.slug,CASE WHEN COALESCE(json_extract(p.data,'$.sold'),0)=1 OR COALESCE(json_extract(p.data,'$.active'),1)=0 THEN 'delist' ELSE 'check' END,g.listing_url,?,? FROM grailed_links g JOIN products p ON p.slug=g.slug WHERE g.listing_url!='' AND g.state NOT IN ('sold','delisted','conflict') AND COALESCE(g.checked_at,0)<? AND NOT EXISTS(SELECT 1 FROM grailed_jobs j WHERE j.slug=g.slug AND j.state IN ('queued','running','blocked'))",time,time,time-300000).run();
  const lease=crypto.randomUUID();
  const job=await sql(env,"UPDATE grailed_jobs SET state='running',lease=?,lease_until=?,attempts=attempts+1,updated_at=? WHERE id=(SELECT id FROM grailed_jobs WHERE state='queued' ORDER BY CASE kind WHEN 'delist' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END,created_at LIMIT 1) AND state='queued' RETURNING *",lease,time+600000,time).first();
  if(!job)return response({job:null});
  if(job.kind==='draft'||job.kind==='delist'){
   const current=await sql(env,'SELECT data FROM products WHERE slug=?',job.slug).first();
   const p=current?JSON.parse(current.data):null;
   if(job.kind==='draft'?(!p||p.sold||p.active===false):(p&&!p.sold&&p.active!==false)){
    await sql(env,"UPDATE grailed_jobs SET state='canceled',detail='Piece is unavailable',updated_at=? WHERE id=? AND lease=?",time,job.id,lease).run();
    return response({job:null});
   }
   if(job.kind==='draft'){
    const latest=await sql(env,'SELECT usd_price FROM grailed_links WHERE slug=?',job.slug).first();
    job.payload=JSON.stringify(listingPackage(p,latest?.usd_price));
   }
  }

  const link=await sql(env,'SELECT listing_id FROM grailed_links WHERE slug=?',job.slug).first();
  return response({job:{id:job.id,lease,kind:job.kind,slug:job.slug,url:job.listing_url,listingId:link?.listing_id||null,payload:JSON.parse(job.payload)}});
 }
 if(path!=='/grailed/worker/complete')fail(404,'Unknown bridge route.');
 const input=await body(request);
 const job=await sql(env,"SELECT * FROM grailed_jobs WHERE id=? AND lease=? AND state='running' AND lease_until>?",input.id,input.lease,time).first();
 if(!job)fail(409,'Job lease expired or already completed.');
 const allowed={check:['available','sold','unknown','error'],delist:['delisted','sold','unknown','error'],draft:['draft','unknown','error']};
 if(!allowed[job.kind].includes(input.status))fail(400,'Invalid result.');
 const link=await sql(env,'SELECT * FROM grailed_links WHERE slug=?',job.slug).first();
 if(job.kind!=='draft'&&link?.listing_url!==job.listing_url)fail(409,'Listing mapping changed.');
 if(input.status==='sold'&&(input.evidence!=='authenticated_sold_list'||String(input.listingId)!==link?.listing_id))fail(400,'A sale must be confirmed by listing ID in the authenticated sold list.');
 const success=['available','sold','delisted','draft'].includes(input.status);
 const completionLease=crypto.randomUUID();
 const statements=[sql(env,"UPDATE grailed_jobs SET lease=? WHERE id=? AND lease=? AND state='running' AND lease_until>?",completionLease,job.id,input.lease,time)];
 const guard=" AND EXISTS(SELECT 1 FROM grailed_jobs WHERE id=? AND lease=? AND state='running')";
 const guarded=(query,...args)=>sql(env,query+guard,...args,job.id,completionLease);
 if(input.status==='sold')statements.push(guarded("UPDATE products SET data=json_set(data,'$.sold',json('true')),updated_at=? WHERE slug=?",time,job.slug));
 if(job.kind!=='draft')statements.push(guarded("UPDATE grailed_links SET state=?,checked_at=?,error=?,updated_at=? WHERE slug=? AND listing_url=?",input.status,time,success?'':String(input.message||'Needs review').slice(0,300),time,job.slug,job.listing_url));
 if(input.status==='draft'){
  const identity=listingIdentity(input.url);
  if(!identity.id)fail(400,'Draft URL required.');
  statements.push(guarded("UPDATE grailed_links SET listing_id=?,listing_url=?,state='draft',checked_at=?,updated_at=? WHERE slug=? AND listing_url=''",identity.id,identity.url,time,time,job.slug));
 }
 statements.push(sql(env,"UPDATE grailed_jobs SET state=?,detail=?,updated_at=? WHERE id=? AND lease=? AND state='running'",success?'succeeded':'blocked',String(input.message||input.status).slice(0,300),time,job.id,completionLease));
 try { await env.DB.batch(statements); }
 catch(e) {
  if(String(e.message).includes('piece_reserved_by_order')){
   await env.DB.batch([sql(env,"UPDATE grailed_links SET state='conflict',error='Grailed sale conflicts with a shop reservation. Review both orders.',checked_at=? WHERE slug=?",time,job.slug),sql(env,"UPDATE grailed_jobs SET state='blocked',detail='Stock reservation conflict',updated_at=? WHERE id=? AND lease=?",time,job.id,input.lease)]);
   return response({ok:true,conflict:true});
  }
  throw e;
 }
 return response({ok:true});
}


// Optional immediate dispatch; the private task stores the encrypted worker/session inputs.
export async function dispatchGrailed(env) {
 if(!env.APIFY_TOKEN)return;
 const time=Date.now();
 const settings=await sql(env,"UPDATE grailed_settings SET dispatch_after=? WHERE id='main' AND enabled=1 AND task_id!='' AND dispatch_after<? AND EXISTS(SELECT 1 FROM grailed_jobs WHERE state='queued') RETURNING task_id",time+120000,time).first();
 if(!settings)return;
 const res=await fetch('https://api.apify.com/v2/actor-tasks/'+encodeURIComponent(settings.task_id)+'/runs',{
  method:'POST',headers:{Authorization:'Bearer '+env.APIFY_TOKEN},
  signal:AbortSignal.timeout(20000)
 });
 if(!res.ok){
  await sql(env,"UPDATE grailed_settings SET dispatch_after=? WHERE id='main'",time+300000).run();
  console.error('Grailed task dispatch failed with HTTP '+res.status);
 }
}
