// One Substack list; Supascribe supplies the custom form, with the official embed as fallback.
const DEFAULT='https://japansterdam.substack.com';
export function substackEmbedURL(value=DEFAULT){
 try{
  const u=new URL(value);
  if(u.protocol!=='https:'||!u.hostname.endsWith('.substack.com')||u.username||u.password||u.port)return DEFAULT+'/embed';
  return u.origin+'/embed';
 }catch{return DEFAULT+'/embed';}
}
export function officialNewsletterHTML(value){
 return `<iframe class="newsletter-embed" src="${substackEmbedURL(value)}" title="Subscribe to the Japansterdam newsletter" width="480" height="380" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-forms allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe>`;
}

export const NEWSLETTER_LOADER = 'https://js.supascribe.com/v1/loader/xmNTKJVTuzZ9zjdg1YW21Ndf3u53.js';
export function newsletterEmbedHTML(value, custom = true){
 if(!custom)return officialNewsletterHTML(value);
 return `<div class="newsletter-signup" data-newsletter-signup><div data-supascribe-embed-id="932458690987" data-supascribe-subscribe></div><details class="newsletter-fallback"><summary>Sign up for the newsletter</summary>${officialNewsletterHTML(value)}</details></div>`;
}
// Mount only near the footer. Keep the working fallback if a blocker or network error stops the vendor.
export function initNewsletter(root = document){
 const signup=root.querySelector('[data-newsletter-signup]');
 if(!signup || signup.dataset.initialized)return;
 signup.dataset.initialized='true';
 const ready=()=>{
  const form=signup.querySelector('form');
  if(!form)return;
  signup.classList.add('is-ready');
  signup.querySelector('.newsletter-fallback').hidden=true;
  signup.querySelectorAll('.success,.error').forEach(el=>{el.setAttribute('role','status');el.setAttribute('aria-live','polite');});
 };
 const changes=new MutationObserver(ready);
 changes.observe(signup,{childList:true,subtree:true});
 const load=()=>{
  if(document.querySelector('script[data-newsletter-loader]')){ready();return;}
  const script=document.createElement('script');
  script.src=NEWSLETTER_LOADER;script.async=true;script.dataset.newsletterLoader='true';
  script.addEventListener('load',ready,{once:true});
  document.head.append(script);
 };
 if(!('IntersectionObserver' in window)){load();return;}
 const visibility=new IntersectionObserver(entries=>{
  if(entries.some(entry=>entry.isIntersecting)){visibility.disconnect();load();}
 },{rootMargin:'300px'});
 visibility.observe(signup);
}
