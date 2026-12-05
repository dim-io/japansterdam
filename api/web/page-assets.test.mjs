import test from 'node:test';
import assert from 'node:assert/strict';
import {optimizePageAssets} from './page-assets.mjs';
import {responsiveAttrs} from '../../js/responsive-images.js';
test('public head uses a local font and responsive logo without delaying the primary hero',()=>{
 const result=optimizePageAssets('<head><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo"></head><img src="assets/img/site/header-logo.png"><img src="assets/img/site/hero-logo-panel.jpg" fetchpriority="high"><img src="assets/img/site/hero-model-needles-accurate.jpg" fetchpriority="high">');
 assert.ok(!result.includes('fonts.googleapis'));assert.ok(!result.includes('fonts.gstatic'));
 assert.ok(result.includes('as="font" type="font/woff2" crossorigin'));
 assert.ok(result.includes('/assets/fonts/arimo-latin-400.woff2'));
 assert.match(result,/hero-logo-panel.jpg" fetchpriority="high"/);
 assert.match(result,/hero-model-needles-accurate.jpg" fetchpriority="auto" loading="lazy"/);
 assert.ok(result.includes('header-logo.png-320.webp 320w'));
});

import {marqueeHTML} from '../../js/marquee.js';
test('ticker includes accessible initial content and escapes CMS brand text',()=>{
 const html=marqueeHTML('Now online: Needles, A&B, <script>');
 assert.ok(html.includes('Now online:'));
 assert.ok(html.includes('A&amp;B'));
 assert.ok(html.includes('&lt;script&gt;'));
 assert.equal((html.match(/class="marquee__group"/g)||[]).length,2);
 assert.ok(html.includes('aria-label="Pause ticker" hidden'));
 for(const empty of [null,undefined,'',{},'Now online:'])assert.equal(marqueeHTML(empty),'');
});
test('responsive images offer four resolutions and leave external or signed URLs untouched',()=>{
 const attrs=responsiveAttrs('assets/img/site/sam-quote.jpg');
 for(const w of [320,480,768,960])assert.ok(attrs.includes(`${w}.webp ${w}w`));
 assert.equal(responsiveAttrs('https://example.com/photo.jpg'),'');
 assert.equal(responsiveAttrs('https://japansterdam-api.sam-jesse.workers.dev/img/products/a.jpg?token=x'),'');
});

import {shopCategoryHTML} from './render.mjs';
test('initial shop filters include real category counts before client hydration',()=>{
 const html=shopCategoryHTML([{category:'Tops'},{category:'Bottoms'},{category:'Tops',active:false}]);
 assert.equal((html.match(/class="chip"/g)||[]).length,5);
 assert.ok(html.includes('All <span class="chip__n">2</span>'));
 assert.ok(html.includes('Tops <span class="chip__n">1</span>'));
 for(const category of ['Footwear','Accessories']) {
   const chip='data-cat="'+category+'"';
   assert.ok(!html.includes(chip));
   assert.ok(!shopCategoryHTML([{category,sold:true},{category,active:false}]).includes(chip));
   assert.ok(shopCategoryHTML([{category,active:true,sold:false}]).includes(chip));
 }
});
