import {createProductImageRoutes} from '../../js/product-images.js';
import { BRAND_PAGES } from '../../js/brand-pages.js';
import { createProductRoutes } from '../../js/product-urls.js';

// Brand destinations follow the complete public brand-page registry.
const origin = 'https://japansterdam.com/';
export const staticPaths = ['', 'shop', 'brands', 'about', 'contact', 'journal', 'size-guide', 'faq', 'shipping-returns', 'privacy-policy', ...BRAND_PAGES.filter(b=>b.listed!==false).map(b=>b.slug)];
const xml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));

export function sitemapXML(products, content) {
  // Use the same route builder and visibility rules as the public shop. Sold
  // archive pages remain valid; inactive products and draft stories stay out.
  const active = createProductImageRoutes(products).products;
  const routes = createProductRoutes(active);
  const entries = new Map(staticPaths.map(path => [new URL(path, origin).href, []]));
  if(active.some(p=>p.sold))entries.set(origin+'archive',[]);
  const imageURL = value => {
    try {
      const u = new URL(value, origin);
      return ['https:','http:'].includes(u.protocol) && !u.username && !u.password ? u.href : null;
    } catch { return null; }
  };
  for (const p of active) entries.set(new URL(routes.urlFor(p.slug), origin).href,
    [...new Set((p.images || []).map(imageURL).filter(Boolean))].slice(0,1000));
  for (const a of content.journal?.articles || []) if (a.published === true && a.slug && a.title) {
    entries.set(new URL('journal?story=' + encodeURIComponent(a.slug), origin).href,
      a.cover && imageURL(a.cover) ? [imageURL(a.cover)] : []);
  }
  // No invented lastmod timestamps: a fetch isn't a content edit.
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
    [...entries].map(([url,images]) => '  <url><loc>' + xml(url) + '</loc>' +
      images.map(image => '<image:image><image:loc>' + xml(image) + '</image:loc></image:image>').join('') + '</url>').join('\n') + '\n</urlset>\n';
}
