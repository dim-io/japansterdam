// Checkout setup and order management use the existing authenticated admin client.
export async function commerceView({view,root,h,api,toast,products}){
 const euro=c=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(c/100);
 if(view==='orders'){
  const orders=await api('/admin/orders');
  const cards=orders.map(o=>{
   const info=h('div',{class:'item'},h('h3',{},'JPN-'+o.id),h('p',{},`${o.mode.toUpperCase()} · ${o.status} · ${euro(o.total)} · ${o.fulfillment}`),h('p',{},new Date(o.createdAt).toLocaleString('nl-NL')),h('p',{},o.customer.name+' · '+o.customer.email),h('p',{},[o.customer.street,o.customer.zip+' '+o.customer.city,o.customer.country].join(', ')),h('p',{},o.items.map(p=>p.brand+' '+p.name+' / '+p.size).join(' · ')));
   if(o.customer.note)info.append(h('p',{},'Customer note: '+o.customer.note));
   if(o.setupError)info.append(h('p',{class:'form-error'},'Payment setup is unconfirmed. Keep the piece reserved and check the payment provider.'));
   if(o.refunded||o.chargeback)info.append(h('p',{class:'form-error'},`Refunded: ${euro(o.refunded)} · Charged back: ${euro(o.chargeback)}. Check the payment provider before shipping.`));
   if(o.withdrawal)info.append(h('p',{class:'form-error'},'Withdrawal requested '+new Date(o.withdrawal.requested_at).toLocaleString('nl-NL')+' · '+o.withdrawal.note));
   if(o.messages.length)info.append(h('p',{class:'hint'},'Confirmations: '+o.messages.map(m=>m.kind+' '+m.state+(m.attempts>=5?' — check delivery manually':'')).join(' · ')));
   const refresh=h('button',{class:'btn btn--sm',onclick:async()=>{refresh.disabled=true;try{await api('/admin/orders/'+o.id,{method:'POST',body:{action:'sync'}});await commerceView({view,root,h,api,toast,products});}catch(e){toast(e.message,true);refresh.disabled=false;}}},'Check payment / confirmations');
   info.append(refresh);
   if(o.fulfillment==='shipped'&&o.tracking)info.append(h('p',{},'Tracking: '+o.tracking));
   if(o.mode==='live'&&o.status==='paid'&&!o.refunded&&!o.chargeback&&!o.withdrawal&&o.fulfillment==='unfulfilled'){
    const number=h('input',{type:'text',placeholder:'Tracking number (optional)',maxlength:100,'aria-label':'Tracking number'});
    const tracking=h('input',{type:'url',placeholder:'https://… tracking link (required)',value:o.tracking,'aria-label':'Tracking link'});
    const ship=h('button',{class:'btn btn--sm',onclick:async()=>{if(!tracking.value.trim()||!tracking.checkValidity()||!/^https:\/\//i.test(tracking.value.trim())){toast('Enter the HTTPS tracking link first.',true);return;}ship.disabled=true;try{await api('/admin/orders/'+o.id,{method:'POST',body:{action:'ship',tracking:tracking.value,trackingNumber:number.value}});toast('Marked as shipped. Check tracking email status below.');await commerceView({view,root,h,api,toast,products});}catch(e){toast(e.message,true);ship.disabled=false;}}},'Mark as shipped');info.append(h('p',{class:'hint'},'Mark as shipped emails the tracking link and any tracking number to '+o.customer.email+'. Check both before sending.'),h('div',{class:'toolbar'},tracking,number,ship));
   }
   if(o.mode==='live'&&o.refunded>=o.total&&o.fulfillment!=='returned')info.append(h('button',{class:'btn btn--sm',onclick:async()=>{if(!confirm('Have all returned pieces arrived and been inspected? They will stay marked sold until you manually relist them.'))return;try{await api('/admin/orders/'+o.id,{method:'POST',body:{action:'release-returned',confirmed:true}});toast('Stock released for manual relisting');await commerceView({view,root,h,api,toast,products});}catch(e){toast(e.message,true);}}},'Return received: release for manual relisting'));
   info.append(h('p',{},h('a',{href:o.provider==='stripe'?'https://dashboard.stripe.com/'+(o.mode==='test'?'test/':'')+'payments':'https://my.mollie.com/dashboard/payments',target:'_blank',rel:'noopener'},'Open '+(o.provider==='stripe'?'Stripe':'Mollie')+' for refunds / payment details ↗')));return info;
  });
  root.replaceChildren(h('h1',{},'Orders'),h('p',{class:'hint'},'Live payments and test payments are separate. Test payments never mark real products sold. Refunds are handled in the payment provider dashboard; refunded pieces are not automatically relisted.'),...cards.length?cards:[h('p',{},'No orders yet.')]);return;
 }
 const state=await api('/admin/checkout'),s=state.settings;
 const form=h('form',{class:'commerce-settings'}),fields={};
 form.append(h('h1',{},'Checkout settings'),h('p',{class:'hint'},'Checkout stays off until payment processing, confirmation email, shipping and business details are ready. Until then customers can browse the collection and use the bag; online checkout shows an availability notice.'),h('p',{},`Payment key: ${state.keyMode} · Confirmation email: ${state.emailConfigured?'configured':'not configured'}`));
 const provider=h('select',{'aria-label':'Payment provider'},h('option',{value:'stripe'},'Stripe'),h('option',{value:'mollie'},'Mollie (existing integration)'));provider.value=s.provider||'mollie';
 form.append(h('label',{class:'field'},h('span',{},'Payment provider'),provider),h('p',{class:'hint'},'Save changes before checking the connection or starting a test. Switching providers applies to new orders; existing orders keep their original provider.'));
 const opensAt=Date.parse('2027-01-02T10:00:00+01:00');
 if(s.opensAt||(!s.enabled&&Date.now()<opensAt&&s.provider==='stripe'&&s.mode==='live')){
  const toggle=h('button',{type:'button',class:'btn',onclick:async()=>{
   toggle.disabled=true;
   try{await api('/admin/checkout/schedule',{method:'POST',body:{opensAt:s.opensAt?null:opensAt}});await commerceView({view,root,h,api,toast,products});}
   catch(e){toggle.disabled=false;toast(e.message,true);}
  }},s.opensAt?'Cancel scheduled opening':'Schedule opening for 2 January 2027 at 10:00 CET');
  form.append(h('section',{class:'item'},h('h2',{},s.opensAt?'Scheduled · 2 January 2027 · 10:00 CET':'Launch schedule'),h('p',{},s.opensAt?'Checkout is closed until the countdown ends. It will then open automatically if live settings are ready.':'Uses saved settings and verifies Stripe before scheduling.'),toggle));
 }
 if(state.missing?.length)form.append(h('p',{class:'form-error'},'Still needed: '+state.missing.join(', ')));
 const field=(key,label,{long=false,type='text'}={})=>{const input=h(long?'textarea':'input',long?{rows:4}:{type});input.value=s[key]||'';fields[key]=input;form.append(h('label',{class:'field'},h('span',{},label),input));};
 for(const [key,label] of [['company','Registered company / trade name'],['kvk','KvK number (8 digits)'],['vat','VAT ID (if applicable)'],['address','Registered business address'],['email','Order notification / contact email'],['phone','Business phone (optional)'],['returnAddress','Return address'],['taxNote','Price / tax explanation (Dutch small businesses scheme — KOR)']])field(key,label);
 fields.address.placeholder='Street and number, postal code, city, country';fields.returnAddress.placeholder='Street and number, postal code, city, country';
 const taxMode=h('select',{'aria-label':'Tax treatment'},h('option',{value:'pending'},'Not yet confirmed — checkout stays off'),h('option',{value:'manual_confirmed'},'Confirmed treatment — included in prices, handled in my bookkeeping'));taxMode.value=s.taxMode||'pending';
 form.append(h('label',{class:'field'},h('span',{},'Tax treatment'),taxMode),h('p',{class:'hint'},'Japansterdam applies the Dutch small businesses scheme (KOR) from 1 January 2027. The price / tax explanation appears at checkout and in order confirmations. Check cross-border VAT obligations separately. Stripe Tax automatic calculation is not enabled by this integration. Do not select a treatment just to remove a setup warning.'));
 for(const [key,label] of [['deliveryText','Delivery times, carriers and shipping information'],['termsText','Purchase terms, complaints and statutory conformity information'],['returnsText','Returns: 14-day withdrawal, return instructions, return costs and refunds'],['privacyText','Privacy: customer information, payment/email providers, purposes and retention']])field(key,label,{long:true});
 const shipping=h('div',{}),rates=s.shipping.map(r=>({...r}));
 const drawRates=()=>{
  shipping.replaceChildren(h('h2',{},'Shipping prices per country'));
  rates.forEach((r,i)=>{
   const country=h('input',{placeholder:'NL',maxlength:2,'aria-label':'Country code',value:r.country}),price=h('input',{type:'number',min:0,max:1000,step:'0.01','aria-label':'Shipping price in euros',value:r.cents===''?'':String(r.cents/100)});
   country.oninput=()=>r.country=country.value.toUpperCase();price.oninput=()=>r.cents=price.value===''?'':Math.round(Number(price.value)*100);
   shipping.append(h('div',{class:'toolbar'},country,price,h('button',{type:'button',class:'btn btn--sm',onclick:()=>{rates.splice(i,1);drawRates();}},'Remove')));
  });
  shipping.append(h('button',{type:'button',class:'btn btn--sm',onclick:()=>{rates.push({country:'',cents:''});drawRates();}},'+ Add shipping country'));
 };drawRates();form.append(shipping);
 const methods={};const methodsPanel=h('section',{},h('h2',{},'Mollie payment methods'));form.append(methodsPanel);const stripeMethods=h('p',{class:'hint'},'Stripe uses dynamic payment methods. Enable iDEAL, cards and wallets in your Stripe Dashboard; eligible options are shown automatically.');form.append(stripeMethods);const paintProvider=()=>{methodsPanel.hidden=provider.value==='stripe';stripeMethods.hidden=provider.value!=='stripe';};provider.addEventListener('change',paintProvider);paintProvider();
 for(const name of ['ideal','creditcard','bancontact']){const input=h('input',{type:'checkbox',checked:s.methods.includes(name)});methods[name]=input;methodsPanel.append(h('label',{class:'co-setting-check'},input,' '+({ideal:'iDEAL / Wero',creditcard:'Payment cards',bancontact:'Bancontact'})[name]));}
 const mode=h('select',{},h('option',{value:'test'},'Test mode — no real sales'),h('option',{value:'live'},'Live mode — real payments'));mode.value=s.mode;
 const enabled=h('input',{type:'checkbox',checked:s.enabled}),reviewed=h('input',{type:'checkbox',checked:s.reviewed});
 form.append(h('label',{class:'field'},h('span',{},'Payment mode'),mode),h('label',{class:'co-setting-check'},reviewed,' I have reviewed the company, tax, delivery, privacy and returns information and my providers are approved.'),h('label',{class:'co-setting-check'},enabled,' Enable real checkout for customers (live mode only)'));
 const save=h('button',{type:'submit',class:'btn btn--primary'},'Save checkout settings');form.append(save);
 form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{if(rates.some(r=>r.cents===''))throw Error('Enter a shipping price for every country.');const input={...s,provider:provider.value,taxMode:taxMode.value,...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value])),shipping:rates,methods:Object.keys(methods).filter(k=>methods[k].checked),mode:mode.value,enabled:enabled.checked,reviewed:reviewed.checked};const result=await api('/admin/checkout',{method:'PUT',body:input});Object.assign(s,result.settings);toast(input.opensAt?'Scheduled opening retained':input.enabled?'Live checkout enabled':'Settings saved; checkout is not live');if(result.missing.length)toast('Still needed: '+result.missing.join(', '),true);await commerceView({view,root,h,api,toast,products});}catch(e){toast(e.message,true);}finally{save.disabled=false;}};
 const test=h('button',{type:'button',class:'btn',onclick:async()=>{
  test.disabled=true;try{
   const p=products.find(p=>p.active!==false&&!p.sold);if(!p)throw Error('Add an available product first.');if(!s.shipping.length)throw Error('Save at least one shipping country first.');
   const id=crypto.randomUUID(),accessToken=[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('');
   sessionStorage.setItem('jp_order_'+id,accessToken);
   const result=await api('/admin/checkout/test',{method:'POST',body:{requestId:id,accessToken,slugs:[p.slug],customer:{name:'Japansterdam test',email:'test@japansterdam.invalid',street:'Test street 1',zip:'1000AA',city:'Amsterdam',country:s.shipping[0].country},accepted:true}});
   if(!result.checkoutUrl)throw Error('Test payment could not start.');location.assign(result.checkoutUrl);
  }catch(e){toast(e.message,true);test.disabled=false;}
 }},'Open private test payment');
 const check=h('button',{type:'button',class:'btn',onclick:async()=>{check.disabled=true;try{const r=await api('/admin/checkout/stripe-check');toast('Stripe account '+r.account.id+' · payments '+(r.account.chargesEnabled?'enabled':'not enabled')+' · payouts '+(r.account.payoutsEnabled?'enabled':'not enabled'));}catch(e){toast(e.message,true);}finally{check.disabled=false;}}},'Check Stripe connection');
 root.replaceChildren(form,h('section',{class:'item'},h('h2',{},'Connect payments and email'),
 h('p',{},'In Cloudflare → japansterdam-api → Settings → Variables and Secrets, add encrypted STRIPE_TEST_API_KEY (prefer a restricted key), STRIPE_TEST_WEBHOOK_SECRET and STRIPE_TEST_ACCOUNT_ID for your sandbox. For real payments, configure the separate STRIPE_LIVE_API_KEY, STRIPE_LIVE_WEBHOOK_SECRET and STRIPE_LIVE_ACCOUNT_ID. Keep all keys out of chat, Git and page content.'),
 h('p',{},'Stripe webhook destination: /checkout/stripe-webhook on your API Worker, with API version 2026-09-30.endive. Required events: '+(state.stripeEvents||[]).join(', ')),
 h('p',{},'Configure your KNAB payout account and business verification in Stripe. Add RESEND_API_KEY and ORDER_EMAIL_FROM in Cloudflare for your verified confirmation email sender. Review privacy and purchase terms for the providers you actually use.'),
 h('p',{},'Save settings with checkout disabled and payment mode Test. Private test orders do not reserve or sell real inventory and do not send customer emails. Live checkout remains blocked until all required settings are present.'),check,test,
 h('button',{type:'button',class:'btn',onclick:async()=>{try{await api('/admin/checkout/email-test',{method:'POST',body:{}});toast('Test email accepted. Check your contact inbox.');}catch(e){toast(e.message,true);}}},'Send test email to my saved contact address'),
 h('button',{type:'button',class:'btn',onclick:async e=>{const btn=e.currentTarget;btn.disabled=true;try{await api('/admin/checkout/tracking-test',{method:'POST',body:{email:s.email}});toast('Tracking test accepted for '+s.email+'.');}catch(err){toast(err.message,true);}finally{btn.disabled=false;}}},'Send test tracking email to '+s.email),
 h('p',{},h('a',{href:'../returns.html',target:'_blank',rel:'noopener'},'View withdrawal page ↗'))));
}
