export const csvCell=value=>'"'+String(/^[\s]*[=+@\-]/.test(String(value??''))?"'"+value:value??'').replaceAll('"','""')+'"';
export function customersCSV(rows){return '\uFEFF'+[['Naam','E-mailadres','Land','Bestellingen','Betaalde bestellingen','Betaald incl. verzending EUR','Terugbetaald / chargeback EUR','Laatste bestelling'],...rows.map(c=>[c.name,c.email,c.country,c.orders,c.paidOrders,(c.totalPaid/100).toFixed(2),(c.refunds/100).toFixed(2),new Date(c.lastOrderAt).toISOString()])].map(row=>row.map(csvCell).join(';')).join('\r\n');}
export async function customersView({root,h,api,toast}){
 const euro=c=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(c/100);
 const date=v=>new Date(v).toLocaleDateString('nl-NL');
 let data=await api('/admin/customers'),page=0,request=0;
 const query=h('input',{type:'search','aria-label':'Zoek klanten',placeholder:'Naam, e-mailadres of land'});
 const filter=h('select',{'aria-label':'Klantselectie'},...[['all','Alle contacten'],['buyers','Betalende klanten'],['repeat','Terugkerende klanten'],['review','Afgebroken orders ter controle']].map(([value,label])=>h('option',{value},label)));
 const stats=h('div',{class:'st-cards'}),list=h('div',{}),detail=h('section',{class:'panel',hidden:true,'aria-label':'Klantdetails'}),status=h('p',{role:'status'});
 const download=(name,value,type)=>{const url=URL.createObjectURL(new Blob([value],{type}));const a=h('a',{href:url,download:name});a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const visible=()=>data.customers.filter(c=>(!query.value||[c.name,c.email,c.country].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()))&&(filter.value==='all'||filter.value==='buyers'&&c.paidOrders>0||filter.value==='repeat'&&c.paidOrders>1||filter.value==='review'&&c.reviewOrders>0));
 const exportCSV=h('button',{class:'btn',type:'button',onclick:()=>download('japansterdam-klanten.csv',customersCSV(visible()),'text/csv;charset=utf-8')},'Exporteer selectie CSV');
 const refresh=h('button',{class:'btn',type:'button',onclick:async()=>{try{data=await api('/admin/customers');page=0;render();}catch(e){toast(e.message,true);}}},'Vernieuwen');
 const previous=h('button',{class:'btn',type:'button',onclick:()=>{page--;render();}},'Vorige');
 const next=h('button',{class:'btn',type:'button',onclick:()=>{page++;render();}},'Volgende');
 function render(){
  const rows=visible();page=Math.min(page,Math.max(0,Math.ceil(rows.length/25)-1));
  stats.replaceChildren(...[['Contacten',data.summary.contacts],['Betalende klanten',data.summary.buyers],['Terugkerende klanten',data.summary.repeatBuyers],['Oude afgebroken orders',data.summary.reviewOrders]].map(([label,value])=>h('article',{class:'st-card'},h('p',{},label),h('strong',{},value))));
  status.textContent=`${rows.length} van ${data.customers.length} contacten · gegroepeerd op e-mailadres · alleen live orders${data.truncated?' · Let op: maximaal de nieuwste 10.000 orders zijn geladen.':''}`;
  exportCSV.disabled=!rows.length;previous.disabled=page===0;next.disabled=(page+1)*25>=rows.length;
  const tableRows=rows.slice(page*25,page*25+25).map(c=>h('tr',{},
   h('td',{},c.name||'—'),h('td',{},c.email),h('td',{},c.country),
   h('td',{},c.paidOrders+' / '+c.orders),h('td',{},euro(c.totalPaid)),
   h('td',{},date(c.lastOrderAt)),
   h('td',{},h('button',{class:'btn btn--sm',type:'button',onclick:()=>show(c)},'Bekijk klant'))
  ));
  const headings=['Klant','E-mailadres','Land','Betaald / alle orders','Betaald incl. verzending','Laatste order',''];
  list.replaceChildren(rows.length
   ?h('div',{class:'st-table-wrap'},h('table',{},
     h('thead',{},h('tr',{},...headings.map(v=>h('th',{scope:'col'},v)))),
     h('tbody',{},...tableRows)))
   :h('p',{class:'loading'},data.customers.length?'Geen klanten voor deze selectie.':'Hier verschijnen klanten zodra er live bestellingen zijn gestart. Testorders tellen niet mee.'));

 }
 async function show(c){
  const id=++request;detail.hidden=false;detail.replaceChildren(h('p',{},'Bestelgeschiedenis laden…'));
  try{const record=await api('/admin/customers/export',{method:'POST',body:{email:c.email}});if(id!==request)return;
   detail.replaceChildren(h('h2',{},c.name||c.email),h('p',{},c.email),h('p',{},`${c.paidOrders} betaalde bestellingen · ${euro(c.totalPaid)} betaald · ${euro(c.refunds)} terugbetaald / chargebacks`),h('p',{class:'hint'},'Nieuwsbrief: apart beheerd in Substack. Een bestelling is geen nieuwsbriefinschrijving.'),h('button',{class:'btn',type:'button',onclick:()=>download('japansterdam-klantgegevens.json',JSON.stringify(record,null,2),'application/json')},'Exporteer bestelgegevens JSON'),...record.withdrawals.map(w=>h('p',{},`Retourmelding JPN-${w.order_id} · ${date(w.requested_at)}${w.note?' · '+w.note:''}`)),...record.orders.map(o=>h('details',{class:'panel'},h('summary',{},`${o.number} · ${date(o.createdAt)} · ${o.status} · ${euro(o.total)}`),h('p',{},[o.customer.name,o.customer.street,[o.customer.zip,o.customer.city].filter(Boolean).join(' '),o.customer.country].filter(Boolean).join(', ')),o.customer.note?h('p',{},'Bestelnotitie: '+o.customer.note):null,h('ul',{},...o.items.map(item=>h('li',{},`${item.brand} ${item.name} · ${item.size}`))),h('p',{},`Verzending: ${euro(o.shipping)} · Afhandeling: ${o.fulfillment}`),h('a',{href:'#/orders',class:'u'},'Beheer bestelling'))));
  }catch(e){if(id===request)detail.replaceChildren(h('p',{class:'form-error'},e.message));}
 }
 query.addEventListener('input',()=>{page=0;render();});filter.addEventListener('change',()=>{page=0;render();});
 root.replaceChildren(h('section',{class:'stats'},h('h1',{},'Klanten & contactgegevens'),h('p',{},'Je klanten op één plek, opgebouwd uit bestaande bestellingen. Zoek een contact, bekijk de aankoopgeschiedenis of exporteer een selectie.'),stats,h('div',{class:'st-controls'},query,filter,refresh,exportCSV),status,list,h('div',{class:'st-controls'},previous,next),detail,h('section',{class:'panel'},h('h2',{},'Bewaren & privacy'),h('p',{},'De selectie “Afgebroken orders ter controle” toont contacten met onbetaalde orders die canceled, expired of failed zijn en minstens 90 dagen niet zijn bijgewerkt. Dit is een controletermijn, geen automatische verwijdering of wettelijke bewaartermijn.'),h('p',{},'Betaalde bestellingen en lopende betalingen blijven behouden. Controleer bij opschoning ook de e-mailkopieën in je mailbox en bij Resend. Stripe en Substack beheren hun eigen gegevens.'),h('p',{},'Er worden vanuit dit overzicht geen marketingmails verstuurd.'))));render();
}
