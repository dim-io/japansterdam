import { footwearCards, forSize } from '../../js/footwear-options.js';
import { shippingNote } from '../../js/shipping.js';
import { matchesProductSearch, searchSummaryHTML } from '../../js/product-search.js';
import { visibleShopCategories } from '../../js/shop-categories.js';
// Native HTML shopping. Reuse the payment API; never trust cookie prices or browser totals.
import {esc,brandCards} from './render.mjs';
import {renderChrome} from '../../js/chrome.js';
import {brandOptions,matchesBrand,shortBrand} from '../../js/brands.js';
import {filterSizes,matchesFit} from '../../js/sizing.js';
import {checkoutFormHTML} from '../../js/checkout-form.js';
import {businessDetailsHTML} from '../../js/business-details.js';
const API='https://japansterdam-api.sam-jesse.workers.dev';
const SORTS={curated:'Curated selection',newest:'Newest','price-asc':'Price: low to high','price-desc':'Price: high to low'};
const hex=()=>[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('');
const euro=n=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n/100);
export function cookieValue(request,name){try{return decodeURIComponent((request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'');}catch{return '';}}
export function cleanCart(value){return Array.isArray(value)?[...new Set(value.filter(s=>typeof s==='string'&&/^[\w-]{1,250}$/.test(s)))].slice(0,10):[];}
export function readCart(request){try{return cleanCart(JSON.parse(cookieValue(request,'jp_bag')));}catch{return [];}}
export const cartCookie=cart=>'jp_bag='+encodeURIComponent(JSON.stringify(cleanCart(cart)))+'; Path=/; Max-Age=2592000; Secure; SameSite=Lax';
export function csrfToken(request){const token=cookieValue(request,'__Host-jp_form');return /^[a-f0-9]{64}$/.test(token)?token:hex();}
export const csrfCookie=token=>'__Host-jp_form='+token+'; Path=/; Max-Age=86400; Secure; HttpOnly; SameSite=Lax';
const hidden=(name,value)=>`<input type="hidden" name="${esc(name)}" value="${esc(value)}">`;
export function addForm(slug,token){return `<form method="post" action="/bag/add">${hidden('csrf',token)}${hidden('slug',slug)}<button class="btn btn--primary btn--block" type="submit">Add to bag</button></form>`;}
export function nativeNavigation(html){
 html=html.replace(/<button\b([^>]*data-open-bag[^>]*)>([\s\S]*?)<\/button>/g,(_,attrs,body)=>`<a${attrs.replace(/\s*type="button"/,'')} href="/bag">${body}</a>`);
 return html.replace(/<noscript><p\b[\s\S]*?<\/noscript>/g,'').replace('</head>','<noscript><style>.filters,.density,.hdr__burger{display:none!important}.basic-navigation{padding:12px var(--pad);display:flex;flex-wrap:wrap;gap:18px;font-size:13px;border-bottom:1px solid #ddd}@media(min-width:900px){.basic-navigation{display:none}}</style></noscript></head>').replace('</header>','</header><noscript><nav class="basic-navigation" aria-label="Navigation"><a href="/shop">Shop</a><a href="/journal">Journal</a><a href="/about">About</a><a href="/contact">Contact</a><a href="/bag">Your bag</a></nav></noscript>');
}
export function serverShop(catalog,params){
 const products=footwearCards(catalog.filter(p=>!p.sold && p.active!==false));
 const query=(params.get('q')||'').trim().slice(0,200);
 const CATS=visibleShopCategories(products);
 const brands=brandOptions(products),category=CATS.includes(params.get('category'))?params.get('category'):'';
 const rawBrand=params.get('brand')||'',brand=brands.includes(shortBrand(rawBrand))?shortBrand(rawBrand):products.some(p=>p.brand===rawBrand)?rawBrand:'';
 const sizes=filterSizes(products,category),size=sizes.includes(params.get('size'))?params.get('size'):'';
 const sort=Object.hasOwn(SORTS,params.get('sort'))?params.get('sort'):'curated';
 const list=products.filter(p=>p.active!==false&&matchesProductSearch(p,query)&&(!category||p.category===category)&&(!brand||matchesBrand(p,brand))&&matchesFit(p,size));
 list.sort((a,b)=>Number(!!a.sold)-Number(!!b.sold)||(sort==='newest'?Number(b.addedOn||0)-Number(a.addedOn||0):sort==='price-asc'?a.price-b.price:sort==='price-desc'?b.price-a.price:0));
 const select=(name,label,choices,value)=>`<div class="field-sel"><label for="basic-${name}">${label}</label><select class="sel" id="basic-${name}" name="${name}">${choices.map(([v,l])=>`<option value="${esc(v)}"${v===value?' selected':''}>${esc(l)}</option>`).join('')}</select></div>`;
 const options=values=>values.map(v=>[v,v]);
 const form=`<form class="basic-filters" action="/shop" method="get" aria-label="Filter products"><div class="selects">${select('category','Category',[['','All categories'],...options(CATS)],category)}${select('brand','Brand',[['','All brands'],...options(brands)],brand)}${select('size',category==='Footwear'?'Shoe size':'Size / fit',[['','All sizes'],...options(sizes)],size)}${select('sort','Sort',Object.entries(SORTS),sort)}</div><p style="margin:16px 0 24px"><button class="btn btn--primary" type="submit">Apply filters</button> <a class="btn" href="/shop">Clear filters</a></p></form>`;
 return {...brandCards(catalog,null,Infinity,2,false,list.map(p=>forSize(p,size))),summary:searchSummaryHTML(list.length,query,params),form: form.replace('<div class="selects">',hidden('q',query)+'<div class="selects">')};
}
async function callAPI(env,path,body,request){
 const source=env.SOURCE_FETCH||(env.API_BACKEND?env.API_BACKEND.fetch.bind(env.API_BACKEND):fetch);
 const headers={Accept:'application/json',Origin:new URL(request.url).origin};
 const ip=request.headers.get('CF-Connecting-IP');if(ip)headers['CF-Connecting-IP']=ip;
 if(body!==undefined)headers['Content-Type']='application/json';
 const res=await source(API+path,{method:body===undefined?'GET':'POST',headers,...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(25000)});
 const data=await res.json();if(!res.ok)throw Object.assign(Error(data.error||'Checkout is temporarily unavailable.'),{status:res.status});return data;
}
function secureResponse(body,status=200,cookies=[]){const headers=new Headers({'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'same-origin','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; frame-src https://*.substack.com; img-src 'self' data: https:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://checkout.stripe.com https://*.mollie.com https://mollie.com"});for(const c of cookies)headers.append('Set-Cookie',c);return new Response(body,{status,headers});}
function redirect(path,cookies=[]){const r=secureResponse('',303,cookies);r.headers.set('Location',path);return r;}
async function shell(env,request,content,body,title){
 const asset=await env.ASSETS.fetch(new Request(new URL('/checkout.html',request.url)));if(!asset.ok)throw Error('Template unavailable');
 const page=new URL(request.url).pathname.startsWith('/bag')?'/bag':'/checkout-basic';
 let html=(await asset.text()).replaceAll('https://japansterdam.com/checkout.html','https://japansterdam.com'+page);
 html=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<noscript>[\s\S]*?<\/noscript>/gi,'').replace('<div class="wrap page" id="checkout-root"></div>',()=>`<div class="wrap page" id="checkout-root">${body}</div>`).replace(/<title>[\s\S]*?<\/title>/,()=>'<title>'+esc(title)+' — Japansterdam</title>');
 html=html.replace(/(<header\b[^>]*id="site-header"[^>]*>)[\s\S]*?<\/header>/,(_,open)=>open+renderChrome('checkout',content.site).headerHTML()+'</header>');
 html=html.replace(/(<footer\b[^>]*id="site-footer"[^>]*>)[\s\S]*?<\/footer>/,(_,open)=>open+renderChrome('checkout',content.site).footerHTML()+'</footer>');
 return nativeNavigation(html).replace(/<\/?noscript>/g,'').replace('</head>','<style>.hdr__burger{display:none!important}.basic-message{margin:20px 0;padding:16px;border:1px solid #aaa}.basic-filters .selects{flex-wrap:wrap}</style></head>');
}
function cartSummary(items,token){return items.map(p=>`<article class="co-item"><a href="/product?p=${encodeURIComponent(p.slug)}"><img src="${esc(p.images?.[0]||'')}" alt="${esc(p.name)}" width="100" height="125" style="object-fit:contain"></a><div><p class="line-item__brand">${esc(p.brand)}</p><a class="line-item__name" href="/product?p=${encodeURIComponent(p.slug)}">${esc(p.name)}</a><p>Size ${esc(p.size)}</p><form method="post" action="/bag/remove">${hidden('csrf',token)}${hidden('slug',p.slug)}<button type="submit" class="line-item__remove">Remove</button></form></div><strong>${euro(Math.round(p.price*100))}</strong></article>`).join('');}
function countryForm(config,country){return `<form class="form" action="/checkout-basic" method="get"><div class="field"><label for="shipping-country">Shipping country</label><select class="sel" name="country" id="shipping-country" required><option value="">Choose country</option>${(config.shipping||[]).map(r=>`<option value="${esc(r.country)}"${r.country===country?' selected':''}>${esc(new Intl.DisplayNames(['en'],{type:'region'}).of(r.country))}</option>`).join('')}</select></div><button class="btn btn--primary" type="submit">Calculate total and continue</button></form>`;}
export async function basicRoute(request,env,loadCatalog){
 const u=new URL(request.url),path=u.pathname==='/checkout-basic.html'?'/checkout-basic':u.pathname;
 if(!['/bag','/bag/add','/bag/remove','/checkout-basic'].includes(path))return null;
 if(!['GET','HEAD','POST'].includes(request.method)||request.method!=='POST'&&path.startsWith('/bag/'))return secureResponse('Method not allowed',405);
 const token=csrfToken(request),cookies=[csrfCookie(token)];let form=null;
 if(request.method==='POST'){
  if(request.headers.get('Origin')!==u.origin||request.headers.get('Sec-Fetch-Site')==='cross-site')return secureResponse('Invalid request origin',403);
  if(!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return secureResponse('Use the checkout form.',415);
  const text=await request.text();if(text.length>16000)return secureResponse('Request too large',413);
  form=new URLSearchParams(text);if(form.get('csrf')!==cookieValue(request,'__Host-jp_form')||!/^[a-f0-9]{64}$/.test(form.get('csrf')||''))return secureResponse('This form has expired. Reload the page and try again.',403);
 }
 try{
  const [products,content,config]=await loadCatalog(env),cart=readCart(request);
  if(path==='/bag/add'||path==='/bag/remove'){
   const slug=form.get('slug');let next=cart.filter(s=>s!==slug);
   if(path==='/bag/add'){
    if(!products.some(p=>p.slug===slug&&p.active!==false&&!p.sold))return secureResponse(await shell(env,request,content,'<h1 class="page-title">Piece unavailable</h1><p>This piece is no longer available.</p><a class="btn" href="/bag">Your bag</a>','Piece unavailable'),409,cookies);
    if(!cart.includes(slug)&&cart.length>=10)return secureResponse('Your bag can contain up to ten unique pieces.',400,cookies);
    next=cleanCart([...cart,slug]);
   }
   return redirect('/bag',[...cookies,cartCookie(next)]);
  }
  if(request.method==='POST'&&path!=='/checkout-basic')return secureResponse('Method not allowed',405);
  const items=cart.map(s=>products.find(p=>p.slug===s&&p.active!==false&&!p.sold)).filter(Boolean);
  if(path==='/bag'){
   const removed=items.length!==cart.length;cookies.push(cartCookie(items.map(p=>p.slug)));
   const body=`<h1 class="page-title">Your bag</h1>${removed?'<p class="basic-message">Pieces that are no longer available have been removed. Your bag does not reserve stock.</p>':''}${items.length?cartSummary(items,token)+`<div class="co-total"><span>Subtotal</span><strong>${euro(items.reduce((n,p)=>n+Math.round(p.price*100),0))}</strong></div><p><a href="shipping-returns">${shippingNote(items.reduce((n,p)=>n+Math.round(p.price*100),0))}</a>. Pieces are reserved when payment begins.</p><a class="btn btn--primary" href="/checkout-basic">Continue to checkout</a>`:'<p>Your bag is empty.</p>'}<p><a class="u" href="/shop">Continue shopping</a></p>`;
   return secureResponse(await shell(env,request,content,body,'Your bag'),200,cookies);
  }
  // The payment return carries no capability in its URL. It stays in an HttpOnly cookie.
  const pending=cookieValue(request,'__Host-jp_order');
  if(request.method!=='POST'&&u.searchParams.get('status')==='1'){
   const [id,accessToken]=pending.split('.');let body;
   if(!/^[a-f0-9-]{36}$/.test(id||'')||!/^[a-f0-9]{64}$/.test(accessToken||''))body='<h1 class="page-title">Check your order</h1><p>Please use the browser used for payment, or check your confirmation email.</p>';
   else {const order=await callAPI(env,'/checkout/status',{id,accessToken},request),paid=order.status==='paid',ended=['failed','canceled','expired'].includes(order.status);
    if(paid)cookies.push(cartCookie(cart.filter(s=>!order.items.some(p=>p.slug===s))));
    body=`<h1 class="page-title">${paid?'Payment received':ended?'Payment not completed':'Payment not yet confirmed'}</h1><p>JPN-${esc(order.id)}</p><p>${paid?'Thank you. Your order is confirmed. Your order details will arrive by email.':ended?'You have not completed this payment. Return to your bag to check availability.':'Please check again before starting another payment.'}</p><ul>${order.items.map(p=>`<li>${esc(p.brand+' '+p.name+' · '+p.size)}</li>`).join('')}</ul><p>Total: ${euro(order.total)}</p>${!paid&&!ended?'<a class="btn" href="/checkout-basic?status=1">Check payment again</a>':''}${!paid&&!ended&&order.checkoutUrl?`<a class="btn" href="${esc(order.checkoutUrl)}">Continue payment</a>`:''}`;
   }
   return secureResponse(await shell(env,request,content,body+'<p><a class="u" href="/shop">Back to shop</a> · <a class="u" href="/bag">Your bag</a> · <a class="u" href="/returns">Returns</a></p>','Order status'),200,cookies);
  }
  if(!items.length)return redirect('/bag',cookies);
  const country=(form?.get('country')||u.searchParams.get('country')||'').toUpperCase();
  if(!config.enabled||!config.shipping?.some(r=>r.country===country)){
   const body='<h1 class="page-title">Checkout</h1>'+(config.enabled?countryForm(config,country):'<p>Online checkout is not available yet. Please check back soon.</p>')+'<p><a class="u" href="/bag">Back to your bag</a></p>';
   return secureResponse(await shell(env,request,content,body,'Checkout'),200,cookies);
  }
  let error='',requestId=form?.get('requestId')||crypto.randomUUID(),accessToken=form?.get('accessToken')||hex();
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestId)||!/^[a-f0-9]{64}$/.test(accessToken))return secureResponse('Invalid checkout form. Please return to your bag.',400,cookies);
  // Keep every submitted slug, even if it just sold: the authoritative API must reject the order.
  const slugs=form?form.getAll('slug'):items.map(p=>p.slug);
  const quote=await callAPI(env,'/checkout/quote',{slugs,country},request);
  if(form){
   const customer=Object.fromEntries(['name','email','street','zip','city','country','note'].map(k=>[k,form.get(k)||'']));
   const orderCookie='__Host-jp_order='+requestId+'.'+accessToken+'; Path=/; Max-Age=86400; Secure; HttpOnly; SameSite=Lax';
   try{
    if(form.get('accepted')!=='on')throw Error('Please accept the purchase terms before paying.');
    const order=await callAPI(env,'/checkout/orders',{slugs,customer,accepted:true,expectedTotal:Number(form.get('expectedTotal')),policyVersion:form.get('policyVersion'),requestId,accessToken,basicCheckout:true},request);
    if(order.status==='paid')return redirect('/checkout-basic?status=1',[...cookies,orderCookie]);
    if(!order.checkoutUrl)throw Error('This payment has ended. Check the order status before starting another payment.');
    const target=new URL(order.checkoutUrl);if(target.protocol!=='https:'||!['checkout.stripe.com','www.mollie.com','mollie.com'].includes(target.hostname))throw Error('Payment link unavailable. Please contact Japansterdam.');
    return redirect(target.href,[...cookies,orderCookie]);
   }catch(e){error=e.message;cookies.push(orderCookie);}
  }
  const returnCosts=content.shipping?.sections?.find(s=>s.heading?.trim().toLowerCase()==='return shipping costs')?.body||'';
  let fields=checkoutFormHTML(config,{email:content.site?.email,returnCosts}).replace('<form class="form" id="order-form" novalidate>',`<form class="form" id="order-form" method="post" action="/checkout-basic">${hidden('csrf',token)}${hidden('requestId',requestId)}${hidden('accessToken',accessToken)}${hidden('policyVersion',config.policyVersion)}${hidden('expectedTotal',quote.total)}${slugs.map(s=>hidden('slug',s)).join('')}`);
  fields=fields.replace(/<option value="([A-Z]{2})">/g,(tag,value)=>value===country?tag.replace('>',' selected>'):tag);
  for(const name of ['name','email','street','zip','city'])fields=fields.replace(new RegExp('(<input[^>]* name="'+name+'")'),(_,tag)=>tag+' value="'+esc(form?.get(name)||'')+'"');
  fields=fields.replace('<textarea id="f-note" name="note">','<textarea id="f-note" name="note">'+esc(form?.get('note')||''));
  // Changing the destination must recalculate the total before consent and payment.
  fields=fields.replace(/<div class="field"><label for="f-country">[\s\S]*?<\/select><\/div>/,()=>hidden('country',country)+`<p>Shipping to ${esc(new Intl.DisplayNames(['en'],{type:'region'}).of(country))} · <a class="u" href="/checkout-basic">Change destination</a></p>`);
  const body=`<h1 class="page-title">Checkout</h1>${error?'<p class="basic-message" role="alert">'+esc(error)+' <a class="u" href="/checkout-basic?status=1">Check order status</a></p>':''}<div class="co"><section class="co__summary"><h2>Your bag</h2>${quote.items.map(p=>`<p>${esc(p.brand+' '+p.name+' · '+p.size)} — ${euro(p.cents)}</p>`).join('')}<div class="co-total"><span>Subtotal</span><strong>${euro(quote.subtotal)}</strong></div><div class="co-total"><span>Shipping</span><strong>${euro(quote.shipping)}</strong></div><div class="co-total"><span>Total</span><strong>${euro(quote.total)}</strong></div><p>${esc(config.taxNote)}</p><a class="u" href="/bag">Edit your bag</a></section><section class="co__form">${fields}${businessDetailsHTML(config,'basic-business')}</section></div><p class="form__help">The payment provider may require JavaScript on its own secure payment page.</p>`;
  return secureResponse(await shell(env,request,content,body,'Checkout'),error?400:200,cookies);
 }catch(e){
  const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Checkout — Japansterdam</title><h1>Unable to continue</h1><p>${esc(e.status?e.message:'Please try again shortly. If payment may have started, check your order status before placing another order.')}</p><p><a href="/checkout-basic?status=1">Check order status</a> · <a href="/bag">Back to your bag</a></p></html>`;
  return secureResponse(html,e.status||503,cookies);
 }
}
