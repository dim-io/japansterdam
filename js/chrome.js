import { archiveMenuMinimum } from './archive.js';
import { shippingStrip } from './shipping.js';
import { searchFormHTML, searchStyles } from './product-search.js';
import { newsletterEmbedHTML } from './newsletter.js';
import { businessFooterHTML } from './business-details.js';
import { responsiveAttrs } from './responsive-images.js';
// Shared by the HTML generator and interactive layout; no browser or API dependency.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderChrome(page = 'index.html', siteData = {}) {
// Static defaults so the chrome renders at once; content.json refines them later (data-site hooks).
const site = {
  instagram: 'https://www.instagram.com/japansterdam_store/',
  grailed: 'https://www.grailed.com/Japansterdam',
  substack: 'https://japansterdam.substack.com/',
  ...siteData,
};

const ICON_INSTA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".8" fill="currentColor" stroke="none"/></svg>';
const ICON_BAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>';
const ICON_MENU = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 7h18M3 12h18M3 17h18"/></svg>';
const ICON_CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';

page = page.replace(/\.html$/, '');
const NAV = [['Shop', 'shop'], ['Journal', 'journal'], ['About', 'about'], ['Contact', 'contact']];
if(siteData.archiveCount>=archiveMenuMinimum) NAV.splice(1,0,['Archive','archive']);
const current = (href) => (page === href || (page === 'product' && href === 'shop') ? ' aria-current="page"' : '');
const navLinks = (cls = '') => NAV.map(([l, h]) => `<a href="${h}"${current(h)}>${l}</a>`).join('');

function headerHTML() {
  return searchStyles + `<a class="shipping-strip" href="shipping-returns">${shippingStrip}</a><div class="hdr">
  <div class="hdr__left">
    <button class="icon-btn hdr__burger" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="menu" data-open-menu>${ICON_MENU}</button>
    <nav class="hdr__nav" aria-label="Primary">${navLinks()}</nav>
  </div>
  <a class="hdr__logo" href="./" aria-label="Japansterdam — pre-owned &amp; archive pieces, home"><img src="assets/img/site/header-logo.png" alt="Japansterdam" width="702" height="104"><span class="hdr__tagline">pre-owned &amp; archive pieces</span></a>
  <div class="hdr__tools">
    <a class="icon-btn hdr__insta" href="${esc(site.instagram)}" data-site="instagram" target="_blank" rel="noopener" aria-label="Instagram">${ICON_INSTA}</a>
    <a class="icon-btn hdr__grailed" href="${esc(site.grailed)}" data-site="grailed" target="_blank" rel="noopener" aria-label="Shop Japansterdam on Grailed" title="Shop Japansterdam on Grailed"><img src="assets/icons/grailed.png" width="22" height="22" alt=""></a>
    <details class="hdr-search"><summary class="icon-btn" aria-label="Search the collection" title="Search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg></summary>${searchFormHTML('', 'header-search')}</details>
    <a class="icon-btn" href="/bag" aria-label="Open bag" data-open-bag>${ICON_BAG}<span class="bag-count" data-bag-count hidden>0</span></a>
  </div>
</div>`;
}

function footerHTML() {
  const ext = (key, label) => `<a class="ft-link" href="${esc(site[key])}" data-site="${key}" target="_blank" rel="noopener">${label}</a>`;
  return `<div class="ft">
  <div class="ft__top">
    <div class="ft__brand"><a href="./" aria-label="Japansterdam, home"><img src="assets/img/site/footer-logo.jpg"${responsiveAttrs('assets/img/site/footer-logo.jpg','260px')} alt="Japansterdam" width="1535" height="1024" loading="lazy"></a></div>
    <div class="ft__col"><h2>Help</h2><ul>
      <li><a class="ft-link" href="shipping-returns">Shipping &amp; Returns</a></li>
      <li><a class="ft-link" href="returns">Withdraw from an order</a></li>
      <li><a class="ft-link" href="size-guide">Size Guide</a></li>
      <li><a class="ft-link" href="faq">FAQs</a></li></ul></div>
    <div class="ft__col"><h2>Company</h2><ul>
      <li><a class="ft-link" href="/brands">Explore all brands</a></li>
      ${siteData.archiveCount>0?'<li><a class="ft-link" href="archive">The Archive</a></li>':''}
      <li><a class="ft-link" href="journal">Journal</a></li>
      <li><a class="ft-link" href="about">About</a></li>
      <li><a class="ft-link" href="contact">Contact</a></li>
      <li><a class="ft-link" href="privacy-policy">Privacy Policy</a></li></ul></div>
    <div class="ft__col"><h2>Follow</h2><ul>
      <li>${ext('instagram', 'Instagram')}</li>
      <li>${ext('grailed', 'Visit our Grailed shop ↗')}</li>
      <li>${ext('substack', 'Substack')}</li></ul></div>
  </div>
  <div class="ft__news" id="newsletter">
    <div class="ft__news-copy">
      <h2>Get the latest stories behind the pieces and new arrivals worth discovering straight to your inbox.</h2>
    </div>
    <div class="ft__news-action">
      ${newsletterEmbedHTML(site.substack, page !== 'checkout')}
      <small>Free newsletter. Unsubscribe anytime.</small>
    </div>
  </div>
  ${businessFooterHTML(site.business)}
</div>`;
}


return { headerHTML, footerHTML, navLinks, ICON_CLOSE, site };
}

// Keep static entry pages (including checkout and error pages) in sync before client scripts run.
export function syncChromeHTML(html, page, siteData) {
 const chrome=renderChrome(page,siteData);
 return html.replace(/(<header\b[^>]*id="site-header"[^>]*>)[\s\S]*?<\/header>/,(_,open)=>open+chrome.headerHTML()+'</header>')
  .replace(/(<footer\b[^>]*id="site-footer"[^>]*>)[\s\S]*?<\/footer>/,(_,open)=>open+chrome.footerHTML()+'</footer>');
}
