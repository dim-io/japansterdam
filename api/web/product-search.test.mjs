import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesProductSearch, searchFormHTML} from '../../js/product-search.js';
import {serverShop} from './basic-shop.mjs';

test('search combines brand, textile and model code despite punctuation and accents', () => {
  const product = {brand:'KAPITAL', name:'Hemp-heavy Knit', description:'<p>Indigo cotton. K1809LS808. Café weave.</p>'};
  assert.ok(matchesProductSearch(product, 'kapital hemp cafe'));
  assert.ok(matchesProductSearch(product, 'K1809LS808'));
  assert.ok(!matchesProductSearch(product, 'kapital wool'));
  assert.ok(!matchesProductSearch(product, 'script'));
});

test('native search excludes hidden pieces and preserves escaped queries', () => {
  const p = {slug:'shirt', brand:'Needles', name:'Corduroy shirt', category:'Tops', images:['/shirt.jpg'], price:100, size:'M'};
  const result=serverShop([p,{...p,slug:'hidden',active:false},{...p,slug:'other',name:'Wool shirt'}], new URLSearchParams('q=corduroy'));
  assert.ok(result.html.includes('Corduroy shirt'));
  assert.ok(!result.html.includes('Wool shirt'));
  assert.ok(result.form.includes('name="q" value="corduroy"'));
  assert.ok(!searchFormHTML('"><script>').includes('<script>'));
});
