import {newsletterEmbedHTML,initNewsletter} from './newsletter.js';
const launch=Date.parse('2027-01-02T10:00:00+01:00');
const hero=document.querySelector('.hero');
const footer=document.getElementById('site-footer');
if(hero && footer && Date.now()<launch) mount();

function mount(){
 const panel=document.createElement('section');
 panel.id='launch';
 panel.className='jp-launch';
 panel.setAttribute('aria-labelledby','launch-heading');
 panel.innerHTML=`
 <button class="jp-launch__close" aria-label="Close launch banner" type="button">×</button>
 <div class="jp-launch__inner">
  <div class="jp-launch__tag"><span class="jp-launch__stitches" aria-hidden="true"><i></i><i></i><i></i></span> Amsterdam &nbsp; / &nbsp; 10:00 CET</div>
  <h2 id="launch-heading">Japansterdam<br>goes live on <time datetime="2027-01-02T10:00:00+01:00">2 January 2027.</time></h2>
  <div class="jp-launch__clock" role="timer" aria-label="Time until opening" aria-live="off">
   ${['Days','Hours','Minutes','Seconds'].map(unit=>'<div><b>00</b><span class="jp-launch__unit">'+unit+'</span></div>').join('')}
  </div>
  <p class="jp-launch__intro">Join the newsletter for first looks at new arrivals and the stories behind the pieces.</p>
  <div class="jp-launch__form"></div>
  <small>Free via <a href="https://japansterdam.substack.com/subscribe" target="_blank" rel="noopener">Substack</a>. Unsubscribe anytime.</small>
  <a class="jp-launch__browse" href="/shop">Explore the collection &nbsp; →</a>
 </div>`;
 hero.prepend(panel);
 hero.classList.add('jp-opening');
 const form=panel.querySelector('.jp-launch__form');
 const signup=footer.querySelector('[data-newsletter-signup]');
 if(signup)form.append(signup);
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
  const t=Math.ceil(ms/1000);
  [Math.floor(t/86400),Math.floor(t/3600)%24,Math.floor(t/60)%60,t%60].forEach((value,i)=>{
   const label=String(value).padStart(2,'0');
   if(digits[i].textContent!==label)digits[i].textContent=label;
  });
  timer=setTimeout(tick,ms%1000||1000);
 }
 panel.querySelector('button').addEventListener('click',close,{once:true});
 window.addEventListener('pageshow',tick);document.addEventListener('visibilitychange',tick);tick();
}
