// Private, read-only customer view derived from live orders. No marketing enrolment.
const DAY=86400000;
const normalize=value=>String(value||'').trim().toLowerCase();
const parse=(value,fallback)=>{try{const parsed=JSON.parse(value);return parsed && typeof parsed==='object' && Array.isArray(parsed)===Array.isArray(fallback)?parsed:fallback;}catch{return fallback;}};
const response=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export function customerSummary(rows,now=Date.now()){
 const contacts=new Map();let reviewOrders=0;
 for(const row of rows){
  if(row.mode!=='live')continue;
  const person=parse(row.customer,{}),email=normalize(person.email);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))continue;
  const paid=row.status==='paid'||row.paid_at!=null;
  const review=!paid&&['canceled','expired','failed'].includes(row.status)&&Number(row.updated_at||row.created_at)<now-90*DAY;
  if(review)reviewOrders++;
  let contact=contacts.get(email);
  if(!contact){contact={email,name:'',country:'',firstOrderAt:row.created_at,lastOrderAt:0,orders:0,paidOrders:0,totalPaid:0,refunds:0,netPaid:0,reviewOrders:0};contacts.set(email,contact);}
  contact.orders++;contact.paidOrders+=Number(paid);contact.reviewOrders+=Number(review);
  contact.firstOrderAt=Math.min(contact.firstOrderAt,row.created_at);
  if(row.created_at>=contact.lastOrderAt){contact.lastOrderAt=row.created_at;contact.name=String(person.name||'');contact.country=String(person.country||'');}
  if(paid){contact.totalPaid+=Number(row.total)||0;contact.refunds+=(Number(row.refunded)||0)+(Number(row.chargeback)||0);}
  contact.netPaid=Math.max(0,contact.totalPaid-contact.refunds);
 }
 const customers=[...contacts.values()].sort((a,b)=>b.lastOrderAt-a.lastOrderAt||a.email.localeCompare(b.email));
 return {customers,summary:{contacts:customers.length,buyers:customers.filter(c=>c.paidOrders>0).length,repeatBuyers:customers.filter(c=>c.paidOrders>1).length,reviewOrders},reviewAfterDays:90};
}
export function customerOrder(row){return {number:'JPN-'+row.id,status:row.status,createdAt:row.created_at,paidAt:row.paid_at,customer:parse(row.customer,{}),items:parse(row.items,[]),total:row.total,shipping:row.shipping,refunded:row.refunded,chargeback:row.chargeback,fulfillment:row.fulfillment,tracking:row.tracking};}
const fields='id,mode,status,customer,items,total,shipping,refunded,chargeback,fulfillment,tracking,created_at,updated_at,paid_at';
export async function customersRoute(request,env){
 const path=new URL(request.url).pathname;
 if(path==='/admin/customers'&&request.method==='GET'){
  const rows=(await env.DB.prepare(`SELECT ${fields} FROM orders WHERE mode='live' ORDER BY created_at DESC,id DESC LIMIT 10001`).all()).results;
  return response({...customerSummary(rows.slice(0,10000)),truncated:rows.length>10000});
 }
 if(path==='/admin/customers/export'&&request.method==='POST'){
  let body;try{body=await request.json();}catch{return response({error:'Ongeldige aanvraag.'},400);}
  const email=normalize(body?.email);
  if(email.length>250||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return response({error:'Kies een geldig e-mailadres.'},400);
  const rows=(await env.DB.prepare(`SELECT ${fields} FROM orders WHERE mode='live' AND lower(trim(json_extract(customer,'$.email')))=? ORDER BY created_at DESC,id DESC LIMIT 2001`).bind(email).all()).results;
  if(rows.length>2000)return response({error:'Deze klant heeft meer dan 2.000 orders. Vraag een volledige beheerexport aan.'},409);
  if(!rows.length)return response({error:'Geen klant gevonden.'},404);
  const orders=rows.map(customerOrder);
  const withdrawals=(await env.DB.prepare(`SELECT w.order_id,w.requested_at,w.note FROM withdrawals w JOIN orders o ON o.id=w.order_id WHERE o.mode='live' AND lower(trim(json_extract(o.customer,'$.email')))=? ORDER BY w.requested_at DESC`).bind(email).all()).results;
  return response({exportedAt:new Date().toISOString(),scope:'Japansterdam live webshop orders; Stripe, mailbox and Substack are separate systems.',email,orders,withdrawals});
 }
 return response({error:'Niet gevonden.'},404);
}
