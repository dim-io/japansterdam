import { sizeLabel } from './footwear-options.js';
import {deadstockBadge} from './deadstock.js';
import { cardName, storefrontCopy } from './brand-spelling.js';
import {createProductImageRoutes, productImageAlt} from './product-images.js';
import { responsiveAttrs } from './responsive-images.js';
import { withRequestTimeout } from './request-timeout.js';
import { brandPage } from './brand-pages.js?v=brand-backgrounds-3';
// Data loading, caching and shared helpers.
import { imageFrameStyle } from './image-frames.js';
import { inBag } from './bag.js?v=visitor-insights-3';
import { API_BASE } from './config.js';
import { createProductRoutes, productPath } from './product-urls.js';
let snapshot;
try { snapshot=JSON.parse(document.getElementById('jp-page-data')?.textContent||'null'); } catch {}
let _content, _products;
let productRoutes;

async function fetchJson(url, timeoutMs) {
  const read = async signal => {
    const r = await fetch(url, { signal });
    if (!r.ok) throw new Error(url + ' ' + r.status);
    return await r.json();
  };
  return timeoutMs ? withRequestTimeout(timeoutMs, read) : read();
}
// With an API configured: try it first (4s limit), fall back to the static files.
async function load(apiPath, staticUrl) {
  if (API_BASE) {
    try {
      return await fetchJson(API_BASE.replace(/\/+$/, '') + apiPath, 4000);
    } catch (e) {
      console.warn('API unavailable, using static data', e);
    }
  }
  return fetchJson(staticUrl);
}
export const getContent = () => (_content ??= (snapshot?.content ? Promise.resolve(snapshot.content) : load('/public/content', 'data/content.json')).then(storefrontCopy));
// Do not resurrect hidden products from an outdated static catalogue during an outage.
export const getProducts = () => (_products ??= (Array.isArray(snapshot?.products) ? Promise.resolve(snapshot.products) : API_BASE ? fetchJson(API_BASE.replace(/\/+$/, '') + '/public/products', 4000).catch(() => []) : fetchJson('data/products.json')).then((items) => {
  const visible = storefrontCopy(items.filter((p) => p.active !== false));
  const list = typeof location !== 'undefined' && ['japansterdam.com','www.japansterdam.com'].includes(location.hostname) ? createProductImageRoutes(visible).products : visible;
  productRoutes = createProductRoutes(list);
  return numberProducts(list);
}));

// Stable archive number: addedOn ascending, oldest = 001. Computed in memory only.
function numberProducts(list) {
  [...list].sort((a, b) => a.addedOn - b.addedOn || (a.slug < b.slug ? -1 : 1)).forEach((p, i) => { p.no = i + 1; });
  return list;
}
export const catNo = (p) => 'No. ' + String(p.no).padStart(3, '0');

export async function getProduct(slug) {
  await getProducts();
  return productRoutes.find(slug);
}

export const formatPrice = (n) => '€' + Math.round(Number(n)).toLocaleString('en-US');

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const stripHtml = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

export const productUrl = (slug) => productRoutes ? productRoutes.urlFor(slug) : productPath(slug);
export const brandUrl = (brand) => brandPage(brand) ? brandPage(brand).slug : 'shop?brand=' + encodeURIComponent(brand);

export const byNewest = (a, b) => b.addedOn - a.addedOn;
// available pieces first, then newest
export const byAvailability = (a, b) => Number(a.sold) - Number(b.sold);

export function altFor(p, i) {
  return productImageAlt(p, i);
}

// Extended backgrounds are exclusive to the 4:5 cards. Keep gallery originals.
const extendedCards = new Set(["0ff33a34d90a0c0f","0a8b918127cd566d","cdb478e587712029","3ad9cdccf83173b2","03dbd1b8ee761839"]);
function cardPhoto(src) {
  const id = src?.match(/-photo-([a-f0-9]{16})\./)?.[1];
  return extendedCards.has(id) ? '/assets/img/cards/' + id + '.webp' : src;
}
export function cardHTML(p, options = {}) {
  const img1 = cardPhoto(p.images[0]), img2 = cardPhoto(p.images[1]);
  return `<a class="card${p.sold ? ' card--sold' : ''}" href="${productUrl(p.slug)}">
  <div class="card__media">
    ${p.sold ? '<span class="tag-sold">Sold</span>' : inBag(p.slug) ? '<span class="tag-bag">In bag</span>' : deadstockBadge(p)}
    <img style="${imageFrameStyle(p, img1)}" src="${esc(img1)}"${responsiveAttrs(img1)} alt="${esc(altFor(p, 0))}" width="960" height="1200" loading="${options.eager ? 'eager' : 'lazy'}"${options.priority ? ' fetchpriority="high"' : ''} decoding="async" data-fade>
    ${img2 ? `<img class="alt" style="${imageFrameStyle(p, img2)}" data-card-src="${esc(img2)}"${responsiveAttrs(img2).replace(/ (srcset|sizes)=/g, ' data-card-$1=')} alt="" width="960" height="1200" decoding="async">` : ''}
  </div>
  <div class="card__body">
    <div class="card__top"><p class="card__brand">${esc(p.brand)}</p><p class="card__no">${catNo(p)}</p></div>
    <h3 class="card__name">${esc(cardName(p))}</h3>
    <p class="card__meta">${esc(sizeLabel(p))}${p.sold?'':' · '+formatPrice(p.price)}</p>
  </div>
</a>`;
}

// Same brand first, then same category; available pieces preferred.
export function related(product, all, n = 4) {
  const others = all.filter((p) => !p.sold && p.slug !== product.slug);
  const rank = (list) => [...list].sort((a, b) => byAvailability(a, b) || byNewest(a, b));
  const sameBrand = rank(others.filter((p) => p.brand === product.brand));
  const sameCat = rank(others.filter((p) => p.brand !== product.brand && p.category === product.category));
  const rest = rank(others.filter((p) => p.brand !== product.brand && p.category !== product.category));
  const items = [...sameBrand, ...sameCat, ...rest].slice(0, n);
  return { items, byBrand: sameBrand.length >= n };
}

export function setMeta({ title, description, image, url }) {
  if (title) {
    document.title = title;
    setTag('meta[property="og:title"]', title);
  }
  if (description) {
    setTag('meta[name="description"]', description);
    setTag('meta[property="og:description"]', description);
  }
  if (image) setTag('meta[property="og:image"]', new URL(image, location.href).href);
  if (url) setTag('meta[property="og:url"]', url);
}
function setTag(sel, value) {
  const el = document.head.querySelector(sel);
  if (el) el.setAttribute('content', value);
}

export function jsonLd(obj) {
  const s = document.createElement('script');
  s.type = 'application/ld+json';
  s.textContent = JSON.stringify(obj);
  document.head.appendChild(s);
}
