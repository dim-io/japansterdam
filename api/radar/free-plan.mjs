export const ACCOUNT_ID = 'test-account-id';
export function validOwnerConfirmation(policy, now=Date.now()) {
  const c=policy?.visionAccountConfirmation;
  const accountId=policy?.deploymentAccountId||ACCOUNT_ID;
  const issued=Date.parse(c?.confirmedAt),authorized=Date.parse(c?.authorizedAt || c?.confirmedAt),expires=Date.parse(c?.validUntil),end=Date.parse(policy?.endsAt);
  if(c?.scope==='continuous')return policy?.enabled===true&&policy?.continuous?.aiAuthorization==='free-tier-only'
    &&c.accountId===accountId&&c.plan==='free'&&c.source==='owner_confirmation'&&c.validUntil===null
    &&Number.isFinite(issued)&&Number.isFinite(authorized)&&issued<=authorized&&authorized<=now
    &&Number.isFinite(end)&&now>=Date.parse(policy.startsAt)&&now<end;
  return c?.accountId===accountId&&c.plan==='free'&&['owner_confirmation','dashboard_current_plan'].includes(c.source)
    &&Number.isFinite(issued)&&Number.isFinite(expires)&&issued<=now+300000&&now>=issued&&now<expires
    &&expires===end&&expires>authorized&&authorized>=issued&&authorized<=now+300000&&expires-authorized<=86400000+3600000&&authorized-issued<=86400000;
}
export function freePlanDecision({ok=false,data=null,status=0}={},policy,now=Date.now()) {
  if(ok&&data?.success===true&&Array.isArray(data.result)) {
    if(data.result.some(s=>/workers?/i.test(String(s.rate_plan?.id||'')+' '+String(s.rate_plan?.public_name||s.rate_plan?.name||''))&&!/free/i.test(String(s.rate_plan?.id||'')+' '+String(s.rate_plan?.public_name||s.rate_plan?.name||'')))) return {allowed:false,basis:'paid_worker_plan_detected'};
    if(data.result.length===0&&(!data.result_info?.total_count||data.result_info.total_count===0))return {allowed:true,basis:'account_api'};
  }
  return validOwnerConfirmation(policy,now)?{allowed:true,basis:policy.visionAccountConfirmation.scope==='continuous'?'owner_confirmation_for_continuous_free_tier':'owner_confirmation_for_current_trial'}:{allowed:false,basis:'free_plan_not_confirmed'};
}
