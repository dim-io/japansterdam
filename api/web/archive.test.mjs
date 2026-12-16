import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from './worker.mjs';
import {createProductRoutes} from '../../js/product-urls.js';
const item={slug:'tee',brand:'Needles',name:'Cotton shirt',category:'Tops',size:'M',addedOn:1,images:['assets/front.jpg'],price:349,active:true,sold:false};
async function visit(path,products){
 const env={SOURCE_FETCH:async url=>Response.json(url.endsWith('/products')?products:url.endsWith('/config')?{}:{site:{},journal:{articles:[]}}),
 ASSETS:{fetch:async r=>new Response(await readFile(new URL('../..'+new URL(r.url).pathname,import.meta.url)))}};
 const r=await worker.fetch(new Request('https://japansterdam.com/'+path),env);
 assert.equal(r.status,200,path);
 return (await r.text()).split('<script type="application/json" id="jp-page-data">')[0];
}
const sold={...item,name:'Indigo jacket',category:'Jackets & Outerwear',slug:'jacket',sold:true,addedOn:2};
test('archive follows published stock, preserves numbers and filters without JavaScript',async()=>{
 const items=[item,sold,{...sold,brand:'Kapital',slug:'pants',name:'Wide denim',category:'Bottoms',addedOn:3}];
 const html=await visit('archive?brand=Needles&category=Jackets%20%26%20Outerwear',items);
 assert.match(html,/Indigo jacket/);assert.match(html,/No. 002/);assert.match(html,/>Sold</);
 assert.doesNotMatch(html,/Wide denim|Cotton shirt|€349/);
 assert.match(await visit('archive?brand=Needles&category=Bottoms',items),/No archived pieces/);
 assert.doesNotMatch(await visit('shop',items),/Indigo jacket|Wide denim/);
 const product=await visit(createProductRoutes(items).urlFor(sold.slug),items);
 assert.match(product,/Missed this one/);assert.match(product,/Cotton shirt/);
 assert.doesNotMatch(product,/Wide denim|€349.*Missed this one|action="\/bag\/add"/);
 sold.active=false;
 try{assert.match(await visit('archive',[item,sold]),/first pieces are still/)}finally{sold.active=true}
});
test('archive menu threshold and empty state',async()=>{
 const items=Array.from({length:12},(_,i)=>({...sold,slug:'coat-'+i,name:'Coat '+i}));
 const empty=await visit('archive',[item]);assert.match(empty,/noindex,follow/);
 assert.doesNotMatch(empty,/class="ft-link" href="archive"/);
 const eleven=await visit('shop',items.slice(1));assert.match(eleven,/class="ft-link" href="archive"/);
 assert.doesNotMatch(eleven,/href="archive">Archive</);
 assert.match(await visit('shop',items),/href="archive">Archive</);
});
