import { track } from './statistics.js?v=visitor-insights-3';
// Shared bag cookie bridges native HTML and interactive shopping. No prices or personal data.
const KEY = 'jp_bag';
let memory = [];
let storagePreference = 'cookie';

const clean=a=>Array.isArray(a)?[...new Set(a.filter(s=>typeof s==='string'&&/^[\w-]{1,250}$/.test(s)))].slice(0,10):[];
function readJSON(value){try{const parsed=JSON.parse(value);return Array.isArray(parsed)?clean(parsed):null;}catch{return null;}}
export function getBag() {
 if(storagePreference==='memory')return [...memory];
 let cookie;
 try{if(storagePreference==='cookie')cookie=document.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith('jp_bag='));}catch{}
 let items=null,validCookie=false;
 if(cookie){try{items=readJSON(decodeURIComponent(cookie.slice(7)));validCookie=items!==null;}catch{}}
 if(items===null){try{items=readJSON(localStorage.getItem(KEY));}catch{}}
 if(items!==null)memory=items;
 if(!validCookie)writeCookie(memory);
 return [...memory];
}
function writeCookie(a){try{const value='jp_bag='+encodeURIComponent(JSON.stringify(a));document.cookie=value+'; Path=/; Max-Age=2592000; Secure; SameSite=Lax';return document.cookie.split(';').some(s=>s.trim()===value);}catch{return false;}}
function save(a) {
  a=clean(a);
  memory = a;
  const cookieSaved=writeCookie(a);
  let localSaved=false;
  try { localStorage.setItem(KEY, JSON.stringify(a));localSaved=true; } catch {}
  storagePreference=cookieSaved?'cookie':localSaved?'local':'memory';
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
  let previous=JSON.stringify(getBag());
  const changed=()=>{
    const current=JSON.stringify(getBag());
    if(current!==previous){previous=current;fn();}
  };
  window.addEventListener('jp:bag', changed);
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) changed(); });
  // Back/forward cache and native forms in another tab can change the cookie without a storage event.
  window.addEventListener('pageshow', (e) => { if(e.persisted)changed(); });
  document.addEventListener('visibilitychange', () => { if(document.visibilityState==='visible')changed(); });
}
