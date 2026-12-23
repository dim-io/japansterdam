// Descriptive public image URLs are a presentation layer. CMS keys and original
// files stay intact, including admin photo frames and older external links.
const ORIGIN = 'https://japansterdam.com';
const API = 'https://japansterdam-api.sam-jesse.workers.dev';
export const IMAGE_WIDTHS = [320, 480, 768, 960];
const namePart = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// FNV-1a 64 in two 32-bit words. Keep every existing public photo URL.
// Prime = 2^40 + 435. The low product fits exactly in a JS number.
const encoder = new TextEncoder();
function imageID(value) {
  let hi = 0xcbf29ce4, lo = 0x84222325;
  const bytes = /[^\x00-\x7f]/.test(value) ? encoder.encode(value) : null;
  for (let i = 0, n = bytes ? bytes.length : value.length; i < n; i++) {
    lo = (lo ^ (bytes ? bytes[i] : value.charCodeAt(i))) >>> 0;
    const product = lo * 435;
    hi = (Math.imul(hi, 435) + (lo << 8) + Math.floor(product / 4294967296)) >>> 0;
    lo = product >>> 0;
  }
  return hi.toString(16).padStart(8, '0') + lo.toString(16).padStart(8, '0');
}
export function productImageSource(src) {
  try {
    const u = new URL(src, ORIGIN + '/');
    if (u.search || u.hash || u.username || u.password) return null;
    if (!/\.(?:jpe?g|png|webp)$/i.test(u.pathname) || u.pathname.includes('..')) return null;
    if (u.origin === API && /^\/img\/products\/[\w.-]+$/.test(u.pathname)) return u;
    if (u.origin === ORIGIN && /^\/assets\/img\/[\w./-]+$/.test(u.pathname)) return u;
  } catch {}
  return null;
}
export function parseProductImageURL(src) {
  try {
    const u = new URL(src, ORIGIN + '/');
    if (u.origin !== ORIGIN || u.search || u.hash) return null;
    const m = u.pathname.match(/^\/images\/products\/[a-z0-9-]+-photo-([a-f0-9]{16})(?:-(320|480|768|960))?\.(jpg|jpeg|png|webp)$/);
    if (!m || (m[2] && m[3] !== 'webp')) return null;
    return {path: u.pathname, id: m[1], width: m[2] ? Number(m[2]) : null};
  } catch { return null; }
}
export function productImageVariant(src, width) {
  const parsed = parseProductImageURL(src);
  return parsed && !parsed.width && IMAGE_WIDTHS.includes(width) ? parsed.path.replace(/\.[^.]+$/, '-' + width + '.webp') : null;
}
export function createProductImageRoutes(products) {
  const byID = new Map();
  const items = products.filter(p => p.active !== false).map(p => {
    const brand = namePart(p.brand), name = namePart(p.name);
    const full = brand && name !== brand && !name.startsWith(brand + '-') ? brand + '-' + name : name;
    const stem = (full || 'japanese-garment').slice(0, 90).replace(/-+$/, '');
    const aliases = new Map();
    const images = (p.images || []).map(src => {
      const source = typeof src === 'string' && src.startsWith(API + '/img/products/') &&
        /^[\w-][\w.-]*\.(?:jpe?g|png|webp)$/i.test(src.slice(API.length + 14)) && !src.includes('..')
        ? {href: src, pathname: src.slice(API.length)} : productImageSource(src);
      if (!source) return src;
      // A stable source ID preserves links after reordering or renaming a piece.
      const id = imageID(String(p.slug || '') + '|' + source.href);
      const path = '/images/products/' + stem + '-photo-' + id + source.pathname.match(/\.[^.]+$/)[0].toLowerCase();
      // Keep old photo links working while serving the corrected pocket seams.
      if (p.slug === 'kapital-surf-hoodie-faded-navy') {
        const view = {ef1b4bd83baeb375: 'hanger', a7098a189453e882: 'model'}[id];
        if (view) {
          byID.set(id, {id, path, source: source.href});
          const corrected = productImageSource('/assets/img/products/kapital-surf-' + view + '-seam-v2.webp');
          const key = imageID(p.slug + '|' + corrected.href);
          const url = '/images/products/' + stem + '-photo-' + key + '.webp';
          aliases.set(src, url);
          byID.set(key, {id: key, path: url, source: corrected.href});
          return url;
        }
      }
      aliases.set(src, path);
      byID.set(id, {id, path, source: source.href});
      return path;
    });
    return {...p, images, ...(Array.isArray(p.imageFrames) ? {imageFrames: p.imageFrames.map(f => ({...f, url: aliases.get(f.url) || f.url}))} : {})};
  });
  return {products: items, byID};
}
export function productImageAlt(p, index) {
  const name = String(p.name || p.brand || 'Japanese garment');
  const brand = String(p.brand || '');
  const subject = brand && !name.toLowerCase().includes(brand.toLowerCase()) ? brand + ' ' + name : name;
  // Image order is editable: do not claim a hanger, model or detail view without evidence.
  return subject + ' — photo ' + (index + 1);
}

