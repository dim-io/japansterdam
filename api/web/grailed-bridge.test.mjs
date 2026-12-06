import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {grailedAdmin,grailedWorker,listingIdentity,listingPackage} from '../src/grailed.mjs';

function fixture(){
 const db=new DatabaseSync(':memory:');
 for(const file of ['0001_init.sql','0008_checkout.sql','0012_grailed_bridge.sql'])db.exec(readFileSync(new URL('../migrations/'+file,import.meta.url),'utf8'));
 const env={DB:{prepare(q){let values=[];return {bind(...args){values=args;return this;},async first(){return db.prepare(q).get(...values)||null;},async all(){return {results:db.prepare(q).all(...values)};},async run(){return {meta:{changes:Number(db.prepare(q).run(...values).changes)}};},query:q,values:()=>values};},async batch(statements){db.exec('BEGIN');try{const results=statements.map(s=>({meta:{changes:Number(db.prepare(s.query).run(...s.values()).changes)}}));db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}}}};
 const product={slug:'one',name:'Needles shirt',brand:'Needles',category:'Tops',size:'M',fitsLike:['M'],price:120,condition:'Very good',images:['/image.jpg'],description:'<p>Cotton &amp; wool.</p>',sold:false,active:true};
 db.prepare('INSERT INTO products VALUES(?,?,0,?)').run('one',JSON.stringify(product),Date.now());
 const request=(path,data,token)=>new Request('https://example.test'+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data||{})});
 let token;
 return {db,env,product,request,async init(){
  token=(await (await grailedAdmin(request('/admin/grailed/settings',{rotateToken:true}),env)).json()).token;
  await grailedAdmin(request('/admin/grailed/settings',{enabled:true}),env);
  return token;
 },async link(id='12345'){
  await grailedAdmin(new Request('https://example.test/admin/grailed/products/one',{method:'PUT',body:JSON.stringify({url:'https://www.grailed.com/listings/'+id+'-test',priceUSD:150})}),env);
 },async claim(){return (await (await grailedWorker(request('/grailed/worker/claim',{},token),env)).json()).job;},
 async complete(job,data){return grailedWorker(request('/grailed/worker/complete',{id:job.id,lease:job.lease,...data},token),env);}};
}

test('listing identity rejects unrelated hosts and normalizes listing links',()=>{
 assert.equal(listingIdentity('https://grailed.com/listings/123-test?x=1').id,'123');
 for(const value of ['https://evil.test/listings/123','http://grailed.com/listings/123','https://grailed.com@evil.test/listings/123','https://grailed.com/listings/not-an-id'])assert.throws(()=>listingIdentity(value));
 const p=listingPackage({slug:'x',name:'Coat',size:'3',price:100,condition:'Good',images:['/coat.jpg','http://127.0.0.1/x'],description:'<p>Text</p>'},150);
 assert.equal(p.priceUSD,150);assert.equal(p.images.length,1);assert.equal(p.shopPriceEUR,100);
});
test('bridge requires its private token and explicit enablement',async()=>{
 const f=fixture();
 await assert.rejects(()=>grailedWorker(f.request('/grailed/worker/claim'),f.env),/credential/);
 const token=(await (await grailedAdmin(f.request('/admin/grailed/settings',{rotateToken:true}),f.env)).json()).token;
 await assert.rejects(()=>grailedWorker(f.request('/grailed/worker/claim',{},token),f.env),/paused/);
});
test('claim is exclusive and unknown listing status never marks stock sold',async()=>{
 const f=fixture();await f.init();await f.link();
 const a=await f.claim(),b=await f.claim();assert.ok(a);assert.equal(b,null);
 await f.complete(a,{status:'unknown',message:'Missing'});
 assert.equal(JSON.parse(f.db.prepare('SELECT data FROM products').get().data).sold,false);
 await assert.rejects(()=>f.complete(a,{status:'sold',listingId:'12345',evidence:'authenticated_sold_list'}),/lease/);
});
test('shop sales atomically queue a removal, which retries after an expired lease',async()=>{
 const f=fixture();await f.init();await f.link();
 f.db.prepare("DELETE FROM grailed_jobs").run();
 f.db.prepare("UPDATE products SET data=json_set(data,'$.sold',json('true'))").run();
 const job=await f.claim();assert.equal(job.kind,'delist');
 f.db.prepare('UPDATE grailed_jobs SET lease_until=0').run();
 const retried=await f.claim();assert.equal(retried.id,job.id);assert.notEqual(retried.lease,job.lease);
 await assert.rejects(()=>f.complete(job,{status:'delisted'}),/lease/);
 await f.complete(retried,{status:'delisted'});
 assert.equal(f.db.prepare('SELECT state FROM grailed_links').get().state,'delisted');
});
test('only an exact sold-list ID can mark the mapped shop piece sold',async()=>{
 const f=fixture();await f.init();await f.link();const job=await f.claim();
 await assert.rejects(()=>f.complete(job,{status:'sold',listingId:'54321',evidence:'authenticated_sold_list'}),/confirmed/);
 await f.complete(job,{status:'sold',listingId:'12345',evidence:'authenticated_sold_list'});
 assert.equal(JSON.parse(f.db.prepare('SELECT data FROM products').get().data).sold,true);
});
test('a concurrent shop reservation blocks a Grailed sale and surfaces a conflict',async()=>{
 const f=fixture();await f.init();await f.link();const job=await f.claim();
 f.db.exec("INSERT INTO orders(id,access_hash,request_hash,mode,status,customer,items,policy,subtotal,shipping,total,payment_request,created_at,updated_at) VALUES('order','a','r','live','open','{}','[]','{}',12000,0,12000,'{}',0,0)");
 f.db.exec("INSERT INTO stock_reservations VALUES('one','order',12000)");
 const result=await (await f.complete(job,{status:'sold',listingId:'12345',evidence:'authenticated_sold_list'})).json();
 assert.equal(result.conflict,true);assert.equal(JSON.parse(f.db.prepare('SELECT data FROM products').get().data).sold,false);
 assert.equal(f.db.prepare('SELECT state FROM grailed_links').get().state,'conflict');
});
test('expired draft jobs are blocked to prevent duplicate listings',async()=>{
 const f=fixture();await f.init();
 f.db.prepare("INSERT INTO grailed_jobs(id,slug,kind,state,attempts,lease,lease_until,created_at,updated_at) VALUES('draft','one','draft','running',1,'old',0,0,0)").run();
 assert.equal(await f.claim(),null);
 assert.equal(f.db.prepare('SELECT state FROM grailed_jobs').get().state,'blocked');
});
test('reactivation is blocked while removal runs and queued removal cancels on restock',async()=>{
 const f=fixture();await f.init();await f.link();
 f.db.prepare('DELETE FROM grailed_jobs').run();
 f.db.prepare("UPDATE products SET data=json_set(data,'$.sold',json('true'))").run();
 const job=await f.claim();assert.equal(job.kind,'delist');
 assert.throws(()=>f.db.prepare("UPDATE products SET data=json_set(data,'$.sold',json('false'))").run(),/grailed_removal_running/);
 await f.complete(job,{status:'delisted'});
 f.db.prepare("UPDATE products SET data=json_set(data,'$.sold',json('false'))").run();
 assert.equal(JSON.parse(f.db.prepare('SELECT data FROM products').get().data).sold,false);
});
test('private token can be verified while automation remains paused',async()=>{
 const f=fixture();
 const token=(await (await grailedAdmin(f.request('/admin/grailed/settings',{rotateToken:true}),f.env)).json()).token;
 const result=await (await grailedWorker(f.request('/grailed/worker/health',{},token),f.env)).json();
 assert.deepEqual(result,{authenticated:true,enabled:false});
 assert.equal(f.db.prepare('SELECT count(*) AS n FROM grailed_jobs').get().n,0);
 await assert.rejects(()=>grailedWorker(f.request('/grailed/worker/claim',{},token),f.env),/paused/);
});
