import { footwearCards } from './footwear-options.js';
import { productBrands, shortBrand } from './brands.js?v=individual-labels-2';
import { imageFrameStyle } from './image-frames.js';
import { publishedStories, storyCard } from './journal-shared.js?v=journal-love-piece-first-1';
import './layout.js?v=visitor-insights-3';
import { initHomeMotion } from './home-motion.js';
import { initMarquee } from './marquee.js';
import { getContent, getProducts, cardHTML, esc, catNo, productUrl, brandUrl, formatPrice } from './data.js?v=visitor-insights-3';

const [c, products] = await Promise.all([getContent(), getProducts()]);
const h = c.home;
const stories = publishedStories(c.journal).slice(0, 2);
const journalSection = document.getElementById('home-journal');
if (journalSection && stories.length) {
  document.getElementById('home-journal-grid').innerHTML = stories.map(storyCard).join('');
  journalSection.hidden = false;
}

// shoppable hero: caption linking to the product worn by the model
const hp = h.heroProduct && products.find((p) => p.slug === h.heroProduct.slug);
const cap = document.getElementById('hero-cap');
if (hp && cap) {
  cap.href = productUrl(hp.slug);
  cap.innerHTML = `<span class="tnum">${catNo(hp)}</span> — ${esc(h.heroProduct.label || hp.name)} · Size ${esc(hp.size)} · ${formatPrice(hp.price)} <span aria-hidden="true">→</span>`;
  cap.hidden = false;
}

// Yield between sections so slower phones can paint and respond to input.
await new Promise(resolve=>setTimeout(resolve,0));
// Initialize the ticker independently of browser fonts and operating-system motion settings.
initMarquee(document.getElementById('marquee'), h.marquee);

// collection
await new Promise(resolve=>setTimeout(resolve,0));
// Keep custom CMS headings; shorten the original default for the tighter showcase.
const collectionTitle = h.collectionTitle?.trim();
document.getElementById('collection-title').textContent = !collectionTitle || /^Explore our current collection[.!]?$/i.test(collectionTitle) ? 'Selected pieces' : collectionTitle;
const cta = document.getElementById('collection-cta');
cta.textContent = h.collectionCta;
// Keep editorial positions stable and fill sold or unpublished slots without duplicates.
const highlights = [
  'kapital-kountry-indigo-ainu-haori-jacket-chip-sanke-collection-2018',
  'needles-co-ord-abstract-set-v-neck-long-sleeve-basketball-short',
  'beams-plus-12-gauge-striped-knit-polo',
  'nulabel-reflector-tweed-officer-set-overshirt-and-pants'
];
const availablePieces = footwearCards(products.filter(p => !p.sold && p.active !== false));
const pickedByUrl = new Map(availablePieces.map(p => [productUrl(p.slug), p]));
const chosen = highlights.map(key => pickedByUrl.get("product?p=" + key));
const substitutes = availablePieces.filter(p => !chosen.includes(p));
const pick = chosen.map(p => p || substitutes.shift()).filter(Boolean);

document.getElementById('collection-grid').innerHTML = pick.map(cardHTML).join('');

// brand index
await new Promise(resolve=>setTimeout(resolve,0));
document.getElementById('brands-title').textContent = h.brandsTitle || 'Brands';
// Catalogue numbers can change. Match distinctive title fragments within each brand.
const previewPicks = [
  'indigo ainu haori', 'co-ord abstract set', 'patchwork coach jacket',
  'daido moriyama', 'fair isle down', 'adventure jacquard', 'thompson denim parka',
  'field parka', 'military parka', 'leafs jacquard', 'worker down shirt',
  'low basket k', 'sneaker beige', 'star hood mods', 'windrunner',
  'liner down jacket', 'allover pattern', 'overlined long sleeve',
  'jean covered jacket', 'disco devil', 'no nukes', 'wool camo duffle',
  'leopard panel', 'ethnic printed', 'tie-dye hoodie', 'textured knit'
];
function previewRank(p) {
  const title = String(p.name || p.title || '').toLowerCase();
  const rank = previewPicks.findIndex(fragment => title.includes(fragment));
  return rank < 0 ? previewPicks.length : rank;
}
const byBrand = new Map();
// Keep the curated shop order as tie breaker and fallback for new labels.
for (const p of products) {
  const rank = previewRank(p);
  for (const brand of productBrands(p)) {
    const row = byBrand.get(brand) || { brand, n: 0, img: '', frame: '', rank: Infinity };
    row.n++;
    if (!p.sold && p.images?.[0] && rank < row.rank) {
      row.rank = rank;
      row.img = p.images[0];
      row.frame = imageFrameStyle(p, row.img);
    }
    byBrand.set(brand, row);
  }
}
// Editorial homepage selection, independent of catalogue order and availability.
const featured = [
  "KAPITAL",
  "Needles",
  "Wacko Maria",
  "Engineered Garments",
  "WTAPS",
  "White Mountaineering",
  "Nanamica",
  "Nonnative",
  "NULABEL",
  "Ts(s)"
].map(shortBrand);
for (const brand of featured) {
  if (!byBrand.has(brand)) byBrand.set(brand, {brand, n:0, img:'', frame:''});
}
const allBrands = [...byBrand.values()].sort((a, b) => a.brand.localeCompare(b.brand, 'en', { sensitivity: 'base' }));
const rows = [...featured.map((brand) => byBrand.get(brand)), ...allBrands.filter((r) => !featured.includes(r.brand))];
const visibleCount = featured.length;
const list = document.getElementById('brand-index');
list.innerHTML = rows.map((r, i) => `<li${i >= visibleCount ? ' class="brand-index__extra" hidden' : ''}><a class="brand-row" href="${brandUrl(r.brand)}" data-img="${esc(r.img)}" data-frame="${esc(r.frame)}"><span class="brand-row__name">${esc(r.brand)}<sup class="brand-row__n" aria-label="${r.n} ${r.n === 1 ? 'piece' : 'pieces'}">${r.n}</sup></span></a></li>`).join('');

let clearBrandPreview = () => {};
const brandsToggle = document.getElementById('brands-toggle');
const extraRows = [...list.querySelectorAll('.brand-index__extra')];
brandsToggle.hidden = !extraRows.length;
brandsToggle.addEventListener('click', () => {
  clearBrandPreview();
  const expanded = brandsToggle.getAttribute('aria-expanded') !== 'true';
  extraRows.forEach((row) => { row.hidden = !expanded; });
  brandsToggle.setAttribute('aria-expanded', String(expanded));
  brandsToggle.textContent = expanded ? 'Show fewer brands −' : 'View all brands +';
  // Keep focus on the control when collapsing a long list.
  if (!expanded) brandsToggle.scrollIntoView({ block: 'nearest' });
});

if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const float = document.createElement('div');
  float.className = 'brand-float';
  float.setAttribute('aria-hidden', 'true');
  const fimg = document.createElement('img');
  fimg.alt = '';
  float.appendChild(fimg);
  document.body.appendChild(float);
  const W = 220, H = 275;
  let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0, shown = false;
  const place = () => {
    cx += (tx - cx) * (reduce ? 1 : 0.18);
    cy += (ty - cy) * (reduce ? 1 : 0.18);
    float.style.transform = `translate3d(${Math.round(cx)}px,${Math.round(cy)}px,0)`;
    raf = Math.abs(tx - cx) > 0.5 || Math.abs(ty - cy) > 0.5 ? requestAnimationFrame(place) : 0;
  };
  const move = (e) => {
    const right = e.clientX + 32 + W > innerWidth;
    tx = right ? e.clientX - 32 - W : e.clientX + 32;
    ty = Math.min(Math.max(8, e.clientY - H / 2), innerHeight - H - 8);
    if (!shown) { cx = tx; cy = ty; }
    if (!raf) raf = requestAnimationFrame(place);
  };
  list.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const a = e.target.closest('.brand-row');
    if (!a || !list.contains(a) || !a.dataset.img) return clearBrandPreview();
    list.querySelector('.is-active')?.classList.remove('is-active');
    a.classList.add('is-active');
    list.classList.add('is-hover');
    if (fimg.getAttribute('src') !== a.dataset.img) fimg.src = a.dataset.img;
    fimg.style.cssText = a.dataset.frame;
    move(e);
    shown = true;
    float.classList.add('is-on');
  });
  list.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') move(e); });
  clearBrandPreview = () => {
    list.classList.remove('is-hover');
    list.querySelector('.is-active')?.classList.remove('is-active');
    float.classList.remove('is-on');
    shown = false;
  };
  list.addEventListener('pointerleave', clearBrandPreview);
  window.addEventListener('resize', clearBrandPreview);
}

// quote
document.getElementById('quote-text').textContent = '“' + h.quote + '”';
document.getElementById('quote-by').textContent = h.quoteBy;

// Customer reviews will return when verified feedback is available.
initHomeMotion();
