import test from 'node:test';
import assert from 'node:assert/strict';
import {checkDrops} from './monitor-source.mjs';
test('every group gets one dashboard price check in four cycles, without extra scans',()=>{
 const policy={continuous:{},sourceMode:'new-only',brandGroups:Array(18)};
 for(let i=0;i<18;i++)assert.equal([0,1,2,3].filter(c=>checkDrops(policy,i+18*c)).length,1);
 assert.equal(checkDrops({...policy,continuous:null},0),false);
 assert.equal(checkDrops({...policy,sourceMode:'recent-snapshot'},0),false);
});
