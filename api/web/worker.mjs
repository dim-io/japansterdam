import swap from './the-swap.mjs';
import { optionsFor, shoeView } from '../../js/footwear-options.js';
import {renderLaunch} from '../../js/launch-view.js';
import { publicCache, rememberImages, pageKey, edgeKey, readTemplate, saveTemplate } from './public-cache.mjs';
import { brandIndex } from './brand-index.mjs';
import { archiveHTML } from './archive.mjs';
import { archiveCount } from '../../js/archive.js';
import { storefrontCopy } from '../../js/brand-spelling.js';
import {createProductImageRoutes} from '../../js/product-images.js';
import {serveProductImage} from './product-images.mjs';
import { marqueeHTML } from '../../js/marquee.js';
import { publicCommerce, productBreadcrumb } from '../../js/seo-metadata.js';
import { publicBusiness } from '../../js/business-details.js';
import { renderChrome } from '../../js/chrome.js';
import { renderPage } from '../../js/page-views.js';
import { liveStories, storyCard, journalHTML } from './editorial.mjs';
import { editorialSource, editorialKey } from '../../js/responsive-images.js';
import { createProductRoutes } from '../../js/product-urls.js';
import { BRAND_PAGES } from '../../js/brand-pages.js';
import { sitemapXML } from '../src/sitemap.mjs';
import { clientSnapshot } from './client-snapshot.mjs';
import { ORIGIN,productMeta,productSchema,withMeta,productHTML,brandCards,shopCategoryHTML,esc,jsonScript } from './render.mjs';
import {basicRoute,nativeNavigation,serverShop,csrfToken,csrfCookie,addForm} from './basic-shop.mjs';
const API='https://japansterdam-api.sam-jesse.workers.dev';
// Basket and checkout always call catalog(env) with no cache.
async function catalog(env, cache){
 const started=Date.now();
 if(cache?.catalog?.expires>started)return cache.catalog.data;
 const source=env.SOURCE_FETCH||(env.API_BACKEND?env.API_BACKEND.fetch.bind(env.API_BACKEND):fetch);
 const raw=await Promise.all(['/public/products','/public/content','/checkout/config'].map(async path=>{
  const r=await source(API+path,{signal:AbortSignal.timeout(5000),headers:{Accept:'application/json'}});
  if(!r.ok)throw Error('Catalogue unavailable');return r.text();
 }));
 // Avoid re-parsing the whole catalogue when a refresh is unchanged.
 if(cache?.catalog && raw.every((body,i)=>body===cache.catalog.raw[i])){
  cache.catalog.started=Math.max(started,cache.catalog.started);
  cache.catalog.expires=cache.catalog.started+10000;
  rememberImages(cache,cache.catalog.byID,started);
  return cache.catalog.data;
 }
 const results=raw.map(body=>JSON.parse(body));
 if(!Array.isArray(results[0]))throw Error('Invalid catalogue');
 const articles=results[1]?.journal?.articles;
 if(Array.isArray(articles)&&!articles.some(a=>a.slug===swap.slug)) articles.unshift(swap);
 const routes=createProductImageRoutes(storefrontCopy(results[0]));
 const data=[routes.products,{...storefrontCopy(results[1]),site:{...storefrontCopy(results[1].site),business:publicBusiness(results[2]),archiveCount:archiveCount(results[0]),commerce:publicCommerce(results[2])}},results[2]];
 if(cache){
  rememberImages(cache,routes.byID,started);
  if(!cache.catalog||cache.catalog.started<=started){
   cache.catalog={data,raw,byID:routes.byID,started,expires:started+10000,pages:new Map()};
  }
 }
 return data;
}
function errorPage(status){return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${status===404?'Piece not found':'Collection temporarily unavailable'} — Japansterdam</title><body><h1>${status===404?'Piece not found':'Collection temporarily unavailable'}</h1><p>${status===404?'This piece is not currently listed.':'Please try again shortly.'}</p><a href="/shop">Back to the shop</a></body></html>`,{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex'}});}
const canonicalPages=['brands','archive','shop','journal','product','checkout','checkout-basic','bag','returns','about','contact','faq','shipping-returns','privacy-policy','size-guide',...BRAND_PAGES.map(b=>b.slug)];
// Keep template filenames internal, including in canonical tags and structured data.
function publicLinks(html){
 return html.replace(/(["'])(https:\/\/japansterdam\.com\/|\/?)([a-z0-9-]+)\.html(?=[?#"'])/g,
  (all,q,base,page)=>page==='index'?q+(base||'/'):canonicalPages.includes(page)?q+base+page:all);
}
export default {async fetch(request,env,ctx){
 const u=new URL(request.url);
 const readable=request.method==='GET'||request.method==='HEAD';
 if(readable){
  const target=new URL(u);
  const name=u.pathname.slice(1).replace(/\/$/,'').replace(/\.html$/,'');
  if(canonicalPages.includes(name))target.pathname='/'+name;
  if(['japansterdam.com','www.japansterdam.com'].includes(u.hostname)){
   target.hostname='japansterdam.com';target.protocol='https:';
   if(name==='index')target.pathname='/';
  }
  if(target.href!==u.href)return Response.redirect(target.href,301);
 }
 if(u.pathname==='/admin'){const target=new URL(u);target.pathname='/admin/';return Response.redirect(target.href,301);}
 const basic=await basicRoute(request,env,catalog);if(basic)return request.method==='HEAD'?new Response(null,basic):basic;
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD'}});
 // Browsers and crawlers also request the conventional icon URL.
 if(u.pathname==='/favicon.ico')return new Response(null,{status:302,headers:{Location:new URL('/assets/icons/favicon.ico',u.origin).href,'Cache-Control':'public, max-age=3600'}});
 if(u.pathname.startsWith('/images/products/')) return serveProductImage(request,env);
 // Missing build variants (for example a new CMS upload) use the original.
 if(u.pathname.startsWith('/assets/optimized/')){
  const asset=await env.ASSETS.fetch(request);if(asset.status!==404)return asset;
  const editorial=u.pathname.match(/^\/assets\/optimized\/editorial\/([a-f0-9]{16})-(320|480|768|960)\.webp$/);
  if(editorial){
   const source=editorialSource(u.searchParams.get('source'));
   if(source&&editorialKey(source)===editorial[1])return new Response(null,{status:302,headers:{Location:source,'Cache-Control':'public, max-age=60'}});
   return errorPage(404);
  }
  const m=u.pathname.match(/^\/assets\/optimized\/(uploads|local)\/([\w./-]+\.(?:jpe?g|png|webp))-(320|480|768|960)\.webp$/i);
  if(!m||m[2].includes('..'))return errorPage(404);
  const original=m[1]==='uploads'?API+'/img/products/'+m[2]:u.origin+'/assets/img/'+m[2];
  return new Response(null,{status:302,headers:{Location:original,'Cache-Control':'public, max-age=60'}});
 }
 const pages={'/about':'about','/contact':'contact','/faq':'faq','/shipping-returns':'shipping','/privacy-policy':'privacy','/size-guide':'size'};
 const directory=u.pathname==='/brands',archive=u.pathname==='/archive',home=u.pathname==='/'||u.pathname==='/index.html',shop=u.pathname==='/shop',journal=u.pathname==='/journal';
 const brand=BRAND_PAGES.find(b=>u.pathname==='/'+b.slug);
 let response;
 if(u.pathname==='/sitemap.xml'){
  try{
   const [products,content]=await catalog(env);
   response=new Response(sitemapXML(products,content),{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'no-store'}});
  }catch{return errorPage(503);}
 }else if(u.pathname==='/product'||directory||archive||brand||home||shop||journal||pages[u.pathname]){
  try{
   const cache=u.hostname==='japansterdam.com'?publicCache(env):{};
   const key=pageKey(u);
   const edge=globalThis.caches?.default;
   const lookup=edge && ctx && edgeKey(u,key,env.WEB_VERSION?.id);
   let html=cache.catalog?.expires>Date.now() && cache.catalog.pages.get(key);
   if(!html && lookup)html=await readTemplate(edge,lookup);
   if(!html){
    const data=await catalog(env,cache);
    const [products,content]=data;
    const pagesCache=cache.catalog?.data===data?cache.catalog.pages:null;
    html=pagesCache?.get(key);
    if(!html){
     const asset=await env.ASSETS.fetch(new Request(u.origin+(home?'/index.html':u.pathname+'.html')));
     if(!asset.ok)throw Error('Template unavailable');
     const sourceHTML=await asset.text();
     // A concurrent visit may have completed while the asset was loading.
     html=pagesCache?.get(key);
     if(!html){
      html=sourceHTML;
      if(directory){
       html=html.replace('<div id="brands-root"></div>',()=>brandIndex(products));
      }else if(archive){
       html=html.replace('<div id="archive-root"></div>',()=>archiveHTML(products,u.searchParams));
       if(!content.site.archiveCount||u.search)html=html.replace('</head>','<meta name="robots" content="noindex,follow"></head>');
      }else if(pages[u.pathname]){
       html=html.replace('<div id="page-root"></div>',()=>'<div id="page-root" data-server-rendered>'+renderPage(pages[u.pathname],content)+'</div>');
      }else if(journal){
       const page=journalHTML(content,products,u.searchParams.get('story'));
       if(!page)return errorPage(404);
       html=withMeta(html,page.meta,page.schema);
       html=html.replace(/<div id="journal-root">[\s\S]*?<\/div>/,()=>'<div id="journal-root" data-server-rendered>'+page.html+'</div>');
      }else if(home||shop){
       const id=home?'collection-grid':'shop-grid',cards=home?brandCards(products,null,4,0):serverShop(products,u.searchParams);
       if(shop)html=html.replace('<div class="filters"',()=>cards.form+'<div hidden class="filters"');
       html=html.replace('<div class="grid" id="'+id+'"></div>',()=>'<div class="grid" id="'+id+'">'+cards.html+'</div>');
       if(shop)html=html.replace('<div class="chips" id="f-chips" role="group" aria-label="Category"></div>',()=>'<div class="chips" id="f-chips" role="group" aria-label="Category">'+shopCategoryHTML(products)+'</div>');
       if(shop)html=html.replace(/(<p[^>]*id="shop-count"[^>]*>)[\s\S]*?<\/p>/,(_,open)=>open+cards.summary+'</p>');
       if(home){
        html=html.replace(/(<div\b[^>]*id="marquee"[^>]*>)[\s\S]*?<\/div>/,(_,open)=>open+marqueeHTML(content.home?.marquee)+'</div>');
        html=html.replace(/(<blockquote id="quote-text">)[\s\S]*?<\/blockquote>/,(_,open)=>open+'“'+esc(content.home?.quote||'')+'”</blockquote>');
        html=html.replace(/(<cite id="quote-by">)[\s\S]*?<\/cite>/,(_,open)=>open+esc(content.home?.quoteBy||'')+'</cite>');
        html=html.replace(/(<a[^>]*id="collection-cta"[^>]*>)[\s\S]*?<\/a>/,(_,open)=>open+esc(content.home?.collectionCta||'Shop all')+'</a>');
        const stories=liveStories(content).slice(0,2);
        if(stories.length){html=html.replace('aria-labelledby="home-journal-title" hidden','aria-labelledby="home-journal-title"');html=html.replace('<div class="journal-grid" id="home-journal-grid"></div>',()=>'<div class="journal-grid" id="home-journal-grid">'+stories.map(storyCard).join('')+'</div>');}
       }
      }else if(brand){
       const cards=brandCards(products,brand.brand);
       if(brand.slug==='needles')html=html.replace('<nav class="brand-explore" aria-label="Explore brands">','$&<a class="u" href="/rebuild-by-needles">Rebuild by Needles</a>');
       if(brand.listed===false && !products.some(p=>p.brand===brand.brand)) html=html.replace('</head>','<meta name="robots" content="noindex,follow"></head>');
       html=html.replace(/<div class="grid" id="brand-pieces">[\s\S]*?<\/div>/,()=>'<div class="grid" id="brand-pieces">'+cards.html+'</div>');
       html=html.replace(/<p id="brand-count"[^>]*>[\s\S]*?<\/p>/,()=>'<p id="brand-count" aria-live="polite">'+cards.count+' '+(cards.count===1?'piece':'pieces')+'</p>');
      }else{
       const routes=createProductRoutes(products),item=routes.find(u.searchParams.get('p')||'');
       if(!item)return errorPage(404);
       const p=shoeView(item,products);
       const canonical=new URL(routes.urlFor(p.slug),ORIGIN).href;
       const friendly=new URL(canonical).searchParams.get('p');
       if(u.searchParams.get('p')!==friendly){const redirect=new URL(u);redirect.searchParams.set('p',friendly);return Response.redirect(redirect.href,301);}
       if(p.sold){
        const score=x=>x.brand===p.brand?2:x.category===p.category?1:0;
        const siblings=new Set(optionsFor(p,products).map(x=>x.slug));
        const choices=products.filter(x=>!x.sold&&x.slug!==p.slug&&!siblings.has(x.slug)).sort((a,b)=>score(b)-score(a));
        const cards=brandCards(products,null,4,0,false,choices);
        if(cards.count)html=html.replace('id="related" hidden','id="related"').replace('id="related-title"></h2>','id="related-title">You may also like</h2>').replace('id="related-grid"></div>',()=> 'id="related-grid">'+cards.html+'</div>');
       }
       html=withMeta(html,productMeta(p,canonical),[productSchema(p,canonical,content.site.commerce),productBreadcrumb(p,canonical)]);
       html=html.replace('<div id="pdp-root"></div>',()=>'<div id="pdp-root" data-server-rendered>'+productHTML(p,products,content).replace('<button class="btn btn--primary btn--block" disabled>Loading bag…</button>',()=>addForm(p.slug,'JP_FORM_TOKEN'))+'</div>');
      }
      html=html.replace(/(<footer\b[^>]*id="site-footer"[^>]*>)[\s\S]*?<\/footer>/,(_,open)=>open+renderChrome(u.pathname.split('/').pop()||'index.html',content.site).footerHTML()+'</footer>');
      const chrome=renderChrome(u.pathname.slice(1),content.site);
      html=html.replace(/(<header\b[^>]*id="site-header"[^>]*>)[\s\S]*?<\/header>/,(_,open)=>open.slice(0,-1)+' data-archive-count="'+content.site.archiveCount+'">'+chrome.headerHTML()+'</header>');
      html=publicLinks(html);
      html=html.replace('</body>',()=>'<script type="application/json" id="jp-page-data">'+jsonScript(clientSnapshot(content,products,u))+'</script></body>');
      html=html.replace(/<link rel="preload" href="https:\/\/japansterdam-api\.sam-jesse\.workers\.dev\/public\/(?:content|products)"[^>]*>/g,'');
      html=nativeNavigation(html);
      // Only store public templates. The visitor's token is inserted afterwards.
      if(key && pagesCache && html.length<400000){
        if(pagesCache.size>=24)pagesCache.delete(pagesCache.keys().next().value);
        pagesCache.set(key,html);
      }
     }
    }
    if(lookup && pagesCache && html.length<400000){
     ctx.waitUntil(saveTemplate(edge,lookup,html,cache.catalog.expires));
    }
   }
   const token=csrfToken(request);
   if(u.pathname==='/product')html=html.replace('name="csrf" value="JP_FORM_TOKEN"', 'name="csrf" value="'+token+'"');
   if(home)html=renderLaunch(html,Date.now());
   response=new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Set-Cookie':csrfCookie(token)}});
  }catch{return errorPage(503);}
 }else if(u.pathname==='/returns'){
  const asset=await env.ASSETS.fetch(new Request(new URL('/returns.html',u)));
  if(!asset.ok)return asset;
  response=new Response(publicLinks(await asset.text()),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
 }else {
  response=await env.ASSETS.fetch(u.pathname==='/checkout'?new Request(new URL('/checkout.html',u)):u.pathname==='/admin/'?new Request(new URL('/admin/index.html',u),request):request);
  if(u.pathname==='/checkout'&&response.ok){let html=nativeNavigation(publicLinks(await response.text()));html=html.replace('<div class="wrap page" id="checkout-root"></div>','<div class="wrap page" id="checkout-root"><h1 class="page-title">Checkout</h1><p><a class="btn btn--primary" href="/bag">Continue with your bag</a></p></div>');response=new Response(html,{headers:response.headers,status:response.status});}
 }
 const out=new Response(request.method==='HEAD'?null:response.body,response);
 if(u.pathname.startsWith('/assets/bundles/')&&response.ok)out.headers.set('Cache-Control','public, max-age=31536000, immutable');
 if(out.ok && out.headers.get('Content-Type')?.includes('text/html')) out.headers.set('X-Robots-Tag','max-image-preview:large');
 if(u.pathname==='/checkout'){
  out.headers.set('Cache-Control','no-store');
  out.headers.set('Referrer-Policy','no-referrer');
  out.headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://japansterdam-api.sam-jesse.workers.dev; connect-src 'self' https://japansterdam-api.sam-jesse.workers.dev https://cloudflareinsights.com; frame-src https://*.stripe.com https://*.link.com https://*.substack.com; object-src 'none'; base-uri 'self'; form-action 'self' mailto:; frame-ancestors 'none'");
 }
 if(!['japansterdam.com','www.japansterdam.com'].includes(u.hostname))out.headers.set('X-Robots-Tag','noindex, nofollow');
 return out;
}};

