import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import web from './worker.mjs';
import api from '../src/index.js';
import {cleanSettings} from '../src/checkout.mjs';
import {serverShop,cleanCart} from './basic-shop.mjs';
const realFetch=globalThis.fetch;
const origin='https://japansterdam.com';
const piece={slug:'one',name:'Archive shirt',brand:'Needles',category:'Tops',size:'1',fitsLike:['S'],price:100,active:true,sold:false,condition:'Very good',conditionNotes:'Minimal wear.',images:['assets/front.jpg'],description:'<p>Cotton shirt.</p>',addedOn:1};
const two={...piece,slug:'two',name:'Second jacket',brand:'WTAPS',category:'Jackets & Outerwear',fitsLike:['M'],price:200,addedOn:2};
function fixture(){
 const db=new DatabaseSync(':memory:');for(const f of ['0001_init.sql','0008_checkout.sql'])db.exec(readFileSync(new URL('../migrations/'+f,import.meta.url),'utf8'));
 const env={STRIPE_LIVE_API_KEY:'rk_live_fixture',STRIPE_LIVE_ACCOUNT_ID:'acct_fixture',STRIPE_LIVE_WEBHOOK_SECRET:'fixture',RESEND_API_KEY:'fixture',ORDER_EMAIL_FROM:'orders@example.test',DB:{prepare(q){let args=[];return {bind(...v){args=v;return this;},async first(){return db.prepare(q).get(...args)||null;},async all(){return {results:db.prepare(q).all(...args)};},async run(){return {meta:{changes:Number(db.prepare(q).run(...args).changes)}};},q,args:()=>args};},async batch(ss){db.exec('BEGIN');try{const out=ss.map(s=>({meta:{changes:Number(db.prepare(s.q).run(...s.args()).changes)}}));db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}}};
 const config=cleanSettings({provider:'stripe',taxMode:'manual_confirmed',mode:'live',enabled:true,reviewed:true,company:'Japansterdam',kvk:'12345678',address:'Fixture business',email:'owner@example.test',returnAddress:'Fixture returns',taxNote:'Taxes included.',deliveryText:'Tracked shipping.',returnsText:'14-day withdrawal. Return shipping paid by buyer.',privacyText:'Processing orders.',termsText:'Fixture purchase terms.',shipping:[{country:'NL',cents:795},{country:'BE',cents:1295}]});
 db.prepare('INSERT INTO commerce_settings VALUES(?,?,?)').run('main',JSON.stringify(config),Date.now());
 for(const p of [piece,two,{...piece,slug:'hidden',active:false}])db.prepare('INSERT INTO products VALUES(?,?,0,?)').run(p.slug,JSON.stringify(p),Date.now());
 db.prepare('INSERT INTO content VALUES(?,?,?)').run('main',JSON.stringify({site:{email:'owner@example.test'},shipping:{sections:[{heading:'Return shipping costs',body:'Buyer pays return shipping.'}]}}),Date.now());
 let session,creates=0,uncertain=false;
 globalThis.fetch=async(url,options={})=>{
  const u=new URL(String(url));
  if(u.hostname==='api.resend.com')return Response.json({id:'mail_fixture'});
  assert.equal(u.hostname,'api.stripe.com');
  if(u.pathname==='/v1/account')return Response.json({id:'acct_fixture',charges_enabled:true,payouts_enabled:true,details_submitted:true});
  if(options.method==='POST'){
   const form=new URLSearchParams(options.body);creates++;
   assert.equal(form.get('success_url'),origin+'/checkout-basic.html?status=1');assert.equal(form.get('cancel_url'),origin+'/checkout-basic.html?status=1');
   session ||= {id:'cs_live_fixture',livemode:true,mode:'payment',url:'https://checkout.stripe.com/c/pay/cs_live_fixture',currency:'eur',amount_total:10795,status:'open',payment_status:'unpaid',metadata:{order_id:form.get('metadata[order_id]')},client_reference_id:form.get('client_reference_id')};
   if(uncertain){uncertain=false;throw Error('Transport failed after creation');}return Response.json(session);
  }
  if(u.pathname.includes('/payment_intents/'))return Response.json(session.payment_intent);
  return Response.json(session);
 };
 const webEnv={SOURCE_FETCH:(url,opts)=>api.fetch(new Request(url,opts),env,{waitUntil(){}}),ASSETS:{async fetch(req){try{const file=new URL(req.url).pathname==='/'?'index.html':new URL(req.url).pathname.slice(1);return new Response(readFileSync(new URL('../../'+file,import.meta.url),'utf8'),{headers:{'Content-Type':'text/html'}});}catch{return new Response('Missing',{status:404});}}}};
 const jar=new Map();
 async function go(path,{form,headers={}}={}){
  const req=new Request(origin+path,{method:form?'POST':'GET',headers:{Cookie:[...jar].map(([k,v])=>k+'='+v).join('; '),...(form?{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'}:{}),...headers},...(form?{body:new URLSearchParams(form)}:{})});
  const res=await web.fetch(req,webEnv);for(const cookie of res.headers.getSetCookie()){const first=cookie.split(';')[0],at=first.indexOf('=');jar.set(first.slice(0,at),first.slice(at+1));}return res;
 }
 const formValues=html=>{const out={};for(const input of html.matchAll(/<input\b[^>]*type="hidden"[^>]*>/g)){const name=input[0].match(/name="([^"]+)"/)?.[1],value=input[0].match(/value="([^"]*)"/)?.[1];if(name)out[name]=value?.replaceAll('&amp;','&').replaceAll('&quot;','"')||'';}return out;};
 async function add(slug='one'){await go('/bag.html');return go('/bag/add',{form:{csrf:jar.get('__Host-jp_form'),slug}});}
 async function checkout(){await add();const r=await go('/checkout-basic.html?country=NL'),html=await r.text();return {...formValues(html),name:'Fixture Buyer',email:'buyer@example.test',street:'Fixture street 1',zip:'1000AA',city:'Amsterdam',country:'NL',note:'',accepted:'on'};}
 function settle(){session.collected_information={shipping_details:{name:'Fixture Buyer',address:{line1:'Fixture street 1',postal_code:'1000AA',city:'Amsterdam',country:'NL'}}};session.status='complete';session.payment_status='paid';session.payment_intent={id:'pi_fixture',status:'succeeded',currency:'eur',amount:10795,amount_received:10795,metadata:session.metadata,latest_charge:{id:'ch_fixture',currency:'eur',amount:10795,amount_refunded:0,disputed:false}};db.prepare('UPDATE orders SET last_sync_at=NULL').run();}
 return {db,go,jar,add,checkout,settle,creates:()=>creates,uncertain:()=>uncertain=true};
}
test.afterEach(()=>{globalThis.fetch=realFetch;});
test('server filtering combines brand, real fit, category and sorting and keeps collaboration matches',()=>{
 const p=serverShop([piece,two,{...two,slug:'collab',brand:'WTAPS x Needles',category:'Tops',fitsLike:['S']}],new URLSearchParams('brand=Needles&size=S&category=Tops&sort=price-desc'));
 assert.equal(p.count,2);assert(p.html.indexOf('second-jacket')<p.html.indexOf('archive-shirt'));assert(!p.html.includes('p=second-jacket-size-1'));
 assert.match(p.form,/method="get"/);assert.match(p.form,/name="size"/);assert.match(p.form,/value="S" selected/);
 assert.equal(serverShop([piece],new URLSearchParams('size=M')).count,1); // unknown choice resets like the interactive filter
 assert.deepEqual(cleanCart(['one','one','<script>','../secret',2]),['one']);
});
test('native shop HTML provides usable filters, matching results and native product add forms',async()=>{
 const f=fixture();const shop=await(await f.go('/shop.html?brand=Needles&size=S')).text();assert.match(shop,/<form class="basic-filters"/);assert.match(shop,/Archive shirt/);assert(!shop.includes('Second jacket</h3>'));assert(!shop.includes('Enable JavaScript for interactive filters'));
 let r=await f.go('/product.html?p=one');if(r.status===301)r=await f.go(new URL(r.headers.get('Location')).pathname+new URL(r.headers.get('Location')).search);const html=await r.text();assert.match(html,/<form method="post" action="\/bag\/add">/);assert.match(html,/href="\/bag.html"/);assert.match(r.headers.get('set-cookie'),/HttpOnly/);
});
test('native bag adds uniquely, removes, cleans unavailable stock and rejects CSRF and cross-origin submissions',async()=>{
 const f=fixture();assert.equal((await f.add()).status,303);await f.add();assert.equal(JSON.parse(decodeURIComponent(f.jar.get('jp_bag'))).length,1);
 assert.equal((await f.go('/bag/add',{form:{slug:'two',csrf:'wrong'}})).status,403);
 assert.equal((await f.go('/bag/add',{form:{slug:'two',csrf:f.jar.get('__Host-jp_form')},headers:{Origin:'https://attacker.example'}})).status,403);
 assert.equal((await f.go('/bag/add',{form:{slug:'hidden',csrf:f.jar.get('__Host-jp_form')}})).status,409);
 const csrf=f.jar.get('__Host-jp_form');await f.go('/bag/remove',{form:{slug:'one',csrf}});assert.deepEqual(JSON.parse(decodeURIComponent(f.jar.get('jp_bag'))),[]);
 await f.add();f.db.prepare("UPDATE products SET data=json_set(data,'$.sold',json('true')) WHERE slug='one'").run();const r=await f.go('/bag.html');assert.match(await r.text(),/Your bag is empty/);assert.deepEqual(JSON.parse(decodeURIComponent(f.jar.get('jp_bag'))),[]);
});
test('native checkout validates, shows shipping and consent before paying, redirects to Stripe and confirms paid status without scripts',async()=>{
 const f=fixture();const form=await f.checkout();const html=await(await f.go('/checkout-basic.html?country=NL')).text();assert.match(html,/€107.95/);assert.match(html,/Buyer pays return shipping/);assert.match(html,/name="accepted" required/);assert(!html.includes('<script'));
 let r=await f.go('/checkout-basic.html',{form:{...form,accepted:''}});assert.equal(r.status,400);assert.equal(f.creates(),0);
 r=await f.go('/checkout-basic.html',{form:{...form,email:'invalid'}});assert.equal(r.status,400);assert.equal(f.creates(),0);
 r=await f.go('/checkout-basic.html',{form});assert.equal(r.status,303);assert.match(r.headers.get('Location'),/^https:\/\/checkout.stripe.com/);assert.match(r.headers.get('Set-Cookie'),/__Host-jp_order=.*HttpOnly/);assert.match(r.headers.get('Content-Security-Policy'),/form-action 'self' https:\/\/checkout.stripe.com/);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,1);
 r=await f.go('/checkout-basic.html',{form});assert.equal(r.status,303);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,1);assert.equal(f.creates(),1);
 f.settle();r=await f.go('/checkout-basic.html?status=1');assert.equal(r.status,200);assert.match(await r.text(),/Payment received/);assert.equal(f.db.prepare('SELECT status FROM orders').get().status,'paid');assert.deepEqual(JSON.parse(decodeURIComponent(f.jar.get('jp_bag'))),[]);assert.match(r.headers.get('Cache-Control'),/no-store/);assert.equal(r.headers.get('Referrer-Policy'),'same-origin');
});
test('price tampering cannot create a payment and an uncertain provider retry reuses the same order and Stripe idempotency key',async()=>{
 const f=fixture(),form=await f.checkout();let r=await f.go('/checkout-basic.html',{form:{...form,expectedTotal:'1'}});assert.equal(r.status,400);assert.equal(f.creates(),0);
 f.uncertain();const log=console.error;console.error=()=>{};try{r=await f.go('/checkout-basic.html',{form});}finally{console.error=log;}assert.equal(r.status,400);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,1);assert.match(r.headers.get('Set-Cookie'),/__Host-jp_order/);
 r=await f.go('/checkout-basic.html',{form});assert.equal(r.status,303);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,1);assert.equal(f.creates(),2);
});
test('disabled checkout, stale stock and absent order capabilities cannot begin or disclose a purchase',async()=>{
 const f=fixture(),form=await f.checkout();
 f.db.prepare("UPDATE commerce_settings SET data=json_set(data,'$.enabled',json('false'))").run();
 let r=await f.go('/checkout-basic.html?country=NL'),html=await r.text();assert.match(html,/not available yet/);assert(!html.includes('name="email"'));
 r=await f.go('/checkout-basic.html',{form});assert.equal(f.creates(),0);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,0);
 r=await f.go('/checkout-basic.html?status=1');assert.match(await r.text(),/Check your order/);
 f.db.prepare("UPDATE products SET data=json_set(data,'$.sold',json('true')) WHERE slug='one'").run();r=await f.go('/checkout-basic.html',{form});assert.equal(r.status,303);assert.equal(r.headers.get('Location'),'/bag.html');assert.equal(f.creates(),0);
});
test('interactive bag migrates old storage and honors the cookie changed by native forms',async()=>{
 const names=['document','window','location','localStorage','CustomEvent'],before=new Map(names.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 let cookie='',stored=JSON.stringify(['one']),cookiesBlocked=false,localBlocked=false;const listeners={};
 try{
  Object.defineProperty(globalThis,'document',{configurable:true,value:{get cookie(){return cookie;},set cookie(v){if(cookiesBlocked)throw Error('Cookies blocked');cookie=v.split(';')[0];},visibilityState:'hidden',addEventListener(name,fn){listeners[name]=fn;}}});
  Object.defineProperty(globalThis,'window',{configurable:true,value:{addEventListener(name,fn){listeners[name]=fn;},dispatchEvent(){}}});
  Object.defineProperty(globalThis,'location',{configurable:true,value:{hostname:'fixture.example',pathname:'/shop.html'}});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>{if(localBlocked)throw Error('Storage blocked');return stored;},setItem:(key,v)=>{if(localBlocked)throw Error('Storage blocked');stored=v;}}});
  Object.defineProperty(globalThis,'CustomEvent',{configurable:true,value:class{}});
  const bag=await import('../../js/bag.js');assert.deepEqual(bag.getBag(),['one']);assert(cookie.startsWith('jp_bag='));
  cookie='jp_bag='+encodeURIComponent(JSON.stringify(['two']));assert.deepEqual(bag.getBag(),['two']);bag.addToBag('one');assert.deepEqual(JSON.parse(decodeURIComponent(cookie.slice(7))),['two','one']);
  cookie='jp_bag='+encodeURIComponent('[]');assert.deepEqual(bag.getBag(),[]);bag.addToBag('one');assert.deepEqual(JSON.parse(stored),['one']);
  cookie='jp_bag=%invalid';stored=JSON.stringify(['backup']);assert.deepEqual(bag.getBag(),['backup']);assert.deepEqual(JSON.parse(decodeURIComponent(cookie.slice(7))),['backup']);
  cookiesBlocked=true;bag.addToBag('local');assert.deepEqual(bag.getBag(),['backup','local']);
  localBlocked=true;bag.addToBag('memory');assert.deepEqual(bag.getBag(),['backup','local','memory']);bag.removeFromBag('backup');assert.deepEqual(bag.getBag(),['local','memory']);
  cookiesBlocked=false;bag.setBag(['cookie-only']);assert.deepEqual(bag.getBag(),['cookie-only']);
  localBlocked=false;bag.clearBag();assert.deepEqual(bag.getBag(),[]);
  let refreshed=0;bag.onBagChange(()=>refreshed++);listeners.pageshow({persisted:true});assert.equal(refreshed,0);cookie='jp_bag='+encodeURIComponent(JSON.stringify(['native']));listeners.pageshow({persisted:true});cookie='jp_bag='+encodeURIComponent(JSON.stringify(['other-tab']));listeners.storage({key:null});cookie='jp_bag='+encodeURIComponent('[]');document.visibilityState='visible';listeners.visibilitychange();assert.equal(refreshed,3);listeners.visibilitychange();assert.equal(refreshed,3);

 }finally{for(const [k,d] of before){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}}
});
