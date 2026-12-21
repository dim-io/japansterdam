// Private estimates. Never change checkout tax treatment or historical orders.
const eu=new Set('AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT PL PT RO SE SI SK'.split(' '));
const yearOf=t=>Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'Europe/Amsterdam'}).format(t));
const key=id=>String(id||'').trim().replace(/^JPN-/i,'').toLowerCase();
const money=c=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR',minimumFractionDigits:c%100?2:0}).format(c/100);
export function totals(book,orders,year){
 const a={gross:0,eu:0,refund:0,euRefund:0,unknown:0,disputed:0,missing:0,other:book.settings.otherTurnover?.[year]||0};
 const ids=new Set(orders.map(o=>key(o.id)).filter(Boolean));
 function add(country,value,refund=0){
  const c=String(country||'').trim().toUpperCase();
  a.gross+=value;a.refund+=refund;
  if(eu.has(c)){a.eu+=value;a.euRefund+=refund;}
  else if(!/^[A-Z]{2}$/.test(c)||['XX','ZZ','XI'].includes(c))a.unknown+=value;
 }
 for(const o of orders){
  if(o.mode!=='live'||o.status!=='paid')continue;
  if(yearOf(o.paidAt||o.createdAt)!==year)continue;
  add(o.country||o.customer?.country,o.total,o.refunded||0);
  if(o.chargeback)a.disputed++;
 }
 const posted=book.entries.filter(e=>e.state==='posted'),sales=new Map(posted.filter(e=>e.kind==='sale').map(e=>[e.id,e.data]));
 for(const e of posted){
  const d=e.data;if(Number(d.date.slice(0,4))!==year)continue;
  const s=e.kind==='sale'?d:e.kind==='refund'?sales.get(d.saleId):null;
  if(!s||ids.has(key(s.orderId)))continue;
  if(e.kind==='sale'){
   if(!key(s.orderId)&&/japansterdam|stripe|webshop/i.test(s.channel||''))a.missing++;
   add(s.country,s.amountCents+s.shippingChargedCents);
  }else add(s.country,0,d.amountCents);
 }
 a.gross+=a.other;return a;
}
export function alertFor(v,limit,prior){
 if(prior>limit)return [3,'Vorig jaar boven de grens. Controleer direct de btw-behandeling.'];
 if(v>limit)return [3,'Bruto boven de grens. Controleer direct de relevante verkopen.'];
 if(v===limit)return [3,'Grens bereikt. Controleer vóór de volgende verkoop.'];
 if(v>=(limit===1000000?900000:1750000))return [2,'Grens dichtbij. Bereid de btw-overgang voor.'];
 if(limit===1000000&&v>=750000)return [1,'Laat EU-KOR en margegoederen beoordelen.'];
 return [0,'Onder de signaleringsgrens'];
}
export function meters(h,api,year=yearOf(Date.now()),account){
 const box=h('section',{'aria-label':'Omzetbewaking','aria-live':'polite',style:'margin:20px 0;color:#222'},'Omzetmeters laden…');
 async function draw(){
  try{
   const book=account||await api('/admin/accounting?year='+year+'&meters=1');
   const orders=book.turnoverOrders||await api('/admin/orders');
   if(!book.turnoverOrders&&orders.length>=100)throw Error('Onvolledige orderhistorie. Controleer de jaaromzet in de administratie.');
   const now=totals(book,orders,year),prev=totals(book,orders,year-1);
   const p=t=>h('p',{style:'font-size:13px;line-height:1.55;margin:6px 0;color:#505050'},t);
   function card(title,gross,refund,limit,prior,hint){
    const [level,msg]=alertFor(gross,limit,prior),color=['#256353','#895000','#ac4200','#b31525'][level];
    const pct=Math.min(100,100*gross/limit);
    return h('article',{style:'background:#fff;border:1px solid #ddd;padding:18px;border-radius:8px;min-width:0'},
     h('h3',{style:'font-size:16px;margin:0 0 10px'},title),
     h('strong',{style:'font-size:22px'},money(gross)), ' van '+money(limit),
     h('div',{role:'meter','aria-label':title,'aria-valuemin':0,'aria-valuemax':limit/100,'aria-valuenow':Math.min(gross,limit)/100,'aria-valuetext':money(gross),style:'height:9px;border-radius:6px;background:#eee;margin:13px 0;overflow:hidden'},h('div',{style:'height:100%;background:'+color+';width:'+pct+'%'})),
     h('strong',{role:level?'alert':'status',style:'font-size:14px;color:'+color},msg),
     p(money(Math.abs(limit-gross))+(gross>limit?' boven':' tot')+' de grens · '+(year-1)+' bruto '+money(prior)),
     refund?p('Na terugbetalingen '+money(gross-refund)+' · controleer de correctiedatum.'):null,p(hint));
   }
   const flags=[];
   if(now.unknown||prev.unknown||now.other||prev.other)flags.push('Controleer de EU-verdeling van verkopen zonder land en overige omzet ('+money(now.unknown+now.other)+' dit jaar, '+money(prev.unknown+prev.other)+' vorig jaar).');
   if(now.missing||prev.missing)flags.push('Webshopboekingen zonder order-ID kunnen dubbel tellen. Koppel ze in de administratie.');
   if(now.disputed||prev.disputed)flags.push('Controleer betwiste betalingen apart.');
   box.replaceChildren(h('h2',{style:'font-size:19px;margin:0 0 12px'},'Omzetbewaking · '+year),
    h('div',{style:'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:14px'},
    card('Nederlandse KOR · indicatie',now.gross,now.refund,2000000,prev.gross,'Alle geregistreerde verkopen en overige omzet. Melding vanaf € 17.500.'),
    card('EU buiten Nederland · indicatie',now.eu,now.euRefund,1000000,prev.eu,'Op basis van afleverland. Meldingen vanaf € 7.500 en € 9.000.')),
    ...flags.map(t=>h('p',{role:'alert',style:'color:#963300'},t)),
    p('Bruto inclusief verzending, vóór retouren en kosten. EU-verkopen kunnen in beide meters staan. Controleer margegoederen, buitenlandse btw en zakelijke verkopen apart. Dit zijn waarschuwingen, geen btw-berekening.'),
    h('details',{},h('summary',{},'Welke verkopen tellen mee?'),p('Betaalde liveorders en definitieve verkopen zonder gekoppelde webshoporder. Vul voor handmatig geboekte webshopverkopen altijd het order-ID in. Voeg andere kanalen toe in de administratie. Terugbetalingen wissen een eerdere waarschuwing niet. Kalenderjaar in Amsterdam, onafhankelijk van het statistiekfilter. '+(book.turnoverOrders?'Webshop op betaaldatum.':'Tijdelijk op besteldatum, maximaal 99 orders beschikbaar.'))));
  }catch(err){box.replaceChildren(h('p',{role:'alert'},'Omzetmeters niet beschikbaar. '+err.message));}
 }
 draw();return box;
}
