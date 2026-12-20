// One bounded cache per Worker isolate and service binding. Only completed
// public data is reusable; never share promises, streams or request objects.
const sources = new WeakMap();
export function publicCache(env) {
  if (!env.API_BACKEND || env.SOURCE_FETCH) return {};
  let cache = sources.get(env.API_BACKEND);
  if (!cache) {
    cache = {};
    sources.set(env.API_BACKEND, cache);
  }
  return cache;
}

export function rememberImages(cache, byID, started) {
  if (!cache.images || started >= cache.images.started) {
    cache.images = {byID, started, expires: started + 30000};
  }
}

// Do not cache searches, arbitrary filter combinations or customer input.
// Tracking parameters do not affect the storefront rendering.
export function pageKey(url) {
  const clean = new URLSearchParams();
  for (const [k,v] of url.searchParams) {
    if (/^(utm_.*|fbclid|gclid)$/.test(k)) continue;
    if ((url.pathname === '/journal' && k === 'story') ||
        (url.pathname === '/product' && k === 'p')) clean.append(k,v);
    else return null;
  }
  return url.pathname + '?' + clean;
}

// Cache only the anonymous template, never the final response or its cookies.
// A release-specific URL prevents an old bundle reference surviving deploys.
export function edgeKey(url, key, version) {
  if (!version || !key || url.hostname !== 'japansterdam.com' || key.length > 300) return null;
  return new Request(url.origin + '/_public-template/' + version + '/' + encodeURIComponent(key));
}
export async function readTemplate(edge, request) {
  try {
    const response = await edge.match(request);
    if (response?.headers.get('X-JP-Template') === '1' &&
        Number(response.headers.get('X-JP-Expires')) > Date.now()) return await response.text();
  } catch {} // Edge storage is optional.
}
export async function saveTemplate(edge, request, html, expires) {
  const ttl = Math.floor((expires - Date.now()) / 1000);
  if (ttl < 1) return;
  try {
    await edge.put(request, new Response(html, {headers:{
      'X-JP-Template':'1', 'X-JP-Expires':String(expires), 'Cache-Control':'public, max-age='+ttl,
      'Content-Type':'text/plain; charset=utf-8'
    }}));
  } catch {} // A failed cache write must not interrupt a sale.
}
