import {selectPage as select,applyPage as update} from './reweight-sql.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');

test('backfill uses row lookups, avoids sorting the catalog and preserves concurrent edits',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(read('../migrations/0002_radar.sql')+read('./migrations/0001_deal_ratings.sql')+read('./migrations/0002_read_budget.sql'));
 const plan=(s,...args)=>db.prepare('EXPLAIN QUERY PLAN '+s).all(...args).map(x=>x.detail).join('; ');
 assert.doesNotMatch(plan(select,''),/TEMP B-TREE/);
 assert.match(plan(update,'[]'),/SEARCH r USING INTEGER PRIMARY KEY/);
 assert.match(plan('SELECT item_id FROM radar_seen WHERE item_id IN (?,?)','1','2'),/SEARCH .*radar_seen_by_item/);
 const insert=db.prepare("INSERT INTO radar_deal_ratings (item_id,evidence_key,input,state,result,created_at,observed_at) VALUES (?,'k','{}','scored','{}',0,0)");
 for(let i=100;i<181;i++)insert.run(String(i));
 const rows=db.prepare(select).all('');
 assert.equal(rows.length,40);
 const payload=JSON.stringify(rows.map(r=>[r.rid,r.result,'{"weights":5}',r.item_id]));
 db.exec("UPDATE radar_deal_ratings SET result='{\"weights\":6}' WHERE item_id='102'");
 assert.equal(db.prepare(update).all(payload).length,39);
 assert.equal(db.prepare(update).all(payload).length,0);
 assert.equal(db.prepare(select).all(rows.at(-1).item_id)[0].item_id,'140');
 db.close();
});
