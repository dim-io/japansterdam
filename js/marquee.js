import {imageVariant} from './responsive-images.js';
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pause='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3h3v10H4zm5 0h3v10H9z" fill="currentColor"/></svg>';
const play='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m5 3 8 5-8 5z" fill="currentColor"/></svg>';
export function marqueeHTML(value){
 const text=typeof value==='string'?value.trim():'';
 const names=text.replace(/^Now online:\s*/i,'').split(',').map(s=>s.trim()).filter(Boolean);
 if(!names.length)return '';
 const logo=imageVariant('assets/img/site/header-logo.png',320);
 const cross=`<svg class="marquee__x" viewBox="518 26 58 58" overflow="hidden" aria-hidden="true" focusable="false"><image href="${logo}" width="702" height="104"/></svg>`;
 const sequence=hidden=>`<span class="marquee__seq"${hidden?' aria-hidden="true"':''}><span class="marquee__item">Now online:</span>${names.map(name=>`<span class="marquee__item">${esc(name)}</span>${cross}`).join('')}</span>`;
 const group=hidden=>`<div class="marquee__group"${hidden?' aria-hidden="true"':''}>${sequence(hidden)}${sequence(true)}</div>`;
 return `<div class="marquee__track">${group(false)}${group(true)}</div><button class="marquee__toggle" type="button" aria-label="Pause ticker" hidden>${pause}</button>`;
}
export function initMarquee(root,value){
 if(!root)return;
 root.innerHTML=marqueeHTML(value);
 const button=root.querySelector('.marquee__toggle');
 if(!button)return;
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 let manual=null;
 const resize=()=>{
  const group=root.querySelector('.marquee__group');
  if(group)root.style.setProperty('--marquee-d',Math.max(40,Math.round(group.getBoundingClientRect().width/70))+'s');
 };
 const paint=()=>{
  const running=manual===null?!reduced.matches:manual;
  // Honor the system preference, with an explicit user override available in every browser.
  root.classList.toggle('marquee--playing',manual!==null);
  root.classList.toggle('is-paused',!running);
  button.setAttribute('aria-label',running?'Pause ticker':'Play ticker');
  button.title=running?'Pause ticker':'Play ticker';
  button.innerHTML=running?pause:play;
  requestAnimationFrame(resize);
 };
 button.hidden=false;
 button.addEventListener('click',()=>{manual=manual===null?reduced.matches:!manual;paint();});
 if(reduced.addEventListener)reduced.addEventListener('change',paint);else reduced.addListener(paint);
 window.addEventListener('resize',resize,{passive:true});
 if(document.fonts?.ready)document.fonts.ready.then(resize).catch(()=>{});
 paint();
}
