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
  return `<form role="search" class="piece-search" action="/shop.html" method="get" aria-label="Search the collection"><label for="${id}">Search the collection</label><div class="piece-search__row"><input id="${id}" type="search" name="q" value="${escapeHTML(query)}" placeholder="Brand, piece, fabric or reference…" maxlength="200" enterkeyhint="search"><button type="submit" aria-label="Search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg></button></div></form>`;
}

export const searchStyles = `<style>
.hdr-search{position:relative}
.hdr-search summary{list-style:none;cursor:pointer}
.hdr-search summary::-webkit-details-marker{display:none}
.hdr-search[open] summary{color:#a12727}
.hdr-search .piece-search{position:absolute;right:0;top:calc(100% + 18px);width:min(420px,calc(100vw - 32px));padding:22px 24px;background:#faf9f5;border:1px solid #dedcd5;box-shadow:0 4px 14px #00000008;z-index:110}
.piece-search{margin:0}
.piece-search label{display:block;font-size:12px;line-height:1.5;letter-spacing:.08em;text-transform:uppercase;margin-bottom:10px}
.piece-search__row{display:flex;border:0;border-bottom:1px solid #8e8c85;background:transparent}
.piece-search input{min-width:0;flex:1;padding:12px 0;border:0;border-radius:0;background:transparent;color:#111;font:inherit;font-size:16px}
.piece-search button{padding:10px 0 10px 16px;border:0;border-radius:0;background:transparent;color:#111;font:inherit;cursor:pointer}
.piece-search button svg{display:block;width:22px;height:22px}
.piece-search input:focus-visible{outline:none}
.piece-search__row:focus-within{border-bottom-color:#a12727}
.piece-search button:focus-visible{outline:1px solid #a12727;outline-offset:3px}
.search-clear{margin-left:14px;color:inherit;font-size:12px;text-underline-offset:3px;white-space:nowrap}
@media(max-width:600px){.hdr-search{position:static}.hdr-search .piece-search{position:fixed;top:90px;right:16px;padding:18px}}
</style>`;


export function searchSummaryHTML(count, query, params = new URLSearchParams()) {
  const countText = count + (count === 1 ? ' piece' : ' pieces');
  if (!query) return countText;
  const clearParams = new URLSearchParams(params);
  clearParams.delete('q');
  const clearUrl = 'shop.html' + (clearParams.size ? '?' + clearParams.toString() : '');
  return countText + ' for “' + escapeHTML(query) + '” <a class="search-clear" href="' + escapeHTML(clearUrl) + '">Clear search</a>';
}
