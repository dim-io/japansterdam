import { createProductRoutes } from './product-urls.js';

// Only update explicit shop price references. Historical figures stay editorial.
export function liveOffers(html, products) {
  if (!html || !html.includes('€')) return html;
  const routes = createProductRoutes(products);
  return html.replace(/ is available at Japansterdam in label size ([^<,]+), €[\d.,]+(?=\.<\/p>\s*<p>\s*<a\b[^>]*href="(?:https:\/\/japansterdam\.com)?\/?product(?:\.html)?\?p=([\w-]+)")/gi,
    (_,size,slug) => {
      const item = routes.find(slug);
      if (!item || item.active === false) return ' was part of the Japansterdam collection';
      if (item.sold) return ' has sold';
      if (!Number.isFinite(Number(item.price)) || Number(item.price)<=0) return ' is listed at Japansterdam';
      return ' is available at Japansterdam in label size ' + size + ', €' + Number(item.price);
    });
}
