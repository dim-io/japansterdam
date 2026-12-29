import test from 'node:test';
import assert from 'node:assert/strict';
import {serverShop,addForm} from './basic-shop.mjs';
import {productHTML,shopCategoryHTML} from './render.mjs';
import {footwearCards,optionsFor,shoeView} from '../../js/footwear-options.js';
import {createProductRoutes} from '../../js/product-urls.js';

const a={category:'Footwear',brand:'Shoes Like Pottery',price:130,name:'Shoes Like Pottery 01JP Low Top Sneaker Beige',size:'36',slug:'a',images:['a.jpg'],addedOn:2};
const b={...a,size:'37',slug:'b',images:['b.jpg'],addedOn:1};
const black={...a,name:'Shoes Like Pottery 01JP Low Top Sneaker Black',slug:'black'};
const items=[a,black,b];
test('first position, real size links and model counts',()=>{
 const routes=createProductRoutes(items);
 const shop=serverShop(items,new URLSearchParams());
 assert.equal(shop.count,2);
 assert.match(shop.html,/Sizes 36, 37/);
 assert.match(shopCategoryHTML(items),/Footwear .*?>2</);
 assert.deepEqual(footwearCards(items).map(p=>p.slug),['a','black']);
 for(const pair of [a,b]){
  const filtered=serverShop(items,new URLSearchParams({size:'EU '+pair.size}));
  assert.equal(filtered.count,pair===a?2:1);
  assert.ok(filtered.html.includes('href="'+routes.urlFor(pair.slug)+'"'));
  const html=productHTML(pair,items,{product:{}});
  assert.match(html,/Select your size/);
  assert.ok(html.includes('aria-current="page">'+pair.size+'</a>'));
  for(const opt of [a,b])assert.ok(html.includes('href="'+routes.urlFor(opt.slug)+'"'));
  assert.ok(addForm(pair.slug,'token').includes('value="'+pair.slug+'"'));
 }
});
test('sold and hidden sizes disappear, other pieces remain independent',()=>{
 for(const delta of [{sold:true},{active:false}]){
  const catalog=[{...a,...delta},b];
  assert.equal(optionsFor(b,catalog).length,0);
  assert.doesNotMatch(serverShop(catalog,new URLSearchParams()).html,/Sizes 36|Size 36/);
 }
 for(const delta of [{category:'Tops'},{price:150},{size:'36'},{color:'red'}])
  assert.equal(footwearCards([a,{...b,...delta}]).length,2);
});
test('size links share editorial images and fit copy but keep their own inventory',()=>{
 const pairs=[a,b].map(x=>({...x,description:'<p>Handmade.</p><p><strong>Sizing &amp; Fit Advice (Important):</strong></p><p>Because of this roomy fit, this label size '+x.size+' will also comfortably fit someone who normally wears a size '+(+x.size+1)+'.</p><p><br></p>',conditionNotes:x.size==='36'?'without pricetag.':'without original price tag.'}));
 const [first,second]=pairs.map(x=>shoeView(x,pairs));
 assert.deepEqual(second.images,a.images);
 assert.equal(first.description,second.description);
 assert.match(first.description,/36 may also fit an EU 37.*37 may also fit an EU 38/);
 assert.equal(first.conditionNotes,second.conditionNotes);
 assert.equal(second.slug,b.slug);
 assert.equal(second.size,'37');
 assert.deepEqual(pairs[1].images,b.images);
});
