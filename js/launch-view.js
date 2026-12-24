export const launch=Date.parse('2027-01-02T10:00:00+01:00');
export function remaining(ms){
 const t=Math.ceil(Math.max(0,ms)/1000);
 return [Math.floor(t/86400),Math.floor(t/3600)%24,Math.floor(t/60)%60,t%60].map(n=>String(n).padStart(2,'0'));
}
export function launchHTML(now){
 const digits=remaining(launch-now);
 return `<section id="launch" class="jp-launch" aria-labelledby="launch-heading">
 <button class="jp-launch__close" aria-label="Close launch banner" type="button">×</button>
 <div class="jp-launch__inner">
  <div class="jp-launch__tag"><span class="jp-launch__stitches" aria-hidden="true"><i></i><i></i><i></i></span> Amsterdam &nbsp; / &nbsp; 10:00 CET</div>
  <h2 id="launch-heading">Japansterdam<br>goes live on <time datetime="2027-01-02T10:00:00+01:00">2 January 2027.</time></h2>
  <div class="jp-launch__clock" role="timer" aria-label="Time until opening" aria-live="off">
   ${['Days','Hours','Minutes','Seconds'].map((unit,i)=>'<div><b>'+digits[i]+'</b><span class="jp-launch__unit">'+unit+'</span></div>').join('')}
  </div>
  <p class="jp-launch__intro">Join the newsletter for first looks at new arrivals and the stories behind the pieces.</p>
  <div class="jp-launch__form"><div class="newsletter-loading" data-newsletter-loading><div class="custom-substack-widget" aria-hidden="true"><div class="csw-container"><div><input type="email" placeholder="Your email address" disabled tabindex="-1"></div><div><button type="button" disabled tabindex="-1">Subscribe</button></div></div></div><span class="sr-only" role="status">Loading newsletter form…</span></div></div>
  <small>Free via <a href="https://japansterdam.substack.com/subscribe" target="_blank" rel="noopener">Substack</a>. Unsubscribe anytime.</small>
  <a class="jp-launch__browse" href="/shop">Explore the collection &nbsp; →</a>
 </div></section>`;
}
export function renderLaunch(html,now){
 if(now>=launch)return html;
 return html.replace('<section class="hero" aria-label="Japansterdam">',()=>'<section class="hero jp-opening" aria-label="Japansterdam">'+launchHTML(now));
}
