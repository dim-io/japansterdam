import {meters} from './turnover.js';
// Private management accounts. No accounting data is copied into public products.
export async function accountingView({root,h,api,toast,products,setDirty}) {
 const year=Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'Europe/Amsterdam'}).format(Date.now()));let data,section='overview',edit=null,reportYear=year;
 const euro=c=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format((c||0)/100);
 const labels={purchase:'Inkoop',sale:'Verkoop',refund:'Terugbetaling',expense:'Zakelijke kosten'};
 const stateName={draft:'Concept',posted:'Geboekt',void:'Vervallen'};
 const money=(v)=>{const s=String(v||'0').trim().replace(',','.');if(!/^\d+(\.\d{1,2})?$/.test(s))throw Error('Gebruik bedragen zoals 45,00, zonder duizendtallen.');const [a,b='']=s.split('.');return Number(a)*100+Number(b.padEnd(2,'0'));};
 const amount=c=>(c/100).toFixed(2).replace('.',',');
 const download=(name,body,type)=>{const u=URL.createObjectURL(new Blob([body],{type}));const a=h('a',{href:u,download:name,class:'btn btn--primary'},'Download '+name);const box=h('section',{class:'item',role:'status'},h('p',{},'Bestand gereed. Klik hieronder om het te bewaren.'),a);root.append(box);box.scrollIntoView({block:'nearest'});setTimeout(()=>{URL.revokeObjectURL(u);box.remove();},300000);};
 async function refresh(){data=await api('/admin/accounting?year='+reportYear+'&meters=1');paint();}
 function field(label,name,value='',type='text',required=false){return h('label',{class:'field'},h('span',{},label),h('input',{name,type,value,required,...(type==='text'&&/Cents$/.test(name)?{inputmode:'decimal'}:{})}));}
 function select(label,name,value,options){return h('label',{class:'field'},h('span',{},label),h('select',{name},options.map(([v,n])=>h('option',{value:v,selected:v===value},n))));}
 const euros=(label,name,value=0)=>field(label,name,amount(value));
 function warning(text){return h('p',{class:'acc-notice'},text);}
 function button(label,fn,primary=false){return h('button',{type:'button',class:'btn'+(primary?' btn--primary':''),onclick:async e=>{const target=e.currentTarget;target.disabled=true;try{await fn();}catch(err){toast(err.message,true);}finally{target.disabled=false;}}},label);}
 const name=e=>`${labels[e.kind]} ${String(e.id).padStart(6,'0')}`;
 function paint(){
  const nav=h('div',{class:'acc-tabs'},[['overview','Overzicht'],['purchase','Inkopen'],['sale','Verkopen'],['refund','Retouren'],['expense','Kosten'],['settings','Instellingen'],['export','Export & back-up']].map(([v,n])=>button(n,async()=>{if(edit&&!confirm('Niet-opgeslagen invoer verlaten?'))return;edit=null;setDirty(false);section=v;paint();})));
  const body=h('section',{class:'acc-body'});root.replaceChildren(nav,body);
  if(edit){editor(body,edit);return;}
  if(section==='overview')overview(body);
  else if(section==='settings')settings(body);
  else if(section==='export')exports(body);
  else entries(body);
 }
 function overview(el){
  const s=data.summary;const y=field('Rapportjaar','year',reportYear,'number');y.querySelector('input').addEventListener('change',async e=>{reportYear=Number(e.target.value);try{await refresh();}catch(err){toast(err.message,true);}});
  el.append(h('h2',{},'Administratie Japansterdam'),y,warning('Dit is je inkoop-, voorraad- en verkoopadministratie. Bedragen en resultaat zijn vóór eventuele btw-correcties, inkomstenbelasting en eigen tijd; geen automatische btw-aangifte of definitieve jaarrekening.'));
  const values=[['Verkoopomzet na terugbetalingen',s.revenue],['Kostprijs verkochte stukken',s.costOfSales],['Verkoopkosten',s.sellingCosts],['Overige zakelijke kosten',s.expenses],['Resultaat vóór belastingen',s.resultBeforeTaxes],['Voorraadwaarde per 31 december',s.inventoryValue],['Inkopen dit jaar',s.purchases],['Betaalde bedragen toegerekend aan boekjaar',s.cashMovement]];
  el.append(h('div',{class:'acc-metrics'},values.map(([n,c])=>h('div',{class:'acc-metric'},h('span',{},n),h('strong',{},euro(c))))));
  el.append(meters(h,api,reportYear,data));
  if(data.settings.korStatus==='confirmed')el.append(h('p',{},'KOR vanaf '+data.settings.korStart+(data.settings.korEnd?' tot '+data.settings.korEnd:'')));
  const missing=data.entries.filter(e=>e.state==='posted'&&!data.documents.some(d=>d.entry_id===e.id));
  el.append(h('p',{},`${s.drafts} concepten · ${missing.length} geboekte regels zonder bewijsstuk · ${data.entries.filter(e=>e.state==='posted'&&!e.data.reconciled).length} regels nog niet met betaling gecontroleerd.`));
  for(const w of s.warnings)el.append(warning(w));
  el.append(h('h3',{},'Beschikbare voorraad in de administratie'),h('p',{},'Koppelingen zijn privé. Een administratieve verkoop wijzigt niet automatisch de zichtbaarheid of sold-status van je webshop.'),h('div',{class:'acc-table-wrap'},h('table',{class:'acc-table'},h('thead',{},h('tr',{},['Inkoopstuk','Omschrijving','Webshopkoppeling','Kostprijs'].map(x=>h('th',{},x)))),h('tbody',{},s.inventory.map(i=>h('tr',{},h('td',{},i.key),h('td',{},i.description),h('td',{},products.find(p=>p.slug===i.productSlug)?.name||i.productSlug||'Niet gekoppeld'),h('td',{},euro(i.cost))))))));
 }
 function entries(el){
  el.append(h('div',{class:'acc-heading'},h('h2',{},labels[section]),button('Nieuwe '+labels[section].toLowerCase(),()=>{edit={kind:section,state:'draft',data:{lines:[{description:'',amountCents:0,productSlug:''}]}};paint();},true)));
  if(section==='purchase')el.append(warning('Bij een bundel: één inkoopboeking met één regel per kledingstuk. De extra kosten worden naar verhouding van de kale stukprijzen verdeeld, tot op de cent. Houd de kale aankoopprijs apart voor beoordeling van de margeregeling.'));
  if(section==='sale')el.append(button('Webshoporders bekijken',async()=>{
   const orders=await api('/admin/orders'),live=orders.filter(o=>o.mode==='live'&&o.status==='paid');
   const box=h('section',{class:'item'},h('h3',{},'Betaalde live webshoporders'),h('p',{},'Testorders zijn uitgesloten. Boek per kledingstuk; verdeel verzending en kosten bij bundels zelf. Een order in deze lijst betekent niet automatisch dat deze al in je administratie staat.'));
   for(const o of live)box.append(h('p',{},`JPN-${o.id} · ${new Date(o.paidAt||o.createdAt).toLocaleDateString('nl-NL')} · ${euro(o.total)} · ${o.items.map(i=>i.name).join(' / ')}`));
   if(!live.length)box.append(h('p',{},'Geen betaalde live orders gevonden.'));el.append(box);
  }));
  for(const e of data.entries.filter(e=>e.kind===section).reverse()){
   const cost=e.kind==='purchase'?e.data.amountCents+e.data.buyerFeeCents+e.data.inboundShippingCents+e.data.otherCostCents:e.data.amountCents+(e.data.shippingChargedCents||0);
   el.append(h('article',{class:'item acc-entry'},h('div',{},h('h3',{},name(e)+' · '+e.data.description),h('p',{},`${stateName[e.state]} · ${e.data.date||'Datum ontbreekt'} · ${euro(cost)} · ${e.data.channel||''}`)),button(e.state==='draft'?'Bewerken / boeken':'Details / bewijs',()=>{edit=e;paint();})));
  }
 }
 function editor(el,e){
  el.append(warning('Alle bedragen in EUR. Bij een buitenlandse valuta: bewaar ook het oorspronkelijke bedrag, de gebruikte koers en het betaalbewijs in de notities / bewijsstukken.'));
  const d=e.data,locked=e.state!=='draft';const form=h('form',{class:'acc-form'});el.append(button('← Terug',()=>{if(!locked&&!confirm('Niet-opgeslagen invoer verlaten?'))return;edit=null;setDirty(false);paint();}),h('h2',{},e.id?name(e):'Nieuwe '+labels[e.kind].toLowerCase()));
  if(locked)el.append(warning('Definitief geboekt: gegevens zijn vergrendeld. Een correctie bewaart de oorspronkelijke regel en een verplichte reden.'));
  const fields=h('fieldset',{disabled:locked,class:'acc-fields'},field('Datum aankoop / verkoop / factuur','date',d.date||'','date'),field('Omschrijving','description',d.description||''),field('Kanaal / platform','channel',d.channel|| (e.kind==='purchase'?'Vinted':'')),field('Transactie- of factuurnummer','reference',d.reference||''),field('Bank- of betaalreferentie','paymentReference',d.paymentReference||''),select('Betaald / ontvangen via','paidFrom',d.paidFrom||'unknown',[['unknown','Betaalrekening nog vaststellen'],['business','Zakelijk'],['private','Privé voorgeschoten / ontvangen'],['unpaid','Nog niet betaald / ontvangen']]),select('Betaling gecontroleerd','reconciled',String(d.reconciled===true),[['false','Nog niet'],['true','Zelf gecontroleerd met betaalbewijs / bank']]),euros(e.kind==='purchase'?'Kale aankoopprijs totaal':e.kind==='sale'?'Verkoopprijs kleding (vóór kosten)':e.kind==='refund'?'Terugbetaald aan klant':'Factuurtotaal inclusief eventuele btw','amountCents',d.amountCents||0));
  let linesBox;
  if(e.kind==='purchase'){
   fields.append(field('Verkoper','seller',d.seller||''),field('Adres verkoper (indien bekend)','sellerAddress',d.sellerAddress||''),select('Verkoperstype / btw-onderbouwing','sellerType',d.sellerType||'unknown',[['unknown','Nog vaststellen'],['private','Particulier — geen btw op kleding'],['margin','Handelaar — margefactuur'],['business','Zakelijke verkoper — factuur controleren']]),field('Land verkoper, 2 letters','country',d.country||''),euros('Vinted / kopersbescherming','buyerFeeCents',d.buyerFeeCents||0),euros('Inkomende verzending','inboundShippingCents',d.inboundShippingCents||0),euros('Overige directe inkoopkosten','otherCostCents',d.otherCostCents||0));
   linesBox=h('div',{class:'acc-lines'});let lineNo=0;
   const addLine=(l={})=>{const row=h('div',{class:'acc-line','data-line':String(lineNo++)},field('Kledingstuk','lineDescription',l.description||''),select('Koppel aan webshopproduct','lineProduct',l.productSlug||'',[['','Nog niet gekoppeld'],...products.map(p=>[p.slug,p.name])]),euros('Kale stukprijs','lineAmount',l.amountCents||0));if(!locked)row.append(button('Regel verwijderen',()=>{row.remove();setDirty(true);}));linesBox.append(row);};
   (d.lines||[{}]).forEach(addLine);fields.append(h('div',{class:'acc-wide'},h('h3',{},'Stukken in deze aankoop'),linesBox,...(!locked?[button('Kledingstuk toevoegen',()=>{addLine();setDirty(true);})]:[])));
  }
  if(e.kind==='sale')fields.append(select('Geboekt inkoopstuk','itemKey',d.itemKey||'',[['','Kies een beschikbaar stuk'],...data.summary.inventory.map(i=>[i.key,`${i.key} · ${i.description} · kostprijs ${euro(i.cost)}`]),...(d.itemKey&&!data.summary.inventory.some(i=>i.key===d.itemKey)?[[d.itemKey,d.itemKey+' (verkocht)']]:[])]),euros('Verzending doorberekend aan klant','shippingChargedCents',d.shippingChargedCents||0),euros('Platform- / betaalkosten','feeCents',d.feeCents||0),euros('Uitgaande verzending','outboundShippingCents',d.outboundShippingCents||0),euros('Verpakking','packagingCents',d.packagingCents||0),euros('Overige verkoopkosten','otherCostCents',d.otherCostCents||0),field('Land klant, 2 letters','country',d.country||''),field('Webshoporder-ID (optioneel)','orderId',d.orderId||''),select('Alle verkoopkosten gecontroleerd?','costsConfirmed',String(d.costsConfirmed===true),[['false','Nog niet'],['true','Ja, bedragen of nul gecontroleerd']]));
  if(e.kind==='refund')fields.append(select('Oorspronkelijke verkoop','saleId',String(d.saleId||''),[['','Kies verkoop'],...data.entries.filter(x=>x.kind==='sale'&&x.state==='posted').map(x=>[String(x.id),name(x)+' · '+x.data.description])]),select('Kledingstuk terug ontvangen?','restock',String(d.restock===true),[['false','Nee / alleen gedeeltelijke terugbetaling'],['true','Ja — volledig terugbetaald en weer verkoopbaar']]),euros('Extra retourkosten','otherCostCents',d.otherCostCents||0));
  if(e.kind==='expense')fields.append(field('Leverancier','supplier',d.supplier||''),select('Kostensoort','category',d.category||'Overig',['Verzending','Verpakking','Software','Bank','Marketing','Boekhouding','Fotografie','Overig'].map(x=>[x,x])),euros('Btw expliciet op factuur vermeld (alleen registratie)','invoiceVatCents',d.invoiceVatCents||0),select('Btw / buitenlandse dienst te beoordelen?','taxReview',String(d.taxReview===true),[['false','Nee'],['true','Ja — door boekhouder laten controleren']]));
  fields.append(h('label',{class:'field acc-wide'},h('span',{},'Notities / onderbouwing'),h('textarea',{name:'notes',rows:4},d.notes||'')));form.append(fields);el.append(form);
  const preview=h('p',{class:'acc-total',role:'status'});form.append(preview);
  function read(){const raw=Object.fromEntries(new FormData(form));const out={...d};for(const [k,v] of Object.entries(raw)){if(k.startsWith('line'))continue;out[k]=k.endsWith('Cents')?money(v):['reconciled','restock','costsConfirmed','taxReview'].includes(k)?v==='true':k==='saleId'?Number(v):v;}
   if(linesBox)out.lines=[...linesBox.children].map(row=>({description:row.querySelector('[name="lineDescription"]').value,productSlug:row.querySelector('[name="lineProduct"]').value,amountCents:money(row.querySelector('[name="lineAmount"]').value)}));return out;}
  const update=()=>{if(locked)return;try{const v=read();preview.textContent=e.kind==='purchase'?'Totale inkoop inclusief kosten: '+euro(v.amountCents+v.buyerFeeCents+v.inboundShippingCents+v.otherCostCents):e.kind==='sale'?'Omzet vóór kosten: '+euro(v.amountCents+v.shippingChargedCents):'';}catch{preview.textContent='Controleer de bedragen.';}};form.addEventListener('input',()=>{setDirty(true);update();});update();
  form.addEventListener('submit',ev=>ev.preventDefault());
  if(!locked){const save=async post=>{
   const b=read();const saved=e.id?await api('/admin/accounting/entries/'+e.id,{method:'PUT',body:{data:b,revision:e.revision}}):await api('/admin/accounting/entries',{method:'POST',body:{kind:e.kind,data:b}});
   edit=saved;setDirty(false);
   if(post){if(!confirm('Deze boeking definitief vastleggen? Daarna zijn wijzigingen alleen via een correctie mogelijk.')){await refresh();return;}try{edit=await api('/admin/accounting/entries/'+saved.id+'/post',{method:'POST',body:{revision:saved.revision}});}catch(err){await refresh();throw err;}}
   toast(post?'Boeking vastgelegd':'Concept opgeslagen');await refresh();};
   form.append(h('div',{class:'acc-actions'},button('Concept opslaan',()=>save(false)),button('Opslaan en definitief boeken',()=>save(true),true)));
  }
  if(e.id&&e.state==='posted'){
   const payment=h('form',{class:'item'},h('h3',{},'Betaling en aansluiting'),warning('De betaalstatus kan later worden bijgewerkt; de financiële boeking blijft vergrendeld. Bedragen worden aan het boekjaar van de boeking toegerekend. Dit is geen bankdagboek of actueel banksaldo.'),select('Betaald / ontvangen via','paidFrom',d.paidFrom,[['unknown','Betaalrekening nog vaststellen'],['business','Zakelijk'],['private','Privé'],['unpaid','Nog niet betaald / ontvangen']]),field('Betaalreferentie','paymentReference',d.paymentReference),select('Zelf gecontroleerd met betaalbewijs / bank','reconciled',String(d.reconciled===true),[['false','Nog niet'],['true','Ja']]));
   payment.addEventListener('submit',ev=>ev.preventDefault());payment.append(button('Betaalstatus bijwerken',async()=>{const b=Object.fromEntries(new FormData(payment));b.reconciled=b.reconciled==='true';b.revision=e.revision;edit=await api('/admin/accounting/entries/'+e.id+'/payment',{method:'POST',body:b});await refresh();toast('Betaalstatus vastgelegd');}));el.append(payment);
  }
  if(e.id){documents(el,e);if(e.state!=='void')el.append(button('Boeking laten vervallen',async()=>{const reason=prompt('Waarom moet deze boeking vervallen? De historie blijft bewaard.');if(!reason)return;await api('/admin/accounting/entries/'+e.id+'/void',{method:'POST',body:{reason,revision:e.revision}});edit=null;setDirty(false);await refresh();}));}
 }
 function documents(el,e){
  const box=h('section',{class:'item'},h('h3',{},'Bewijsstukken — privé'),h('p',{},'Bewaar orderdetails, betaalbewijs, verkopersgegevens en eventuele facturen. Een screenshot alleen vervangt geen ontbrekende datum of verklaring. Bewaar de basisadministratie in beginsel minimaal 7 jaar; er is geen automatische verwijdering.'));
  for(const doc of data.documents.filter(d=>d.entry_id===e.id))box.append(button(doc.name+' · downloaden',async()=>{const f=await api('/admin/accounting/documents/'+doc.id);const b=Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0));download(f.name,b,f.mime);}));
  const input=h('input',{type:'file',accept:'image/png,image/jpeg,image/webp,application/pdf'});box.append(input,button('Bewijsstuk toevoegen (max. 3 MB)',async()=>{if(!input.files[0])throw Error('Kies eerst een bestand.');const f=new FormData();f.append('file',input.files[0]);await api('/admin/accounting/entries/'+e.id+'/documents',{method:'POST',form:f});await refresh();toast('Bewijsstuk opgeslagen');}));el.append(box);
 }
 function settings(el){
  const s=data.settings,form=h('form',{class:'acc-form'},h('h2',{},'Bedrijf en fiscale status'),field('Bedrijfsnaam','company',s.company),field('Btw-identificatienummer','vatId',s.vatId),select('KOR-status','korStatus',s.korStatus,[['requested','Aangevraagd — nog niet bevestigd'],['confirmed','Bevestigd door Belastingdienst']]),field('Bevestigde ingangsdatum','korStart',s.korStart,'date'),field('Einddatum indien van toepassing','korEnd',s.korEnd,'date'),euros('Andere relevante omzet in '+reportYear,'otherTurnoverCents',s.otherTurnover?.[reportYear]||0),field('Notities / besluitreferentie','notes',s.notes));
  form.addEventListener('input',()=>setDirty(true));form.addEventListener('submit',e=>e.preventDefault());form.append(warning('Een aanvraag is nog geen deelname. Neem de datum uit de bevestigingsbrief over. Bij actieve KOR bereken je geen btw aan klanten en trek je geen voorbelasting af. Kleding kent buiten de KOR in beginsel globalisatie voor de margeregeling; dit systeem doet geen automatische btw-berekening of aangifte. Instellingen hier wijzigen de checkout niet.'),button('Instellingen opslaan',async()=>{const b=Object.fromEntries(new FormData(form));b.otherTurnover={...s.otherTurnover,[reportYear]:money(b.otherTurnoverCents)};await api('/admin/accounting/settings',{method:'PUT',body:b});setDirty(false);toast('Instellingen opgeslagen');await refresh();},true));el.append(form);
 }
 function exports(el){el.append(h('h2',{},'Export & back-up'),warning('CSV voor controle en boekhouder. JSON bevat alle boekingen, instellingen, documentverwijzingen en correctiehistorie. De daadwerkelijke bewijsbestanden moet je afzonderlijk downloaden bij de boekingen. Bewaar regelmatig een eigen back-up buiten deze website.'),button('Alle boekingen als CSV',async()=>{const x=await api('/admin/accounting/export');download('Japansterdam-administratie.csv',x.csv,'text/csv;charset=utf-8');}),button('Inkoopstukken en kostprijs als CSV',async()=>{const x=await api('/admin/accounting/export');download('Japansterdam-inkoopstukken.csv',x.lineCsv,'text/csv;charset=utf-8');}),button('Volledige boekingshistorie als JSON',async()=>{const x=await api('/admin/accounting/export');delete x.csv;delete x.lineCsv;download('Japansterdam-administratie.json',JSON.stringify(x,null,2),'application/json');}));}
 await refresh();
}
