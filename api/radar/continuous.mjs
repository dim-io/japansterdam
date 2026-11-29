// Daily reservations preserve finite scan guards and never reset existing counters.
export function continuousPolicy(policy, operation, now=Date.now()) {
  if(!operation.enabled||operation.mode!=='continuous')return policy;
  if(operation.dailyScanLimit!==288||!Number.isFinite(Date.parse(operation.authorizedAt))||now<Date.parse(operation.authorizedAt))throw Error('Invalid continuous authorization');
  const start=new Date(now);start.setUTCHours(0,0,0,0);
  const result={...policy,enabled:true,id:'continuous-'+start.toISOString().slice(0,10),
    startsAt:start.toISOString(),endsAt:new Date(+start+86400000).toISOString(),maxAttempts:288,
    mode:'fresh-rotation',sourceProvider:'topapi-monitor',sourceMode:'new-only',maxResultsPerBrand:20,maxCostPerMonitorRunUsd:.03,
    continuous:{authorizedAt:operation.authorizedAt,previousPilotId:policy.id,historyStartsAt:policy.startsAt}};
  // A new owner confirmation renews only the same previously verified account.
  // Keep the actual confirmation timestamp: day rollover cannot freshen evidence.
  if(operation.freePlanConfirmation?.plan==='free'&&policy.visionAccountConfirmation?.plan==='free'&&policy.visionAccountConfirmation.accountId===policy.deploymentAccountId){
    const confirmedAt=operation.freePlanConfirmation.confirmedAt;
    result.visionAccountConfirmation={...policy.visionAccountConfirmation,source:'owner_confirmation',confirmedAt,authorizedAt:confirmedAt,validUntil:result.endsAt};
    const permission=operation.freePlanConfirmation;
    if(permission.scope==='continuous'&&permission.aiAuthorization==='free-tier-only'&&Number.isFinite(Date.parse(permission.authorizedAt))&&Date.parse(permission.authorizedAt)<=now){
      result.continuous.aiAuthorization='free-tier-only';
      result.visionAccountConfirmation={...result.visionAccountConfirmation,scope:'continuous',authorizedAt:permission.authorizedAt,validUntil:null};
    }
  }
  return result;
}
export async function initializeContinuousDay(query,policy) {
  if(!policy.continuous)return;
  // Repair an existing day too; INSERT OR IGNORE must never reset AI usage or readiness.
  await query('INSERT OR IGNORE INTO radar_vision_control (id) VALUES (?)',[policy.id]);
  if((await query('SELECT id FROM radar_control WHERE id=?',[policy.id])).length)return;
  if(!(await query('SELECT id FROM radar_control WHERE id=?',[policy.continuous.previousPilotId])).length)throw Error('Previous radar history missing');
  // Include yesterday's research queue. Seen IDs are already deduplicated globally.
  const yesterday='continuous-'+new Date(Date.parse(policy.startsAt)-86400000).toISOString().slice(0,10);
  for(const source of [yesterday,policy.continuous.previousPilotId]) {
    await query('INSERT OR IGNORE INTO radar_research SELECT ?,item_id,data,priority,state,photo_state,first_seen,last_seen FROM radar_research WHERE pilot_id=?',[policy.id,source]);
  }
  await query('INSERT OR IGNORE INTO radar_control (id) VALUES (?)',[policy.id]);
}
