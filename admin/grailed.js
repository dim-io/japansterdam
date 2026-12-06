export async function grailedView({root,h,api,toast,products}) {
 const data=await api('/admin/grailed'),settings=data.settings;
 const links=new Map(data.links.map(link=>[link.slug,link]));
 const status=h('p',{class:'hint'},settings.enabled?'Worker access enabled. Last contact: '+(settings.last_contact?new Date(settings.last_contact).toLocaleString():'waiting for the first run'):'Automation is paused. Connect and test the Apify worker before enabling it.');
 const taskId=h('input',{type:'text',value:settings.task_id||'',placeholder:'Apify task ID','aria-label':'Apify task ID'});
 const enabled=h('input',{type:'checkbox',checked:!!settings.enabled});
 enabled.addEventListener('change',async()=>{
  try{await api('/admin/grailed/settings',{method:'POST',body:{enabled:enabled.checked,taskId:taskId.value}});toast(enabled.checked?'Worker access enabled':'Automation paused');}
  catch(e){enabled.checked=!enabled.checked;toast(e.message,true);}
 });
 const secretHost=h('div',{});
 const tokenButton=h('button',{class:'btn',type:'button',onclick:async()=>{
  if(settings.configured&&!confirm('Replace the worker token? The current worker will lose access and automation will be paused.'))return;
  try {
   const result=await api('/admin/grailed/settings',{method:'POST',body:{rotateToken:true}});
   enabled.checked=false;
   const field=h('textarea',{rows:'2',readonly:true,'aria-label':'Private worker token'},result.token);
   secretHost.replaceChildren(h('p',{class:'hint'},'Copy this token into the private Apify Actor input. It is shown once. Keep it private.'),field);
   settings.configured=true;toast('Token created. Automation paused.');
  }catch(e){toast(e.message,true);}
 }},settings.configured?'Replace worker token':'Create worker token');
 const search=h('input',{type:'search',placeholder:'Find a piece or linked listing…','aria-label':'Find Grailed piece'});
 const list=h('div',{}),jobs=h('section',{class:'panel'},h('h2',{},'Recent jobs'));
 for(const job of data.jobs){
  const piece=products.find(p=>p.slug===job.slug);
  jobs.append(h('p',{},(piece?.name||job.slug)+' · '+job.kind+' · '+job.state+(job.detail?' · '+job.detail:'')+' · '+new Date(job.updated_at).toLocaleString()));
 }
 if(!data.jobs.length)jobs.append(h('p',{class:'hint'},'No jobs yet. Link an existing listing or prepare a draft.'));
 function draw(){
  list.replaceChildren();
  const query=search.value.toLowerCase();
  const sorted=[...products].sort((a,b)=>Number(!!links.get(b.slug)?.listing_url)-Number(!!links.get(a.slug)?.listing_url));
  for(const p of sorted.filter(p=>(p.name+' '+p.brand+' '+(links.get(p.slug)?.listing_url||'')).toLowerCase().includes(query))){
   const link=links.get(p.slug)||{};
   const url=h('input',{type:'url',value:link.listing_url||'',placeholder:'https://www.grailed.com/listings/…','aria-label':'Grailed listing URL for '+p.name});
   const price=h('input',{type:'number',min:'0.01',step:'0.01',value:link.usd_price||'','aria-label':'Grailed USD price for '+p.name});
   const note=h('p',{class:'hint'},(link.state||'Not linked')+(link.checked_at?' · Checked '+new Date(link.checked_at).toLocaleString():'')+(link.error?' · '+link.error:''));
   const route='/admin/grailed/products/'+encodeURIComponent(p.slug);
   const save=async()=>{
    await api(route,{method:'PUT',body:{url:url.value.trim(),priceUSD:price.value}});
    links.set(p.slug,{...link,listing_url:url.value.trim(),usd_price:price.value});note.textContent='Saved. A status check is queued for linked listings.';toast('Grailed settings saved');
   };
   const queue=kind=>async()=>{
    try{
     let reviewed=false;
     if(kind==='draft'&&data.jobs.some(job=>job.slug===p.slug&&job.kind==='draft'&&job.state==='blocked')){
      if(!confirm('A previous draft attempt needs review. Have you checked Grailed Drafts and confirmed this piece has no existing draft?'))return;
      reviewed=true;
     }
     await save();await api(route+'/queue',{method:'POST',body:{kind,reviewed}});toast(kind+' queued. The Apify worker must be connected and running.');}
    catch(e){toast(e.message,true);}
   };
   const pack=async()=>api(route+'/package');
   const copy=h('button',{type:'button',class:'btn',onclick:async()=>{
    try {const d=await pack();await navigator.clipboard.writeText(d.title+'\n\n'+d.description);toast('Title and description copied');}catch(e){toast(e.message,true);}
   }},'Copy listing text');
   const download=h('button',{type:'button',class:'btn',onclick:async()=>{
    try{const d=await pack(),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));a.download=p.slug+'-grailed.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}catch(e){toast(e.message,true);}
   }},'Download listing package');
   list.append(h('details',{class:'panel'},h('summary',{},p.name+' · '+(p.sold?'Sold':p.active===false?'Inactive':'Available')+(link.listing_url?' · Linked':'')),
    h('p',{class:'hint'},'Shop price €'+p.price+'. Set the Grailed price separately in USD.'),
    h('label',{},'Grailed listing URL',url),h('label',{},'Grailed price (USD)',price),note,
    h('div',{class:'toolbar'},
     h('button',{type:'button',class:'btn',onclick:()=>save().catch(e=>toast(e.message,true))},'Save link and price'),copy,download,
     h('button',{type:'button',class:'btn',onclick:queue('check')},'Check status'),
     h('button',{type:'button',class:'btn',onclick:queue('draft')},'Queue draft')),
    link.listing_url?h('p',{},h('a',{href:link.listing_url,target:'_blank',rel:'noopener'},'Open Grailed listing ↗')):null,
    h('p',{class:'hint'},'Photos'),...(p.images||[]).map((src,i)=>h('a',{href:new URL(src,'https://japansterdam.com').href,target:'_blank',rel:'noopener',style:'display:inline-block;margin:0 12px 12px 0'},'Photo '+(i+1)+' ↗'))
   ));
  }
 }
 search.addEventListener('input',draw);
 root.replaceChildren(h('section',{class:'panel'},h('h2',{},'Japansterdam ↔ Grailed'),
  h('p',{},'Link each piece to one Grailed listing. Shop sales and inactive pieces queue a removal automatically. A confirmed Grailed sale marks the shop piece sold. Missing listings and failed runs require review.'),
  status,h('label',{},'Apify task ID (optional immediate dispatch)',taskId),
  h('button',{class:'btn',type:'button',onclick:async()=>{try{await api('/admin/grailed/settings',{method:'POST',body:{enabled:enabled.checked,taskId:taskId.value}});toast('Task settings saved');}catch(e){toast(e.message,true);}}},'Save task settings'),
  h('label',{class:'switch'},enabled,'Enable Apify worker access'),tokenButton,secretHost,
  h('p',{class:'hint'},'Worker endpoint: https://japansterdam-api.sam-jesse.workers.dev/grailed/worker/claim. Cloud Grailed login and the Actor schedule must be configured separately.'),
  h('a',{href:'https://console.apify.com/actors/development',target:'_blank',rel:'noopener'},'Open Apify ↗')),
  h('div',{class:'toolbar'},search,h('button',{class:'btn',type:'button',onclick:()=>grailedView({root,h,api,toast,products})},'Refresh status')),list,jobs);
 draw();
}
