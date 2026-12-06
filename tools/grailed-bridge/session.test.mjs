import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grailedState, sealSession, openSession, loginWithEmail } from './session.mjs';

const token='a'.repeat(64);
const state={cookies:[{name:'session',value:'private-session-token',domain:'.grailed.com',path:'/'}],origins:[]};

test('session persists encrypted, varies each save, and requires the original worker key',()=>{
 const first=sealSession(state,token),second=sealSession(state,token);
 assert.deepEqual(openSession(first,token),state);
 assert.notEqual(first.data,second.data);
 assert.ok(!JSON.stringify(first).includes('private-session-token'));
 assert.throws(()=>openSession(first,'b'.repeat(64)),/cannot be opened/);
});

test('modified encrypted session and malformed records are rejected',()=>{
 const record=sealSession(state,token);
 const data=Buffer.from(record.data,'base64');data[0]^=1;
 assert.throws(()=>openSession({...record,data:data.toString('base64')},token),/cannot be opened/);
 for(const record of [null,{}, {version:2}]) assert.throws(()=>openSession(record,token));
});

test('sessions reject foreign cookie domains and origins',()=>{
 for(const domain of ['evilgrailed.com','grailed.com.evil.test','google.com','']){
  assert.throws(()=>grailedState({...state,cookies:[{...state.cookies[0],domain}]}));
 }
 for(const origin of ['http://www.grailed.com','https://www.grailed.com.evil.test','https://google.com']){
  assert.throws(()=>grailedState({...state,origins:[{origin,localStorage:[]}]}));
 }
 assert.throws(()=>grailedState({cookies:[],origins:[]}));
 assert.throws(()=>sealSession(state,'weak-key'));
});

test('credentials are not entered when login navigates off Grailed',async()=>{
 let fills=0;
 const control={click:async()=>{},isVisible:async()=>true,waitFor:async()=>{},fill:async()=>{fills++;},or(){return this;}};
 const page={goto:async()=>{},url:()=> 'https://other.example/login',getByRole:()=>control,locator:()=>control};
 await assert.rejects(loginWithEmail(page,'test@example.com','secret'),/Unexpected login destination/);
 assert.equal(fills,0);
});

test('missing credentials stop before any navigation',async()=>{
 let visits=0;
 await assert.rejects(loginWithEmail({goto:async()=>{visits++;}},'', ''),/encrypted Apify input/);
 assert.equal(visits,0);
});

test('failed login is attempted once without resubmitting credentials',async()=>{
 let submissions=0;
 const login={click:async()=>{},or(){return this;}};
 const field={waitFor:async(opts)=>{if(opts?.state==='hidden')throw new Error('Verification required');},fill:async()=>{},isVisible:async()=>true};
 const page={goto:async()=>{},url:()=> 'https://www.grailed.com',locator:()=>field,getByRole:(_role,{name})=>{
  if(String(name).includes('sign in'))return {click:async()=>{submissions++;}};
  if(String(name).includes('with email'))return {...login,isVisible:async()=>true};
  return login;
 }};
 await assert.rejects(loginWithEmail(page,'test@example.com','secret'),/Verification required/);
 assert.equal(submissions,1);
});
