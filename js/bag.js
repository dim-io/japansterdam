import { track } from './statistics.js?v=visitor-insights-3';
// Shared bag cookie bridges native HTML and interactive shopping. No prices or personal data.
const KEY = 'jp_bag';
let memory = [];

export function getBag() {
  try {
    const cookie=document.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith('jp_bag='));
    const a=JSON.parse(cookie?decodeURIComponent(cookie.slice(7)):localStorage.getItem(KEY)||'[]');
    const items=clean(a);
    if(!cookie)writeCookie(items);
    return items;
  } catch {
    return memory;
  }
}
const clean=a=>Array.isArray(a)?[...new Set(a.filter(s=>typeof s==='string'&&/^[\w-]{1,250}$/.test(s)))].slice(0,10):[];
function writeCookie(a){document.cookie='jp_bag='+encodeURIComponent(JSON.stringify(a))+'; Path=/; Max-Age=2592000; Secure; SameSite=Lax';}
function save(a) {
  a=clean(a);
  memory = a;
  writeCookie(a);
  try { localStorage.setItem(KEY, JSON.stringify(a)); } catch {}
  window.dispatchEvent(new CustomEvent('jp:bag', { detail: a }));
}
export const inBag = (slug) => getBag().includes(slug);
export const bagCount = () => getBag().length;
export function addToBag(slug) {
  const a = getBag();
  if (!a.includes(slug)) { save([...a, slug]); track('bag', slug); }
}
export function removeFromBag(slug) { save(getBag().filter((s) => s !== slug)); }
export function setBag(a) { save(a); }
export function clearBag() { save([]); }
export function onBagChange(fn) {
  window.addEventListener('jp:bag', fn);
  window.addEventListener('storage', (e) => { if (e.key === KEY) fn(); });
}
