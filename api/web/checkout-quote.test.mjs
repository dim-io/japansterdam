import test from 'node:test';
import assert from 'node:assert/strict';
import {createQuoteState} from '../../js/checkout-quote.js';
function fixture(){
 const pending=[],changes=[];
 const state=createQuoteState((slugs,country)=>new Promise((resolve,reject)=>pending.push({slugs,country,resolve,reject})),change=>changes.push(change));
 return {state,pending,changes};
}
test('shipping totals belong to the latest country and bag, even when requests finish out of order',async()=>{
 const {state,pending,changes}=fixture();
 const old=state.load(['one'],'NL'),fresh=state.load(['one','two'],'DE');
 pending[1].resolve({shipping:1500,total:4500});await fresh;
 pending[0].resolve({shipping:795,total:1795});await old;
 assert.deepEqual(state.current(['one','two'],'DE'),{shipping:1500,total:4500});
 assert.equal(state.current(['one'],'NL'),null);
 assert.deepEqual(changes.map(c=>c.status),['loading','loading','ready']);
});
test('clearing the country or removing the bag cancels pending totals and errors',async()=>{
 const {state,pending,changes}=fixture();
 const old=state.load(['one'],'NL');await state.load(['one'],'');
 pending[0].reject(Error('late network failure'));await old;
 assert.deepEqual(changes.map(c=>c.status),['loading','idle']);
 const newer=state.load(['one'],'DE');state.reset();
 pending[1].resolve({shipping:1000,total:2000});await newer;
 assert.equal(state.current(['one'],'DE'),null);
 assert.equal(changes.at(-1).status,'loading');
});
test('a failed refresh invalidates an earlier successful quote until a new total arrives',async()=>{
 const {state,pending,changes}=fixture();
 const first=state.load(['one'],'NL');pending[0].resolve({total:1795});await first;
 const retry=state.load(['one'],'NL');assert.equal(state.current(['one'],'NL'),null);
 pending[1].reject(Error('offline'));await retry;
 assert.equal(changes.at(-1).status,'error');assert.equal(state.current(['one'],'NL'),null);
});
