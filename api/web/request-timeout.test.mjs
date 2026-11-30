import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {withRequestTimeout} from '../../js/request-timeout.js';

test('request deadlines prefer the native timeout signal',async t=>{
 const controller=new AbortController();
 t.mock.method(AbortSignal,'timeout',milliseconds=>{assert.equal(milliseconds,123);return controller.signal;});
 assert.equal(await withRequestTimeout(123,async signal=>{assert.equal(signal,controller.signal);return 'ready';}),'ready');
});

test('missing native timeout still cancels a stalled response body',async t=>{
 const original=Object.getOwnPropertyDescriptor(AbortSignal,'timeout');
 Object.defineProperty(AbortSignal,'timeout',{...original,value:undefined});
 t.after(()=>Object.defineProperty(AbortSignal,'timeout',original));
 await assert.rejects(withRequestTimeout(10,async signal=>{
  // Model headers arriving successfully, followed by a body that never finishes.
  await Promise.resolve();
  return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
 }),{name:'AbortError'});
});

test('fallback clears its deadline after success and server errors',async t=>{
 const original=Object.getOwnPropertyDescriptor(AbortSignal,'timeout');
 Object.defineProperty(AbortSignal,'timeout',{...original,value:undefined});
 t.after(()=>Object.defineProperty(AbortSignal,'timeout',original));
 const signals=[];
 assert.equal(await withRequestTimeout(10,async signal=>{signals.push(signal);return 42;}),42);
 const failure=new Error('Server rejected request');
 await assert.rejects(withRequestTimeout(10,async signal=>{signals.push(signal);throw failure;}),error=>error===failure);
 await delay(25);
 assert.ok(signals.every(signal=>!signal.aborted),'Completed requests do not keep a pending fallback timer');
});
