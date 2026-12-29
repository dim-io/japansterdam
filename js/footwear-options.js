import { footwearSize } from './sizing.js';

// The full catalogue title includes the colour. Never merge by brand or model prefix.
function key(p) {
  if (p.category !== 'Footwear' || p.sold || p.active === false ||
      !p.name || !p.brand || !footwearSize(p.size)) return null;
  return JSON.stringify([p.brand,p.name,p.color,p.colour,Number(p.price)]);
}

// Keep the first position in admin order. Each option retains its own real slug.
// Leave ambiguous duplicate sizes as individual pieces (different wear or photos).
export function footwearCards(items) {
  const groups = new Map();
  for (const p of items) {
    const k = key(p);
    if (!k || p.shoeOptions) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  const cards = [];
  for (const p of items) {
    const group = groups.get(key(p));
    if (!group || group.length < 2 || new Set(group.map(x => footwearSize(x.size))).size !== group.length) {
      cards.push(p);
    } else if (p === group[0]) {
      const shoeOptions = [...group].sort((a,b) => footwearSize(a.size).localeCompare(footwearSize(b.size),'en',{numeric:true}));
      cards.push({...p,shoeOptions});
    }
  }
  return cards;
}

export function forSize(card, size) {
  const option = size && card.shoeOptions?.find(x => footwearSize(x.size) === size);
  return option ? {...option,shoeOptions:card.shoeOptions} : card;
}

export function sizeLabel(p) {
  return p.shoeOptions ? 'Sizes ' + p.shoeOptions.map(x => x.size).join(', ') : 'Size ' + p.size;
}

export function optionsFor(p, items) {
  const k = key(p);
  if (!k) return [];
  const [card] = footwearCards(items.filter(x => key(x) === k));
  return card?.shoeOptions?.some(x => x.slug === p.slug) ? card.shoeOptions : [];
}

export function selector(p, options, urlFor, esc) {
  if (!options.length) return '';
  const links = options.map(x => {
    const current = x.slug === p.slug;
    const style = 'display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0 12px;border:1px solid #222;text-decoration:none;' +
      (current ? 'background:#161616;color:white' : 'background:white;color:#161616');
    return '<a href="' + esc(urlFor(x.slug)) + '" style="' + style + '"' +
      (current ? ' aria-current="page"' : '') + '>' + esc(x.size) + '</a>';
  });
  return '<div role="group" aria-label="Select your size" style="margin:18px 0"><div style="font-size:12px;letter-spacing:.08em;margin-bottom:8px">SELECT YOUR SIZE</div><div style="display:flex;flex-wrap:wrap;gap:8px">' + links.join('') + '</div></div>';
}
