import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import worker from './worker.mjs';
import { productMeta,productSchema,productHTML,brandCards,jsonScript,publishedDescription } from './render.mjs';
const piece={slug:'legacy',name:'Needles Archive Shirt',brand:'Needles',category:'Tops',size:'L',price:100,condition:'Very good',conditionNotes:'Light wear.',images:['assets/front.jpg'],measurements:{chest:58},description:'<p>Original garment.</p>',addedOn:1};
let products=[piece,{...piece,slug:'hidden',name:'Private garment',active:false}],content={site:{email:'hello@japansterdam.com'},journal:{articles:[]}};
const template=await readFile(new URL('../../product.html',import.meta.url),'utf8');
const brandTemplate=await readFile(new URL('../../needles.html',import.meta.url),'utf8');
function env(){return {SOURCE_FETCH:async url=>Response.json(url.endsWith('/products')?products:url.endsWith('/config')?(content.site?.business||{}):content),ASSETS:{fetch:async req=>new Response(new URL(req.url).pathname==='/needles.html'?brandTemplate:template)}};}
test('main domain redirects preserve paths and queries without redirecting previews',async()=>{
 for(const [input,expected] of [
  ['http://www.japansterdam.com/product.html?p=needles-archive-shirt','https://japansterdam.com/product?p=needles-archive-shirt'],
  ['https://www.japansterdam.com/shop.html?brand=Needles','https://japansterdam.com/shop?brand=Needles'],
  ['https://japansterdam.com/index.html?source=home','https://japansterdam.com/?source=home']
 ]){
  const r=await worker.fetch(new Request(input),env());assert.equal(r.status,301);assert.equal(r.headers.get('Location'),expected);
 }
 const r=await worker.fetch(new Request('https://japansterdam-web.sam-jesse.workers.dev/index.html'),env());assert.equal(r.status,200);assert.match(r.headers.get('X-Robots-Tag'),/noindex/);
});
test('initial HTML contains the actual garment, current price, measurements and one Product schema',async()=>{
 const r=await worker.fetch(new Request('https://japansterdam.com/product?p=needles-archive-shirt'),env());
 assert.equal(r.status,200);const html=await r.text();
 for(const value of ['Needles Archive Shirt','58 cm','100.00','Light wear.','data-server-rendered'])assert.ok(html.includes(value),value);
 assert.equal((html.match(/"@type":"Product"/g)||[]).length,1);
 assert.equal((html.match(/rel="canonical"/g)||[]).length,1);
 assert.ok(!html.includes('Private garment'));assert.ok(!html.includes('js/seo.js'));
 assert.equal(r.headers.get('Cache-Control'),'no-store');
});
test('legacy links redirect; hidden or unknown identifiers return real 404s',async()=>{
 let r=await worker.fetch(new Request('https://japansterdam.com/product?p=legacy'),env());
 assert.equal(r.status,301);assert.match(r.headers.get('Location'),/p=needles-archive-shirt$/);
 for(const id of ['hidden','private-garment','absent']){
  r=await worker.fetch(new Request('https://japansterdam.com/product?p='+id),env());assert.equal(r.status,404);assert.match(r.headers.get('X-Robots-Tag'),/noindex/);
 }
});
test('every request reads current data; backend failure is 503, never stale content',async()=>{
 const e=env();products=[{...piece,price:135}];
 let r=await worker.fetch(new Request('https://japansterdam.com/product?p=needles-archive-shirt'),e);assert.ok((await r.text()).includes('135.00'));
 products=[{...piece,active:false}];r=await worker.fetch(new Request('https://japansterdam.com/product?p=needles-archive-shirt'),e);assert.equal(r.status,404);
 e.SOURCE_FETCH=async()=>new Response('Failure',{status:503});r=await worker.fetch(new Request('https://japansterdam.com/product?p=needles-archive-shirt'),e);assert.equal(r.status,503);
 products=[piece,{...piece,slug:'hidden',active:false}];
});
test('brands show available collaboration participants but never hidden or sold items',async()=>{
 const cards=brandCards([piece,{...piece,slug:'sold',sold:true},{...piece,slug:'hidden',active:false},{...piece,slug:'collab',name:'Painter pants',brand:"Needles x Smith's American"}],'Needles');
 assert.equal(cards.count,2);assert.ok(cards.html.includes('Painter pants'));assert.ok(!cards.html.includes('p=hidden'));
 const r=await worker.fetch(new Request('https://japansterdam-web.sam-jesse.workers.dev/needles'),env());
 assert.match(r.headers.get('X-Robots-Tag'),/noindex/);assert.ok((await r.text()).includes('needles-archive-shirt'));
});
test('set measurements, metadata and safe schema preserve real product facts',()=>{
 const set={...piece,category:'Sets',measurements:{chest:58,bottom:{inseam:30}}};
 const html=productHTML(set,[set],content);assert.ok(html.includes('58 cm'));assert.ok(html.includes('30 cm'));assert.ok(html.includes('Bottoms'));
 assert.equal(productMeta(piece,'url').title,'Needles Archive Shirt — Japansterdam');
 assert.equal(productSchema({...piece,sold:true},'url').offers.availability,'https://schema.org/SoldOut');
 assert.ok(!jsonScript({name:'</script><script>alert(1)</script>'}).includes('</script>'));
 assert.ok(!publishedDescription('<p>From the Journal: <a href="journal?story=secret">Secret</a></p>',content).includes('secret'));
});
test('missing measurements keep the editable table visible without invented numbers',()=>{
 const p={...piece,measurements:{}};
 const html=productHTML(p,[p],content);
 assert.ok(html.includes('Measured flat in centimeters'));
 assert.ok(html.includes('<dt>Chest</dt><dd>—</dd>'));
 assert.ok(!html.includes('Request measurements'));
 assert.ok(html.includes('measurements__list'));
 const shoe={...p,category:'Footwear',size:'EU 36',fitsLike:['M']};
 const footwear=productHTML(shoe,[shoe],content);
 assert.ok(!footwear.includes('<dt>Fits like</dt>'));
 assert.ok(!footwear.includes('Garment measurements'));
});

test('main-domain sitemap includes current products and the permanent brand pages',async()=>{
 const r=await worker.fetch(new Request('https://japansterdam.com/sitemap.xml'),env());
 assert.equal(r.status,200);assert.match(r.headers.get('Content-Type'),/application\/xml/);
 const xml=await r.text();assert.ok(xml.includes('needles'));assert.ok(xml.includes('needles-archive-shirt'));assert.ok(!xml.includes('private-garment'));
});

test('home and shop expose current product links in their initial HTML',async()=>{
 const templates={
  '/':await readFile(new URL('../../index.html',import.meta.url),'utf8'),
  '/shop.html':await readFile(new URL('../../shop.html',import.meta.url),'utf8')
 };
 for(const path of Object.keys(templates)){
  const e=env();e.ASSETS.fetch=async req=>new Response(templates[new URL(req.url).pathname.replace('/index.html','/')]);
  const r=await worker.fetch(new Request('https://japansterdam.com'+path.replace('.html','')),e),html=await r.text();
  assert.equal(r.status,200);assert.ok(html.includes('href="product?p=needles-archive-shirt"'));
  assert.ok(!html.includes('private-garment'));assert.ok(!html.includes('Daan V.'));assert.ok(html.includes('id="jp-page-data"'));
 }
});
test('Journal stories have unique server metadata, safe content and real draft 404s',async()=>{
 const original=content;
 content={...content,journal:{articles:[{slug:'published',published:true,title:'A real story',subtitle:'A closer look',cover:'assets/img/site/about-sam.jpg',bodyHtml:'<h2>Craft</h2><p>Actual editorial content.</p><img src="javascript:alert(1)" onerror="alert(1)"><script>bad()</script>',date:'2026-11-01'},{slug:'private',published:false,title:'Private draft'}]}};
 try{
  const e=env();e.ASSETS.fetch=async()=>new Response(await readFile(new URL('../../journal.html',import.meta.url),'utf8'));
  const r=await worker.fetch(new Request('https://japansterdam.com/journal?story=published'),e),html=await r.text();
  assert.equal(r.status,200);assert.ok(html.includes('<h1>A real story</h1>'));assert.ok(html.includes('Actual editorial content.'));assert.ok(html.includes('"@type":"Article"'));
  assert.ok(html.includes('rel="canonical" href="https://japansterdam.com/journal?story=published"'));assert.ok(!html.includes('javascript:'));assert.ok(!html.includes('onerror'));assert.ok(!html.includes('bad()'));assert.ok(!html.includes('Private draft'));
  assert.equal((await worker.fetch(new Request('https://japansterdam.com/journal?story=private'),e)).status,404);
 }finally{content=original;}
});
test('the server-rendered Journal pins For the love of the piece first',async()=>{
 const original=content;
 content={...content,journal:{articles:[
  {slug:'out-of-the-kiln-into-the-everyday',published:true,title:'Out of the kiln. Into the everyday.',subtitle:'Shoes and craft',cover:'assets/img/site/about-sam.jpg'},
  {slug:'for-the-love-of-the-piece',published:true,title:'For the love of the piece.',subtitle:'Where it begins',cover:'assets/img/site/about-sam.jpg'}
 ]}};
 try{
  const e=env(),template=await readFile(new URL('../../journal.html',import.meta.url),'utf8');e.ASSETS.fetch=async()=>new Response(template);
  const r=await worker.fetch(new Request('https://japansterdam.com/journal'),e),html=await r.text();
  assert.equal(r.status,200);
  assert.ok(html.indexOf('<h2>For the love of the piece.</h2>')<html.indexOf('<h2>Out of the kiln. Into the everyday.</h2>'));
 }finally{content=original;}
});
test('new image uploads fall back to originals; unrelated optimized paths do not redirect',async()=>{
 const e=env();e.ASSETS.fetch=async()=>new Response('Missing',{status:404});
 const r=await worker.fetch(new Request('https://japansterdam.com/assets/optimized/uploads/new-photo.jpg-480.webp'),e);
 assert.equal(r.status,302);assert.equal(r.headers.get('Location'),'https://japansterdam-api.sam-jesse.workers.dev/img/products/new-photo.jpg');
 assert.equal((await worker.fetch(new Request('https://japansterdam.com/assets/optimized/arbitrary.example.webp'),e)).status,404);
});

test('checkout responses restrict scripts and framing and never cache order pages',async()=>{
 const r=await worker.fetch(new Request('https://japansterdam.com/checkout'),env());
 assert.equal(r.headers.get('Cache-Control'),'no-store');
 assert.equal(r.headers.get('Referrer-Policy'),'no-referrer');
 assert.match(r.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
 assert.match(r.headers.get('Content-Security-Policy'),/script-src 'self' https:\/\/static.cloudflareinsights.com/);
});

test('same-account website reads its catalogue through the backend service binding',async()=>{
 const e=env(),calls=[];e.API_BACKEND={fetch:async url=>{calls.push(url);return Response.json(url.endsWith('/products')?products:url.endsWith('/config')?(content.site?.business||{}):content);}};delete e.SOURCE_FETCH;
 const r=await worker.fetch(new Request('https://japansterdam.com/product?p=needles-archive-shirt'),e);
 assert.equal(r.status,200);assert.equal(calls.length,3);assert.ok((await r.text()).includes('Needles Archive Shirt'));
});


test('conventional favicon requests resolve to the existing icon without reading the catalogue',async()=>{
 const e={ASSETS:{fetch:async()=>{throw Error('Unexpected asset lookup');}},SOURCE_FETCH:async()=>{throw Error('Unexpected catalogue lookup');}};
 for(const method of ['GET','HEAD']){
  const r=await worker.fetch(new Request('https://japansterdam.com/favicon.ico',{method}),e);
  assert.equal(r.status,302);assert.equal(r.headers.get('Location'),'https://japansterdam.com/assets/icons/favicon.ico');assert.equal(await r.text(),'');
 }
});
test('404 recovery links and assets resolve from the site root even on nested missing URLs',async()=>{
 const html=await readFile(new URL('../../404.html',import.meta.url),'utf8');
 const base=html.match(/<base href="([^"]+)"/)[1];
 assert.equal(base,'/');
 const origin=new URL(base,'https://japansterdam.com/deep/missing-page');
 for(const path of ['shop','css/style.css?v=launch-ready-1','js/layout.js?v=checkout-1','assets/icons/favicon.svg'])assert.equal(new URL(path,origin).pathname,'/'+path.split('?')[0]);
 const r=await worker.fetch(new Request('https://japansterdam.com/deep/missing-page'),{ASSETS:{fetch:async()=>new Response(html,{status:404,headers:{'Content-Type':'text/html'}})}});
 assert.equal(r.status,404);assert.match(await r.text(),/name="robots" content="noindex"/);
});

test('current business identity is present in initial Contact HTML and shared product footer', async () => {
 const business = { company: 'Japansterdam', address: 'Krasseurstraat 247, 1033 DW Amsterdam, The Netherlands', kvk: '42217083', vat: 'NL005593473B70', email: 'hello@japansterdam.com', phone: '+31655107791' };
 const original = content;
 content = {...content, site: {...content.site, business}, contact: {title:'Contact',intro:'Get in touch.',label:'Email'}};
 try {
  const contactTemplate = await readFile(new URL('../../contact.html',import.meta.url),'utf8');
  const e = env(); e.ASSETS.fetch = async () => new Response(contactTemplate);
  const html = await (await worker.fetch(new Request('https://japansterdam.com/contact'),e)).text();
  for (const value of ['id="business-details"',business.address,business.vat,'href="tel:+31655107791"','href="mailto:hello@japansterdam.com"','contact#business-details']) assert.ok(html.includes(value),value);
  const product = await (await worker.fetch(new Request('https://japansterdam.com/product?p=needles-archive-shirt'),env())).text();
  assert.match(product, /Chamber of Commerce \(KvK\) 42217083 · VAT NL005593473B70/);
 } finally { content = original; }
});

test('business details escape edited settings and never turn untrusted contact values into active links', async () => {
 const {businessDetailsHTML} = await import('../../js/business-details.js');
 const html = businessDetailsHTML({company:'<script>alert(1)</script>',email:'javascript:alert(1)',phone:'" onclick="alert(1)'});
 assert.ok(html.includes('&lt;script&gt;')); assert.ok(!html.includes('<script>')); assert.ok(!html.includes('href='));
 assert.equal(businessDetailsHTML({}), '');
});


test('page snapshots include only whitelisted company identity from checkout configuration', async () => {
 const e=env(); e.SOURCE_FETCH=async url=>Response.json(url.endsWith('/products')?products:url.endsWith('/config')?{company:' Japansterdam ',kvk:'42217083',vat:'NL005593473B70',address:'Amsterdam',email:'hello@example.com',phone:'+31655107791',returnAddress:'Amsterdam',enabled:true,taxNote:'PRIVATE_REVIEW_NOTE',mode:'test'}:content);
 const html=await (await worker.fetch(new Request('https://japansterdam.com/product?p=needles-archive-shirt'),e)).text();
 const snapshot=JSON.parse(html.match(/<script type="application\/json" id="jp-page-data">([\s\S]*?)<\/script>/)[1]);
 assert.deepEqual(Object.keys(snapshot.content.site.business).sort(),['address','company','email','kvk','phone','returnAddress','vat']);
 assert.equal(snapshot.content.site.business.company,'Japansterdam');assert.ok(!html.includes('PRIVATE_REVIEW_NOTE'));
});

test('size guide retires universal conversion tables and renders CMS measuring advice safely',async()=>{
 const {renderSizeGuide}=await import('../../js/size-guide.js');
 const guide={title:'Size Guide',intro:'Compare actual pieces.',statement:'Labels and measurements.',sections:[{heading:'How to measure',body:'First paragraph.\n\nSecond paragraph.',diagram:'garments',topCaption:'Flat chest width',bottomCaption:'Flat waist and inseam',measurements:[{label:'Waist (flat)',body:'Double the width for approximate circumference.'}]}],contactText:'Ask about the piece.',contactLabel:'Get in touch',tables:[{heading:'Obsolete conversion',columns:['Size'],rows:[['XS (0–2)']]}]};
 const html=renderSizeGuide(guide);
 for(const value of ['Flat chest width','Flat waist and inseam','Waist (flat)','approximate circumference','href="contact"','First paragraph.</p><p>Second paragraph.'])assert(html.includes(value));
 assert.equal((html.match(/<svg /g)||[]).length,2);
 assert.doesNotMatch(html,/<table|XS \(0–2\)|data-unit=/);
 const unsafe=renderSizeGuide({...guide,statement:'<script>bad()</script>',sections:[{heading:'<img src=x>',body:'<script>bad()</script>'}]});
 assert.doesNotMatch(unsafe,/<script|<img/);assert(unsafe.includes('&lt;script&gt;'));
 // A stale fallback cannot reintroduce the misleading size conversions or claims.
 const old=renderSizeGuide({title:'Size Guide',intro:'Japanese brands tend to run smaller.',tables:guide.tables});
 assert.doesNotMatch(old,/tend to run smaller|XS \(0–2\)|<table/);
});

test('shortened URLs return to the server-rendered canonical page without dropping filters or article IDs',async()=>{
 const e={ASSETS:{fetch:async()=>{throw Error('Should redirect before assets');}}};
 for(const [path,target] of [['/shop.html?brand=Needles','/shop?brand=Needles'],['/journal/?story=one','/journal?story=one'],['/checkout.html','/checkout'],['/needles.html','/needles'],['/admin','/admin/']]){
  const r=await worker.fetch(new Request('https://japansterdam.com'+path),e);
  assert.equal(r.status,301);assert.equal(r.headers.get('Location'),'https://japansterdam.com'+target);
 }
});
test('explicit assets keep the home, admin and checkout functional without host HTML redirects',async()=>{
 const config=await readFile(new URL('./wrangler.toml',import.meta.url),'utf8');assert.match(config,/html_handling = "none"/);
 const checkout=await readFile(new URL('../../checkout.html',import.meta.url),'utf8');
 const paths=[];const e=env();e.ASSETS.fetch=async req=>{const path=new URL(req.url).pathname;paths.push(path);return new Response(path==='/checkout.html'?checkout:template);};
 let r=await worker.fetch(new Request('https://japansterdam.com/checkout'),e);assert.equal(r.status,200);let html=await r.text();assert.match(html,/Continue with your bag/);assert(!html.includes('Please enable JavaScript'));
 await worker.fetch(new Request('https://japansterdam.com/'),e);await worker.fetch(new Request('https://japansterdam.com/admin/'),e);
 assert.deepEqual(paths,['/checkout.html','/index.html','/admin/index.html']);
});

test('public URLs serve HTML directly, legacy GET and HEAD preserve the entire query',async()=>{
 const e=env();
 const fallback=JSON.parse(await readFile(new URL('../../data/content.json',import.meta.url),'utf8'));
 const source=e.SOURCE_FETCH;e.SOURCE_FETCH=url=>url.endsWith('/content')?Response.json({...fallback,journal:{articles:[]}}):source(url);
 e.ASSETS.fetch=async req=>new Response(await readFile(new URL('../..'+new URL(req.url).pathname,import.meta.url),'utf8'));
 const xml=await (await worker.fetch(new Request('https://japansterdam.com/sitemap.xml'),e)).text();
 assert(!xml.includes('.html'));
 for(const path of [...xml.matchAll(/<loc>https:\/\/japansterdam.com(\/[^<?]+)<\/loc>/g)].map(m=>m[1]).concat(['/returns','/checkout'])){
  const url='https://japansterdam.com'+path;
  const r=await worker.fetch(new Request(url),e);
  assert.equal(r.status,200,path);
  assert(!(await r.text()).match(/(?:href|action)="(?:https:\/\/japansterdam\.com\/|\/?)[\w-]+\.html/),path);
  for(const method of ['GET','HEAD']){
   const query='?q=a%26b&size=XL&size=L';
   const old=await worker.fetch(new Request(url+'.html'+query,{method}),e);
   assert.equal(old.status,301);assert.equal(old.headers.get('Location'),url+query);
  }
 }
});