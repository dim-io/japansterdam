import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createProductImageRoutes, parseProductImageURL, productImageAlt} from '../../js/product-images.js';
import {imageVariant, responsiveAttrs} from '../../js/responsive-images.js';
import {sitemapXML} from '../src/sitemap.mjs';
import worker from './worker.mjs';
const origin='https://japansterdam.com';
const piece={slug:'matthew-shirt-8jsrn',name:'KAPITAL Kountry Light Ecru Lumber Pants',brand:'KAPITAL',size:'4',price:320,condition:'Excellent',category:'Bottoms',description:'<p>Workwear.</p>',images:['assets/img/products/matthew-shirt-8jsrn-1.jpg','https://japansterdam-api.sam-jesse.workers.dev/img/products/uuid.jpg'],imageFrames:[{url:'assets/img/products/matthew-shirt-8jsrn-1.jpg',fit:'contain',x:20,y:60,rotation:90}]};
const alias=(p=piece)=>createProductImageRoutes([p]).products[0];
function fixture(products=[piece]) {
 const seen=[];
 const env={SOURCE_FETCH:async(url,options={})=>{
  seen.push([String(url),options.method||'GET']);
  if(String(url).endsWith('/public/products'))return Response.json(products);
  if(String(url).endsWith('/public/content'))return Response.json({site:{},journal:{articles:[]}});
  if(String(url).endsWith('/checkout/config'))return Response.json({});
  assert.equal(String(url),piece.images[1]);
  return new Response(options.method==='HEAD'?null:new Uint8Array([255,216,255,217]),{headers:{'Content-Type':'image/jpeg',ETag:'"upload"'}});
 },ASSETS:{fetch:async req=>{
  const path=new URL(req.url).pathname;seen.push([path,req.method]);
  if(path==='/product.html')return new Response(await readFile(new URL('../../product.html',import.meta.url),'utf8'));
  if(path.startsWith('/assets/optimized/'))return new Response('Not built',{status:404});
  assert.equal(path,'/'+piece.images[0]);
  return new Response(req.method==='HEAD'?null:new Uint8Array([255,216,255,217]),{headers:{'Content-Type':'image/jpeg',ETag:'"local"'}});
 }}};
 return {env,seen};
}
test('descriptive names cover both legacy template files and uploaded UUIDs without mutating CMS frames',()=>{
 const p=alias();
 for(const src of p.images){assert.match(src,/^\/images\/products\/kapital-kountry-light-ecru-lumber-pants-photo-[a-f0-9]{16}\.jpg$/);assert(!src.includes('matthew'));assert(!src.includes('uuid'));}
 assert.notEqual(p.images[0],p.images[1]);assert.equal(p.imageFrames[0].url,p.images[0]);assert.equal(p.imageFrames[0].rotation,90);assert.equal(piece.imageFrames[0].url,piece.images[0]);
 assert.deepEqual(createProductImageRoutes([p]).products,[p]);
 const renamed=alias({...piece,name:'Renamed indigo trousers',images:[...piece.images].reverse()});
 assert.equal(parseProductImageURL(renamed.images[1]).id,parseProductImageURL(p.images[0]).id);
 assert.equal(productImageAlt(piece,1),'KAPITAL Kountry Light Ecru Lumber Pants — photo 2');
});
test('only owned unsigned source images receive aliases; hostile and third-party URLs remain unfetched',()=>{
 for(const src of ['https://outside.example/image.jpg','https://japansterdam.com/assets/img/a.jpg?token=private','https://user@japansterdam.com/assets/img/a.jpg','data:image/png;base64,abc','javascript:alert(1)'])assert.equal(alias({...piece,images:[src]}).images[0],src);
 assert.equal(createProductImageRoutes([{...piece,active:false}]).byID.size,0);
 assert.equal(parseProductImageURL('/images/products/not-an-image.jpg'),null);
 assert.equal(parseProductImageURL('https://outside.example'+alias().images[0]),null);
});
test('original aliases deliver actual image bytes for GET and HEAD and preserve source ETags',async()=>{
 for(const [index,etag] of [[0,'"local"'],[1,'"upload"']])for(const method of ['GET','HEAD']){
  const {env,seen}=fixture();const r=await worker.fetch(new Request(origin+alias().images[index],{method}),env);
  assert.equal(r.status,200);assert.equal(r.headers.get('Content-Type'),'image/jpeg');assert.equal(r.headers.get('ETag'),etag);assert.equal((await r.arrayBuffer()).byteLength,method==='HEAD'?0:4);
  assert.equal(seen.filter(([url])=>url.endsWith('/public/content')||url.endsWith('/checkout/config')).length,0);
 }
});
test('responsive aliases use existing WebP variants and fall back to the descriptive original for new uploads',async()=>{
 const p=alias();const variant=imageVariant(p.images[1],480);assert.match(variant,/-480\.webp$/);assert.match(responsiveAttrs(p.images[1]),/960w/);
 const {env}=fixture();let r=await worker.fetch(new Request(origin+variant),env);assert.equal(r.status,302);assert.equal(r.headers.get('Location'),p.images[1]);
 env.ASSETS.fetch=async req=>{assert.equal(new URL(req.url).pathname,'/assets/optimized/uploads/uuid.jpg-480.webp');return new Response('webp',{headers:{'Content-Type':'image/webp'}});};
 r=await worker.fetch(new Request(origin+variant),env);assert.equal(r.status,200);assert.equal(r.headers.get('Content-Type'),'image/webp');assert.equal(await r.text(),'webp');
});
test('renamed aliases redirect to the current descriptive URL; hidden, missing and malformed requests are real errors',async()=>{
 const old=alias().images[0],p={...piece,name:'Renamed trousers'};
 let r=await worker.fetch(new Request(origin+old),fixture([p]).env);assert.equal(r.status,301);assert.equal(r.headers.get('Location'),alias(p).images[0]);
 for(const path of [old,'/images/products/arbitrary.jpg','/images/products/anything-photo-0000000000000000.jpg']){
  r=await worker.fetch(new Request(origin+path),fixture([{...piece,active:false}]).env);assert.equal(r.status,404);assert.match(r.headers.get('Cache-Control'),/no-store/);
 }
 const {env}=fixture();env.SOURCE_FETCH=async()=>new Response('Down',{status:503});assert.equal((await worker.fetch(new Request(origin+old),env)).status,503);
});
test('image sitemap and server HTML agree on image URLs, schema, responsive sources and crop coordinates',async()=>{
 const {env}=fixture();const r=await worker.fetch(new Request(origin+'/product.html?p=kapital-kountry-light-ecru-lumber-pants'),env);assert.equal(r.status,200);const html=await r.text();const p=alias();
 assert(html.includes('src="'+p.images[0]+'"'));assert(html.includes(imageVariant(p.images[0],320)));assert(html.includes('object-position:20% 60%'));assert(html.includes('twitter:image'));assert(html.includes('"image":["'+origin+p.images[0]+'"'));assert.match(r.headers.get('X-Robots-Tag'),/max-image-preview:large/);
 const xml=sitemapXML([piece,{...piece,slug:'hidden',active:false,name:'Secret'}],{journal:{articles:[{slug:'public',title:'Story',published:true,cover:'/assets/img/site/cover.jpg'},{slug:'draft',title:'Draft',published:false,cover:'/secret.jpg'}]}});
 assert(xml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));for(const src of p.images)assert(xml.includes('<image:loc>'+origin+src+'</image:loc>'));assert(!xml.includes('matthew-shirt'));assert(!xml.includes('Secret'));assert(!xml.includes('/secret.jpg'));assert(xml.includes('/assets/img/site/cover.jpg'));
});
