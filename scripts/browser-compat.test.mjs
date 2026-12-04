// Real browser engines against the application Worker and local assets. No orders, emails or external traffic.
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname} from 'node:path';
import {chromium,firefox,webkit} from '../api/node_modules/playwright/index.mjs';
import worker from '../api/web/worker.mjs';
import {optimizePageAssets} from '../api/web/page-assets.mjs';
import {syncChromeHTML} from '../js/chrome.js';
import {NEWSLETTER_LOADER} from '../js/newsletter.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const content=JSON.parse(await readFile(new URL('../data/content.json',import.meta.url)));
content.journal={...content.journal,articles:[
 {slug:'intro',title:'For the love of the piece.',subtitle:'Introducing the Japansterdam Journal.',category:'Introduction',published:true,date:'2026-11-17',cover:'assets/img/site/about-sam.jpg',bodyHtml:'<p>Introduction.</p>'},
 {slug:'brothers',title:'Two Brothers, Different Wardrobes: ts(s) and Engineered Garments',subtitle:'Takuji and Daiki Suzuki share an obsession with clothes. Their parkas, textiles and small design decisions reveal how differently that obsession can take shape.',category:'Designers',published:true,date:'2026-11-08',cover:'assets/img/site/about-sam.jpg',bodyHtml:'<p>Designers.</p>'},
]};
const products=[['one','Needles','Tops','M'],['two','KAPITAL','Bottoms','L'],['three','Moonstar','Footwear','36']].map(([slug,brand,category,size],i)=>({slug,brand,category,size,fitsLike:[size],name:brand+' Test Piece',price:100+i*50,active:true,sold:false,condition:'Very good',description:'<p>Browser fixture.</p>',measurements:{chest:58},images:['assets/img/site/about-sam.jpg','assets/img/site/header-logo.png'],addedOn:i+1}));
const config={enabled:false,shipping:[]};
content.home.heroProduct={slug:products[0].slug,label:'Needles Test Piece'};
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml'};
const env={SOURCE_FETCH:async value=>Response.json(value.endsWith('/products')?products:value.endsWith('/content')?content:config),ASSETS:{fetch:async request=>{
 const u=new URL(request.url),path=resolve(root,'.'+decodeURIComponent(u.pathname));
 if(!path.startsWith(root))return new Response('Not found',{status:404});
 try{let body=await readFile(path);if(path.endsWith('.html'))body=optimizePageAssets(syncChromeHTML(body.toString(),u.pathname.split('/').pop()));return new Response(body,{headers:{'Content-Type':types[extname(path)]||'application/octet-stream'}});}catch{return new Response('Not found',{status:404});}
}}};
const server=http.createServer(async(req,res)=>{
 try{const chunks=[];for await(const chunk of req)chunks.push(chunk);const request=new Request('http://localhost:'+server.address().port+req.url,{method:req.method,headers:req.headers,...(chunks.length?{body:Buffer.concat(chunks)}:{})});const out=await worker.fetch(request,env);res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()));}catch{res.writeHead(500);res.end('Test server error');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
const base='http://127.0.0.1:'+server.address().port;
const engines={chromium,firefox,webkit};
for(const name of (process.env.PLAYWRIGHT_BROWSERS||'chromium,firefox,webkit').split(','))test(name+': fonts, ticker, motion preference, filters, bag and responsive headlines',{timeout:90000},async()=>{
 const browser=await engines[name].launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'no-preference'});
  await context.route('https://**/*',route=>route.abort());
  await context.route('https://japansterdam-api.sam-jesse.workers.dev/**',route=>{
   const path=new URL(route.request().url()).pathname;
   if(route.request().method()!=='GET')return route.abort();
   return route.fulfill({json:path==='/public/products'?products:path==='/public/content'?content:config});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/',{waitUntil:'networkidle'});await page.evaluate(()=>document.fonts.ready);
  assert(await page.evaluate(()=>document.fonts.check('400 16px Arimo')&&document.fonts.check('800 24px Archivo')),'Both locally served font families load');
  // The actual full-body hero must fit both short/wide desktop and mobile frames.
  await page.locator('#hero-cap:not([hidden])').waitFor();
  for (const viewport of [{width:2048,height:1286},{width:1920,height:1080},{width:1366,height:768},{width:1024,height:768},{width:768,height:1024},{width:390,height:844}]) {
   await page.setViewportSize(viewport);
   await page.waitForTimeout(80);
   const framing=await page.locator('.hero__model').evaluate(panel=>{
    const img=panel.querySelector('img'),cap=panel.querySelector('.hero__cap'),cta=panel.querySelector('.hero__cta'),face=cta.firstElementChild;
    const box=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
    return {panel:box(panel),image:box(img),caption:box(cap),hero:box(panel.parentElement),fit:getComputedStyle(img).objectFit,loaded:img.complete&&img.naturalHeight>0,button:box(cta),font:parseFloat(getComputedStyle(face).fontSize)};
   });
   assert(framing.loaded,'Hero photo loads');
   assert.equal(framing.fit,'contain','Head and shoes remain inside the photo at '+JSON.stringify(viewport));
   assert(framing.image.height>0&&framing.image.bottom<=framing.caption.top+1,'Product caption has its own row and cannot cover shoes');
   assert(framing.caption.bottom<=framing.panel.bottom+1,'Caption stays inside hero');
   if(viewport.width>=768){
    assert(framing.hero.bottom<=viewport.height+1,'Desktop hero fits the first viewport');
    assert(framing.button.left>=framing.panel.left&&framing.button.right<=framing.panel.right,'CTA stays inside its panel');
    assert(framing.font>=11&&framing.button.height>=44,'CTA stays readable and usable after scaling');
   }
  }
  await page.setViewportSize({width:1366,height:768});
  const transform=()=>page.locator('.marquee__track').evaluate(el=>getComputedStyle(el).transform);
  const first=await transform();await page.waitForTimeout(160);assert.notEqual(await transform(),first,'Ticker moves');
  await page.getByRole('button',{name:'Pause ticker',exact:true}).click();await page.waitForTimeout(300);const paused=await transform();await page.waitForTimeout(160);assert.equal(await transform(),paused,'Ticker pauses '+JSON.stringify(await page.locator('.marquee').evaluate(el=>({classes:el.className,state:getComputedStyle(el.firstElementChild).animationPlayState,duration:getComputedStyle(el.firstElementChild).animationDuration}))));
  await page.getByRole('button',{name:'Play ticker',exact:true}).click();await page.waitForTimeout(160);assert.notEqual(await transform(),paused,'Ticker resumes');
  await page.emulateMedia({reducedMotion:'reduce'});await page.reload({waitUntil:'networkidle'});
  await page.getByRole('button',{name:'Play ticker',exact:true}).waitFor();assert.equal(await transform(),'none','System preference is honored');
  await page.getByRole('button',{name:'Play ticker',exact:true}).click();await page.waitForTimeout(160);assert.notEqual(await transform(),'none','User can explicitly start ticker');
  await page.goto(base+'/shop.html',{waitUntil:'networkidle'});
  await page.getByRole('button',{name:'Footwear 1',exact:true}).click();assert.equal(await page.locator('#shop-grid .card').count(),1);
  await page.getByRole('combobox',{name:'Shoe size',exact:true}).selectOption('EU 36');await page.locator('#shop-grid .card').click();await page.waitForLoadState('networkidle');
  await page.getByRole('button',{name:'Enlarge photo 1 of 2',exact:true}).click();await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.locator('#add-btn').click();await page.getByRole('dialog',{name:'Your bag',exact:true}).waitFor();assert.equal(await page.locator('.drawer__body .line-item').count(),1);
  await page.goto(base+'/checkout.html',{waitUntil:'networkidle'});
  await page.getByText('Online checkout is not available yet. Please check back soon.',{exact:true}).waitFor();
  await page.addInitScript(()=>Object.defineProperty(AbortSignal,'timeout',{value:undefined,configurable:true}));
  await page.reload({waitUntil:'networkidle'});
  await page.getByText('Online checkout is not available yet. Please check back soon.',{exact:true}).waitFor();
  await page.locator('[data-open-bag]').first().click();
  await page.getByRole('dialog',{name:'Your bag',exact:true}).getByRole('button',{name:'Remove Moonstar Test Piece',exact:true}).click();await page.getByText('Your bag is empty.',{exact:true}).waitFor();await page.getByRole('button',{name:'Close bag',exact:true}).click();
  await page.goto(base+'/journal.html',{waitUntil:'networkidle'});await page.evaluate(()=>document.fonts.ready);
  const desktop=await page.locator('.journal-index .story-card__read').evaluateAll(nodes=>nodes.slice(0,2).map(el=>el.getBoundingClientRect().bottom));
  assert(desktop.every(bottom=>bottom<768),'Desktop Journal links fit first viewport');assert(Math.abs(desktop[0]-desktop[1])<1,'Read links share baseline');
  await page.setViewportSize({width:390,height:667});const mobileRead=await page.locator('.journal-index .story-card__read').first().boundingBox();assert(mobileRead.y+mobileRead.height<=667,'Mobile first read link is fully visible');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow');assert.deepEqual(errors,[]);
  // Hold the external renderer: the former signup CTA must never flash while it loads.
  const gate={};gate.promise=new Promise(resolve=>gate.release=resolve);
  await context.route(NEWSLETTER_LOADER,async route=>{
   await gate.promise;
   await route.fulfill({contentType:'text/javascript',body:`document.querySelector('[data-supascribe-subscribe]').innerHTML='<form class="custom-substack-widget"><div class="csw-container"><div><input type="email" placeholder="Your email address" aria-label="Email"></div><div><button type="submit">Subscribe</button></div></div></form>';`});
  });
  const signupPage=await context.newPage();signupPage.on('pageerror',error=>errors.push(error.message));
  await signupPage.goto(base+'/',{waitUntil:'domcontentloaded'});
  await signupPage.locator('#newsletter').scrollIntoViewIfNeeded();
  await signupPage.locator('[data-newsletter-signup][data-initialized]').waitFor();
  assert(await signupPage.locator('[data-newsletter-loading]').isVisible(),'Styled form placeholder is visible during loading');
  assert.equal(await signupPage.getByText('Sign up for the newsletter',{exact:true}).count(),0,'Old signup CTA never appears');
  assert.equal(await signupPage.locator('.newsletter-fallback').isVisible(),false,'Fallback stays hidden during loading');
  const before=await signupPage.locator('[data-newsletter-signup]').boundingBox();
  gate.release();await signupPage.locator('[data-newsletter-signup].is-ready').waitFor();
  const after=await signupPage.locator('[data-newsletter-signup]').boundingBox();
  assert(Math.abs(before.height-after.height)<2,'Mounted form preserves the reserved height');
  assert.equal(await signupPage.locator('[data-newsletter-loading]').isVisible(),false);
  await signupPage.close();
  await context.unroute(NEWSLETTER_LOADER);
  const failed=await context.newPage();await failed.goto(base+'/',{waitUntil:'networkidle'});await failed.locator('#newsletter').scrollIntoViewIfNeeded();
  await failed.locator('.newsletter-fallback:not([hidden])').waitFor();
  assert.equal(await failed.locator('[data-newsletter-loading]').isVisible(),false,'Blocked renderer exposes a working alternative');
  await failed.close();assert.deepEqual(errors,[]);
  const noJS=await browser.newContext({javaScriptEnabled:false});await noJS.route('https://**/*',route=>route.abort());const plain=await noJS.newPage();await plain.goto(base+'/');
  assert((await plain.locator('.marquee__seq').first().textContent()).includes('Now online:'),'Ticker content is present without JavaScript');assert.equal(await plain.getByRole('button',{name:'Pause ticker',exact:true}).count(),0,'Inactive ticker control stays hidden without JavaScript');assert.equal(await plain.locator('[data-newsletter-loading]').isVisible(),false,'No loading placeholder without JavaScript');assert.equal(await plain.locator('noscript iframe.newsletter-embed').count(),1,'Official signup is available without JavaScript');await noJS.close();
 }finally{await browser.close();}
});
