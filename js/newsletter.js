// Use Substack's supported iframe instead of collecting emails in a second list.
const DEFAULT='https://japansterdam.substack.com';
export function substackEmbedURL(value=DEFAULT){
 try{
  const u=new URL(value);
  if(u.protocol!=='https:'||!u.hostname.endsWith('.substack.com')||u.username||u.password||u.port)return DEFAULT+'/embed';
  return u.origin+'/embed';
 }catch{return DEFAULT+'/embed';}
}
export function newsletterEmbedHTML(value){
 return `<iframe class="newsletter-embed" src="${substackEmbedURL(value)}" title="Subscribe to the Japansterdam newsletter" width="480" height="380" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-forms allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe>`;
}
