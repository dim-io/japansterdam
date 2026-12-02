import {createProductImageRoutes, parseProductImageURL} from '../../js/product-images.js';
import {imageVariant} from '../../js/responsive-images.js';
const API = 'https://japansterdam-api.sam-jesse.workers.dev';
const fail = status => new Response(status === 404 ? 'Image not found' : 'Images temporarily unavailable', {status, headers: {'Cache-Control':'no-store','X-Robots-Tag':'noindex'}});
export async function serveProductImage(request, env) {
  const url = new URL(request.url), parsed = parseProductImageURL('https://japansterdam.com' + url.pathname);
  if (!parsed) return fail(404);
  const source = env.SOURCE_FETCH || (env.API_BACKEND ? env.API_BACKEND.fetch.bind(env.API_BACKEND) : fetch);
  try {
    // Only the product catalogue is needed; do not load checkout/content for every image.
    const result = await source(API + '/public/products', {signal:AbortSignal.timeout(5000), headers:{Accept:'application/json'}});
    if (!result.ok) return fail(503);
    const products = await result.json();
    if (!Array.isArray(products)) return fail(503);
    const item = createProductImageRoutes(products).byID.get(parsed.id);
    if (!item) return fail(404);
    const canonical = parsed.width ? item.path.replace(/\.[^.]+$/, '-' + parsed.width + '.webp') : item.path;
    if (parsed.path !== canonical) return new Response(null, {status:301, headers:{Location:canonical,'Cache-Control':'public, max-age=300'}});
    let image;
    if (parsed.width) {
      const variant = imageVariant(item.source, parsed.width);
      image = await env.ASSETS.fetch(new Request(url.origin + variant, {method:request.method}));
      // A just-uploaded image may not have build variants yet. Keep the public,
      // descriptive original URL and its actual file extension as the fallback.
      if (image.status === 404) return new Response(null, {status:302, headers:{Location:item.path,'Cache-Control':'public, max-age=60'}});
    } else {
      const original = new URL(item.source);
      const headers = new Headers();
      for (const key of ['If-None-Match','If-Modified-Since','Range']) if (request.headers.has(key)) headers.set(key,request.headers.get(key));
      const options = {method:request.method, headers, signal:AbortSignal.timeout(10000)};
      image = original.origin === API ? await source(item.source, options) : await env.ASSETS.fetch(new Request(url.origin + original.pathname, options));
    }
    if (![200,206,304].includes(image.status)) return fail(image.status === 404 ? 404 : 503);
    if (image.status !== 304 && !/^image\//i.test(image.headers.get('Content-Type') || '')) return fail(503);
    const out = new Response(request.method === 'HEAD' ? null : image.body, image);
    out.headers.set('Cache-Control','public, max-age=3600');
    if (!['japansterdam.com','www.japansterdam.com'].includes(url.hostname)) out.headers.set('X-Robots-Tag','noindex, nofollow');
    return out;
  } catch { return fail(503); }
}
