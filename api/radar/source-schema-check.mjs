// Read one already-completed acceptance dataset. No new scraper run or messages.
import {monitorRow} from './monitor-source.mjs';
import policy from '../../tools/deal-radar/pilot-v4.json' with {type:'json'};
if(policy.sourceProvider==='topapi-monitor'){
 const get=async path=>{const r=await fetch('https://api.apify.com/v2'+path,{headers:{Authorization:'Bearer '+process.env.APIFY_TOKEN},redirect:'manual',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Source fixture not available');return r.json();};
 // Apify expires historical runs. Verify a recent real listing instead.
 const runs=(await get('/acts/topapi~vinted-scraper/runs?desc=true&status=SUCCEEDED&limit=200')).data.items;
 let checked=0, verified=false;
 for(const run of runs){
  if(run.status!=='SUCCEEDED'||!run.finishedAt||!/^[a-zA-Z0-9]+$/.test(run.defaultDatasetId||''))continue;
  if(/Nothing was charged\.|First monitor run:/.test(run.statusMessage||''))continue;
  if(++checked>20)break;
  const rows=await get('/datasets/'+run.defaultDatasetId+'/items?clean=true&format=json&limit=60');
  for(const row of rows){
   const item=monitorRow(row,run.finishedAt);
   if(item&&typeof item.price==='number'&&item.available===true&&item.condition&&item.publishedAt&&item.photoUrls?.length){
    verified=true;break;
   }
  }
  if(verified)break;
 }
 if(!verified)throw Error('Replacement source schema not verified');
 console.log('Verified price, availability, condition, publication and photos on a recent source item');
}
