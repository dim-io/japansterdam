import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNT_ID,freePlanDecision,validOwnerConfirmation } from './free-plan.mjs';
import {continuousPolicy} from './continuous.mjs';
const now=Date.now(),end=new Date(now+3600000).toISOString();
const policy={endsAt:end,visionAccountConfirmation:{accountId:ACCOUNT_ID,plan:'free',source:'owner_confirmation',confirmedAt:new Date(now-1000).toISOString(),validUntil:end}};
test('an explicit current-trial owner confirmation can resolve unavailable plan reads without granting billing access',()=>{
 assert.equal(freePlanDecision({status:403},policy,now).allowed,true);
 assert.equal(freePlanDecision({status:403},{endsAt:end},now).allowed,false);
 assert.equal(validOwnerConfirmation(policy,now+7200000),false);
 assert.equal(validOwnerConfirmation({...policy,endsAt:new Date(now+7200000).toISOString()},now),false);
 assert.equal(validOwnerConfirmation({...policy,visionAccountConfirmation:{...policy.visionAccountConfirmation,accountId:'other'}},now),false);
});
test('a detected paid Workers plan overrides an owner confirmation',()=>{
 assert.equal(freePlanDecision({ok:true,data:{success:true,result:[{rate_plan:{id:'WORKERS_PAID'}}]}},policy,now).allowed,false);
 assert.equal(freePlanDecision({ok:true,data:{success:true,result:[]}},null,now).allowed,true);
});

test('explicit continuous Free-tier authorization survives midnight and redeployment only on the confirmed account',()=>{
 const op={enabled:true,mode:'continuous',authorizedAt:new Date(now-1000).toISOString(),dailyScanLimit:288,freePlanConfirmation:{plan:'free',confirmedAt:new Date(now-7*86400000).toISOString(),authorizedAt:new Date(now-1000).toISOString(),scope:'continuous',aiAuthorization:'free-tier-only'}};
 const base={...policy,enabled:true,id:'old',startsAt:new Date(now-86400000).toISOString(),deploymentAccountId:ACCOUNT_ID};
 for(const time of [now,now+86400000,now+90*86400000]){
  const current=continuousPolicy(base,op,time);
  assert.equal(freePlanDecision({status:403},current,time).allowed,true);
  assert.equal(current.visionAccountConfirmation.confirmedAt,op.freePlanConfirmation.confirmedAt);
  assert.equal(freePlanDecision({ok:true,data:{success:true,result:[{rate_plan:{id:'workers_paid'}}]}},current,time).allowed,false);
 }
 assert.equal(validOwnerConfirmation(continuousPolicy({...base,deploymentAccountId:'other'},op,now),now),false);
 assert.equal(validOwnerConfirmation(continuousPolicy(base,{...op,freePlanConfirmation:{...op.freePlanConfirmation,aiAuthorization:'paid'}},now),now),false);
 assert.equal(validOwnerConfirmation({...continuousPolicy(base,op,now),continuous:null},now),false);
 assert.equal(validOwnerConfirmation({...continuousPolicy(base,op,now),enabled:false},now),false);
});


test('a separately authorized second 24-hour trial retains the original Free confirmation and rejects stale or unrelated confirmations',()=>{
 const issued=new Date(now-3*3600000).toISOString(),authorized=new Date(now-1000).toISOString(),expires=new Date(now+23*3600000).toISOString();
 const p={endsAt:expires,visionAccountConfirmation:{accountId:ACCOUNT_ID,plan:'free',source:'owner_confirmation',confirmedAt:issued,authorizedAt:authorized,validUntil:expires}};
 assert.equal(validOwnerConfirmation(p,now),true);
 assert.equal(validOwnerConfirmation({...p,visionAccountConfirmation:{...p.visionAccountConfirmation,confirmedAt:new Date(now-48*3600000).toISOString()}},now),false);
 assert.equal(validOwnerConfirmation({...p,endsAt:new Date(now+72*3600000).toISOString()},now),false);
});
