import { archived } from '../../js/archive.js';
import { brandOptions, matchesBrand } from '../../js/brands.js';
import { brandCards, esc } from './render.mjs';

export function archiveHTML(products, params) {
 const sold=products.filter(archived);
 const brands=brandOptions(sold);
 const categories=[...new Set(sold.map(p=>p.category).filter(Boolean))].sort();
 const brand=brands.includes(params.get('brand'))?params.get('brand'):'';
 const category=categories.includes(params.get('category'))?params.get('category'):'';
 const pieces=sold.filter(p=>(!brand||matchesBrand(p,brand))&&(!category||p.category===category));
 function select(name,label,options,chosen){
  return `<label>${label}<select name="${name}" class="sel"><option value="">All ${label==='Brand'?'brands':'categories'}</option>${options.map(x=>`<option value="${esc(x)}"${x===chosen?' selected':''}>${esc(x)}</option>`).join('')}</select></label>`;
 }
 const intro=sold.length?'Gone, but worth remembering.':'The first pieces are still in the shop.';
 return `<div class="wrap archive">
 <header class="archive-intro"><div><p class="archive-kicker">Japansterdam &nbsp; / &nbsp; Amsterdam</p><h1 class="page-title">The Archive</h1></div>
 <div><h2>${intro}</h2><p>${sold.length?'Japanese garments selected by Japansterdam that have since found a new home.':'As each piece finds a new home, we’ll keep its photographs and story here.'}</p>
 <a class="u" href="/shop">Explore the current selection ↗</a></div></header>
 ${sold.length?`<form action="/archive" method="get" class="archive-filters">
 ${select('brand','Brand',brands,brand)}${select('category','Category',categories,category)}
 <button class="btn" type="submit">Apply</button>${brand||category?'<a class="u" href="/archive">Clear filters</a>':''}
 <span>${pieces.length} ${pieces.length===1?'piece':'pieces'}</span></form>
 ${pieces.length?`<div class="grid">${brandCards(products,null,Infinity,4,true,pieces).html}</div>`:'<p>No archived pieces match both filters. <a class="u" href="/archive">View all pieces</a></p>'}`:
 '<a class="archive-image" href="/shop"><img src="/assets/img/site/hero-model-needles-accurate.jpg" alt="Explore the current Japansterdam selection"></a>'}
 </div>`;
}
