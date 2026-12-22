import {launchAt,applySchedule} from '../src/checkout.mjs';
import assert from 'node:assert/strict';
const raw={mode:'live',provider:'stripe',enabled:false,opensAt:launchAt};
assert.equal(launchAt,Date.parse('2027-01-02T09:00:00Z'));
assert.equal(applySchedule(raw,launchAt-1).enabled,false);
assert.equal(applySchedule(raw,launchAt).enabled,true);
assert.equal(applySchedule(raw,launchAt+1000).enabled,true);
for(const diff of [{mode:'test'},{provider:'mollie'},{opensAt:null}])assert.equal(applySchedule({...raw,...diff},launchAt).enabled,false);
