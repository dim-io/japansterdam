import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import {publicCache,pageKey,edgeKey} from './public-cache.mjs';
import {createProductImageRoutes} from '../../js/product-images.js';
import {readFile} from 'node:fs/promises';
const template=await readFile(new URL('../../product.html',import.meta.url),'utf8');
const item={slug:'sample',name:'Sample',brand:'',size:'S',price:100,images:['assets/img/example.jpg']};
function fixture(){
 const state={calls:0,products:[item]};
 const env={WEB_VERSION:{id:'one'},API_BACKEND:{async fetch(u){
  state.calls++;
  return Response.json(u.endsWith('/products')?state.products:u.endsWith('/content')?{site:{},journal:{articles:[]}}:{});
 }},ASSETS:{async fetch(){return new Response(template)}}};
 return {env,state};
}
const url='https://japansterdam.com/product?p=sample';
test('cached templates keep per-visitor form tokens, expire, and cannot authorize a sold item',async()=>{
 const {env,state}=fixture();
 for(const x of ['a','b']){
  const token=x.repeat(64);
  const r=await worker.fetch(new Request(url,{headers:{Cookie:'__Host-jp_form='+token}}),env);
  assert.equal(r.status,200);assert.ok(r.headers.get('Set-Cookie').includes(token));
  assert.ok((await r.text()).includes('name="csrf" value="'+token+'"'));
 }
 assert.equal(state.calls,3);
 state.products=[{...item,sold:true}];
 const token='c'.repeat(64);
 const add=await worker.fetch(new Request('https://japansterdam.com/bag/add',{method:'POST',headers:{Origin:'https://japansterdam.com',Cookie:'__Host-jp_form='+token},body:new URLSearchParams({slug:'sample',csrf:token})}),env);
 assert.equal(add.status,409);
 publicCache(env).catalog.expires=0;
 const r=await worker.fetch(new Request(url),env);
 assert.doesNotMatch(await r.text(),/action="\/bag\/add"/);
 assert.equal(state.calls,9);
});
test('cold isolate can reuse anonymous edge template, never visitor cookie or search',async(t)=>{
 const saved=new Map(),pending=[];
 const original=globalThis.caches;
 t.after(()=>{globalThis.caches=original});
 globalThis.caches={default:{async put(k,r){saved.set(k.url,r)},async match(k){return saved.get(k.url)?.clone()}}};
 const ctx={waitUntil(p){pending.push(p)}};
 const a=fixture(),b=fixture();
 const r=await worker.fetch(new Request(url),a.env,ctx);
 await Promise.all(pending);assert.equal(saved.size,1);
 const template=[...saved.values()][0];
 assert.equal(template.headers.has('set-cookie'),false);
 const next=await worker.fetch(new Request(url+'&utm_source=instagram'),b.env,ctx);
 assert.equal(b.state.calls,0);assert.notEqual(r.headers.get('set-cookie'),next.headers.get('set-cookie'));
 assert.ok((await next.text()).includes(next.headers.get('set-cookie').split(';')[0].split('=')[1]));
 assert.equal(pageKey(new URL('https://japansterdam.com/shop?q=coat')),null);
 assert.notEqual(edgeKey(new URL(url),'x','one').url,edgeKey(new URL(url),'x','two').url);
});
test('photo identifiers retain the legacy UTF-8 FNV value',()=>{
 for(const slug of ['sample','藍','café']){
  const source='https://japansterdam-api.sam-jesse.workers.dev/img/products/photo.jpg';
  let hash=14695981039346656037n;
  for(const byte of new TextEncoder().encode(slug+'|'+source))hash=BigInt.asUintN(64,(hash^BigInt(byte))*1099511628211n);
  assert.ok(createProductImageRoutes([{slug,images:[source]}]).byID.has(hash.toString(16).padStart(16,'0')));
 }
});
