import { footwearCards } from '../../js/footwear-options.js';
import { BRAND_PAGES } from '../../js/brand-pages.js';
import { matchesBrand } from '../../js/brands.js';
import { esc } from './render.mjs';

export function brandIndex(products) {
 const available=products.filter(p=>p.active!==false&&!p.sold);
 const pages=BRAND_PAGES.filter(b=>b.listed!==false)
  .sort((a,b)=>a.brand.localeCompare(b.brand,'en',{sensitivity:'base'}));
 const groups=new Map();
 for(const {slug,brand} of pages){
  const count=footwearCards(available.filter(p=>matchesBrand(p,brand))).length;
  const letter=brand[0].toUpperCase();
  if(!groups.has(letter))groups.set(letter,[]);
  groups.get(letter).push(`<li><a href="/${esc(slug)}"><span>${esc(brand)}</span><small>${count} ${count===1?'piece':'pieces'}</small></a></li>`);
 }
 return `<section class="wrap brand-landing directory">
 <header class="brand-intro"><p class="eyebrow">Japansterdam / A–Z</p>
 <h1 class="page-title">Brands</h1><p class="brand-deck">Explore the selection by label. The numbers show what’s available today. Collaborations and sub-labels can appear under more than one name.</p></header>
 <nav class="directory-letters" aria-label="Jump to a letter">${[...groups.keys()].map(k=>`<a href="#letter-${k}">${k}</a>`).join('')}</nav>
 <div class="directory-groups">${[...groups].map(([letter,rows])=>`<section id="letter-${letter}"><h2>${letter}</h2><ul>${rows.join('')}</ul></section>`).join('')}</div>
 <a class="u" href="/shop">Explore the current selection ↗</a></section>`;
}
