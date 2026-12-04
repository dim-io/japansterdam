import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/index.js';

test('removing a shared photo retains the file until no active or inactive product references it', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE products(data TEXT)');
  const image = 'https://worker.test/img/products/01234567-abcd.jpg';
  const removed = [];
  const env = {
    DB: { prepare(sql) {
      let params = [];
      return {
        bind(...args) { params = args; return this; },
        async first() {
          if (sql.includes('FROM sessions')) return { id: 1, username: 'test', token_hash: 'test' };
          return db.prepare(sql).get(...params);
        },
        async run() { assert(sql.startsWith('INSERT INTO audit')); },
      };
    } },
    IMAGES: { async delete(key) { removed.push(key); } },
  };
  const request = () => new Request('https://worker.test/admin/images', {
    method: 'DELETE', headers: { Authorization: 'Bearer ' + 'a'.repeat(64), 'Content-Type': 'application/json' }, body: JSON.stringify({ url: image }),
  });
  try {
    for (const active of [true, false]) {
      db.exec('DELETE FROM products');
      db.prepare('INSERT INTO products VALUES (?)').run(JSON.stringify({ active, images: [image] }));
      const response = await worker.fetch(request(), env);
      assert.equal(response.status, 200);
      assert.equal((await response.json()).retained, true);
      assert.deepEqual(removed, []);
    }
    db.exec('DELETE FROM products');
    const response = await worker.fetch(request(), env);
    assert.equal(response.status, 200);
    assert.deepEqual(removed, ['products/01234567-abcd.jpg']);
  } finally { db.close(); }
});
