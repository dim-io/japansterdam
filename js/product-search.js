const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&[a-z0-9#]+;/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

export function matchesProductSearch(product, query) {
  const words = normalize(query).split(' ').filter(Boolean);
  if (!words.length) return true;
  const text = normalize([
    product.name, product.title, product.brand, ...(product.brands || []),
    product.category, product.size, ...(product.fitsLike || []),
    product.material, product.fabric, product.code, product.reference, product.slug,
    String(product.description || '').replace(/<[^>]*>/g, ' ')
  ].join(' '));
  return words.every(word => text.includes(word));
}

export function searchFormHTML(query = '', id = 'shop-search') {
  return `<form role="search" class="piece-search" action="/shop.html" method="get" aria-label="Search the collection"><label for="${id}">Search the collection</label><div class="piece-search__row"><input id="${id}" type="search" name="q" value="${escapeHTML(query)}" placeholder="Brand, piece, fabric or reference…" maxlength="200" enterkeyhint="search"><button type="submit">Search</button></div></form>`;
}

export const searchStyles = `<style>
.hdr-search{position:relative}
.hdr-search summary{list-style:none;cursor:pointer}
.hdr-search summary::-webkit-details-marker{display:none}
.hdr-search[open] summary{color:#a12727}
.hdr-search .piece-search{position:absolute;right:0;top:calc(100% + 18px);width:min(420px,calc(100vw - 32px));padding:24px;background:#f4f1e8;border:1px solid #181818;box-shadow:0 6px 20px #0001;z-index:110}
.piece-search{margin:0 0 24px}
.piece-search label{display:block;font-size:12px;line-height:1.5;letter-spacing:.08em;text-transform:uppercase;margin-bottom:10px}
.piece-search__row{display:flex;border:1px solid #181818;background:#fff}
.piece-search input{min-width:0;flex:1;padding:13px 12px;border:0;border-radius:0;background:transparent;color:#111;font:inherit;font-size:16px}
.piece-search button{padding:12px 16px;border:0;border-radius:0;background:#111;color:#fff;font:inherit;cursor:pointer}
.piece-search :focus-visible{outline:2px solid #a12727;outline-offset:3px}
@media(max-width:600px){.hdr-search{position:static}.hdr-search .piece-search{position:fixed;top:90px;right:16px;padding:18px}}
</style>`;
