const copyFields = new Set(['name','brand','title','subtitle','description','bodyHtml','intro','detail','caption','alt','coverAlt','text','heading','summary','seoTitle','seoDescription']);

// Change visible copy while preserving HTML attributes, asset URLs and identifiers.
export function brandCopy(text) {
  return text.replace(/<[^>]*>|https?:\/\/[^\s<>]+|\b(?:kapital|kountry)\b/gi,
    token => /^(kapital|kountry)$/i.test(token) ? token.toUpperCase() : token);
}

export function storefrontCopy(value, field = '') {
  if (typeof value === 'string') return copyFields.has(field) || field === 'brands' ? brandCopy(value) : value;
  if (Array.isArray(value)) return value.map(item => storefrontCopy(item, field));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key,item]) => [key,storefrontCopy(item,key)]));
  return value;
}

export function cardName(product) {
  return product.brand === 'KAPITAL' ? product.name.replace(/^KAPITAL\s+/i,'') : product.name;
}
