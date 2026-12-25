import test from 'node:test';
import assert from 'node:assert/strict';
import {readCatalog} from './catalog.mjs';
const SHOP_CATALOG_URL='https://japansterdam-api.sam-jesse.workers.dev/public/products';
test('separate account reads fresh public references without access to shop tables or hidden product fields',async()=>{
  const refs=await readCatalog({SHOP_CATALOG_URL,RADAR_DB:{prepare(){throw Error('no cross-account database access');}}},async()=>Response.json([{name:'Needles jacket',brand:'Needles',price:240,description:'not required'},{name:'Draft',brand:'Kapital',price:100,active:false}]));
  assert.deepEqual(refs,[{name:'Needles jacket',brand:'Needles',price:240}]);
});
test('unavailable or malformed public inventory stops assessment; no stale fallback',async()=>{
  for(const response of [new Response('',{status:503}),Response.json([]),Response.json([{name:'Invalid',brand:'Needles',price:null}])])await assert.rejects(readCatalog({SHOP_CATALOG_URL},async()=>response),/RADAR_INVENTORY_FAILED/);
  await assert.rejects(readCatalog({SHOP_CATALOG_URL:'https://untrusted.example'}),/RADAR_INVENTORY_FAILED/);
});

test('same-account radar uses the shop service without broadening the returned fields',async()=>{
 let calls=0;const refs=await readCatalog({SHOP_CATALOG_URL,SHOP_API:{fetch:async url=>{assert.equal(url,SHOP_CATALOG_URL);calls++;return Response.json([{name:'Kapital coat',brand:'Kapital',price:300,description:'not needed'}]);}}});
 assert.equal(calls,1);assert.deepEqual(refs,[{name:'Kapital coat',brand:'Kapital',price:300}]);
});

test('scheduled scan passes global fetch explicitly and still uses binding',async()=>{let calls=0;await readCatalog({SHOP_CATALOG_URL,SHOP_API:{fetch:async()=>{calls++;return Response.json([{name:'Coat',brand:'Kapital',price:300}]);}}},fetch);assert.equal(calls,1);});
