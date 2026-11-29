import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/index.js';
import {customerSummary,customersRoute,customerOrder} from '../src/customers.mjs';
import {customersCSV} from '../../admin/customers.js';
const DAY=86400000,now=Date.now();
const order=(overrides={})=>({id:'one',mode:'live',status:'paid',customer:JSON.stringify({name:'Fixture Buyer',email:'buyer@example.test',country:'NL'}),items:'[]',total:12000,shipping:695,refunded:0,chargeback:0,fulfillment:'unfulfilled',tracking:'',created_at:now-100*DAY,updated_at:now-100*DAY,paid_at:now-100*DAY,...overrides});
function setup(){
 const db=new DatabaseSync(':memory:');
 for(const name of ['0001_init.sql','0008_checkout.sql'])db.exec(readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'));
 const env={DB:{prepare(sql){assert.match(sql,/^SELECT /);let args=[];return {bind(...v){assert(v.length<=100);args=v;return this;},async all(){return {results:db.prepare(sql).all(...args)};}};}}};
 function add(o){const row={access_hash:'private-access',request_hash:'private-request',policy:'{}',subtotal:11305,payment_request:'private-provider-payload',...o};const keys=Object.keys(row);db.prepare(`INSERT INTO orders (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`).run(...keys.map(k=>row[k]));}
 return {db,env,add};
}
const req=(path,body)=>new Request('https://api.example.test/admin/customers'+path,{method:body===undefined?'GET':'POST',...(body===undefined?{}:{body:JSON.stringify(body),headers:{'Content-Type':'application/json'}})});
test('contacts normalize email, exclude test orders and distinguish paid repeat purchases and refunds',()=>{
 const result=customerSummary([order(),order({id:'two',customer:JSON.stringify({name:'Latest name',email:' BUYER@EXAMPLE.TEST ',country:'BE'}),created_at:now,refunded:1000}),order({id:'test',mode:'test'}),order({id:'invalid',customer:'null'})],now);
 assert.deepEqual(result.summary,{contacts:1,buyers:1,repeatBuyers:1,reviewOrders:0});
 assert.equal(result.customers[0].email,'buyer@example.test');assert.equal(result.customers[0].name,'Latest name');assert.equal(result.customers[0].totalPaid,24000);assert.equal(result.customers[0].netPaid,23000);
});
test('retention review only flags terminal unpaid orders inactive for over 90 days',()=>{
 const rows=['failed','expired','canceled','open','pending','authorized','creating'].map((status,i)=>order({id:String(i),status,paid_at:null}));
 rows.push(order({id:'recent',status:'failed',paid_at:null,updated_at:now-DAY}),order({id:'paid-but-canceled',status:'canceled'}));
 const result=customerSummary(rows,now);assert.equal(result.summary.reviewOrders,3);assert.equal(result.customers[0].reviewOrders,3);assert.equal(result.customers[0].paidOrders,1);
});
test('exports isolate one live customer and omit order access credentials and provider request data',async()=>{
 const {db,env,add}=setup();add(order());add(order({id:'two',mode:'test'}));add(order({id:'other',customer:JSON.stringify({email:'other@example.test'})}));
 db.prepare('INSERT INTO withdrawals VALUES (?,?,?)').run('one',now,'Return fixture');db.prepare('INSERT INTO withdrawals VALUES (?,?,?)').run('other',now,'Private other note');
 const res=await customersRoute(req('/export',{email:' BUYER@example.test '}),env),data=await res.json();
 assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');assert.equal(data.orders.length,1);assert.equal(data.withdrawals.length,1);assert.equal(data.withdrawals[0].order_id,'one');
 assert(!JSON.stringify(data).includes('private-'));assert(!JSON.stringify(data).includes('Private other note'));
 const list=await(await customersRoute(req(''),env)).json();assert.equal(list.summary.contacts,2);assert.equal(list.truncated,false);
 assert.deepEqual(customerOrder(order({customer:'null',items:'null'})).customer,{});
});
test('invalid, missing and unsupported export requests do not change data',async()=>{
 const {env,add,db}=setup();add(order());
 assert.equal((await customersRoute(req('/export',{email:'invalid'}),env)).status,400);
 assert.equal((await customersRoute(req('/export',{email:'missing@example.test'}),env)).status,404);
 assert.equal((await customersRoute(req('/export'),env)).status,404);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,1);
});
test('customer list and export require admin authentication before any database access',async()=>{
 const env={DB:{prepare(){throw Error('Unauthenticated database access');}}};
 for(const request of [req(''),req('/export',{email:'buyer@example.test'})]){
  const res=await worker.fetch(request,env,{});assert.equal(res.status,401);assert(!JSON.stringify(await res.json()).includes('buyer@example.test'));
 }
});
test('CSV neutralizes spreadsheet formulas and preserves quoted multiline customer names',()=>{
 const csv=customersCSV([{name:'  =HYPERLINK("x")\nTest',email:'+formula@example.test',country:'NL',orders:1,paidOrders:1,totalPaid:12000,refunds:0,lastOrderAt:now}]);
 assert(csv.startsWith('\uFEFF'));assert(csv.includes('"\'  =HYPERLINK(""x"")\nTest"'));assert(csv.includes('"\'+formula@example.test"'));assert(csv.includes('"120.00"'));
});
