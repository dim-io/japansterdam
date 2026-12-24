import {newsletterEmbedHTML,initNewsletter} from './newsletter.js';
import {launch,launchHTML,remaining} from './launch-view.js';
const hero=document.querySelector('.hero');
const footer=document.getElementById('site-footer');
if(hero && footer){
 const now=Date.now();
 if(now<launch)mount(now);
 else {
  hero.querySelector('#launch')?.remove();
  hero.classList.remove('jp-opening');
 }
}

function mount(now){
 if(!hero.querySelector('#launch'))hero.insertAdjacentHTML('afterbegin',launchHTML(now));
 const panel=hero.querySelector('#launch');
 hero.classList.add('jp-opening');
 const form=panel.querySelector('.jp-launch__form');
 const signup=footer.querySelector('[data-newsletter-signup]');
 if(signup)form.replaceChildren(signup);
 else form.innerHTML=newsletterEmbedHTML();
 // Keep one live subscription form even when the CMS refreshes the footer.
 const link=document.createElement('a');
 link.className='btn btn--light';link.href='#launch';link.textContent='Join the newsletter ↑';
 const update=()=>{
  const slot=footer.querySelector('[data-newsletter-signup]');
  if(slot)slot.replaceWith(link);
  else if(!link.isConnected)footer.querySelector('.ft__news-action')?.prepend(link);
 };
 update();
 const observer=new MutationObserver(update);
 observer.observe(footer,{childList:true,subtree:true});
 initNewsletter(panel);
 const digits=panel.querySelectorAll('.jp-launch__clock b');
 let timer;
 function close(){
  observer.disconnect();clearTimeout(timer);
  document.removeEventListener('visibilitychange',tick);
  window.removeEventListener('pageshow',tick);
  const focus=panel.contains(document.activeElement);
  if(link.isConnected)link.replaceWith(form.firstElementChild);
  else footer.querySelector('.ft__news-action')?.prepend(form.firstElementChild);
  hero.classList.remove('jp-opening');panel.remove();
  if(focus)hero.querySelector('.hero__shop')?.focus({preventScroll:true});
 }
 function tick(){
  clearTimeout(timer);
  const ms=launch-Date.now();
  if(ms<=0){close();return;}
  remaining(ms).forEach((label,i)=>{
   if(digits[i].textContent!==label)digits[i].textContent=label;
  });
  timer=setTimeout(tick,ms%1000||1000);
 }
 panel.querySelector('.jp-launch__close').addEventListener('click',close,{once:true});
 window.addEventListener('pageshow',tick);document.addEventListener('visibilitychange',tick);tick();
}
