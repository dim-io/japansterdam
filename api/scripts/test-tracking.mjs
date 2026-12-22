import test from 'node:test';
import {markShipped,sendMessages} from '../src/checkout.mjs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
test('Dispatch queues one receipt, guards eligibility and retries with the same key',async t=>{
const original=globalThis.fetch;
t.after(()=>{globalThis.fetch=original;db.close()});
const db=new DatabaseSync(':memory:');
db.exec(`CREATE TABLE orders(id TEXT PRIMARY KEY,mode,status,fulfillment,tracking,updated_at,refunded,chargeback);CREATE TABLE order_messages (
 order_id TEXT NOT NULL REFERENCES orders(id), kind TEXT NOT NULL, payload TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'queued', attempts INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL, last_attempt_at INTEGER, sent_at INTEGER,
 PRIMARY KEY(order_id,kind)
);
CREATE TABLE withdrawals (order_id TEXT PRIMARY KEY REFERENCES orders(id), requested_at INTEGER NOT NULL, note TEXT NOT NULL);

 INSERT INTO orders VALUES('a','live','paid','unfulfilled','',0,0,0);`);
const env={ORDER_EMAIL_FROM:'shop@example.test',RESEND_API_KEY:'fake',DB:{prepare(q){const s=db.prepare(q);return {bind(...v){return {run:()=>({meta:s.run(...v)})}},all:()=>({results:s.all()})}},batch:arr=>arr.map(x=>x.run())}};
const o={...db.prepare('select * from orders').get(),customer:JSON.stringify({name:'<test>',email:'buyer@example.test'}),policy:'{"email":"shop@example.test"}'},b={tracking:'https://example.test/parcel?a=b&c=d',trackingNumber:'NL123'};
const sent=[];globalThis.fetch=async (url,req)=>{sent.push(req);return {ok:sent.length>1}};
for(let v of [{mode:'test'},{chargeback:1},{refunded:1},{status:'open'}])await assert.rejects(markShipped(env,{...o,...v},b));
for(let tracking of ['','http://test','javascript:void(0)'])await assert.rejects(markShipped(env,o,{tracking}));
db.exec("insert into withdrawals values('a',1,'x')");await assert.rejects(markShipped(env,o,b));db.exec('delete from withdrawals');
assert.equal(sent.length,0);
const r=await Promise.allSettled([markShipped(env,o,b),markShipped(env,o,b)]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);assert.equal(sent.length,1);
db.exec('update order_messages set last_attempt_at=0');await sendMessages(env);await sendMessages(env);
assert.equal(sent.length,2);assert.equal(sent[0].headers['Idempotency-Key'],sent[1].headers['Idempotency-Key']);assert.equal(sent[0].body,sent[1].body);
const msg=JSON.parse(sent[0].body);assert.deepEqual(msg.to,['buyer@example.test']);assert(msg.html.includes('NL123')&&msg.html.includes('&lt;test&gt;')&&msg.html.includes('&amp;c=d'));assert(msg.text.includes(b.tracking));assert.equal(db.prepare('select state from order_messages').get().state,'sent');});
