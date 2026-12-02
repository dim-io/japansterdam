# Product image SEO — 2 December 2026

Public product photographs now use same-domain descriptive filenames assembled
from the actual CMS brand and product name. A stable source ID distinguishes
photos without guessing that an editable image position is a front, model or
detail view. This covers both old template filenames and UUID-based uploads.

The CMS records, upload keys, admin photo ordering, crop/rotation settings and
original image URLs are preserved. The web Worker maps public URLs back to the
original bytes or existing responsive WebP files. New uploads work immediately;
missing WebP variants redirect to the descriptive original until the next build.
Renaming a product redirects an older descriptive alias to its current name;
reordering photos keeps each image's source ID. Private and unknown aliases fail
with real 404s; a catalogue outage returns 503 rather than stale metadata.

The main-domain and backend sitemaps include the image namespace and all public
product image URLs, plus published Journal covers. Hidden pieces and draft
stories stay excluded. Product HTML, structured data, sharing images, browser
snapshots and responsive sources use the same aliases. Larger image previews
are permitted on successful public HTML; preview hosts remain noindex.

SSR and hydrated galleries share accurate image alt text. The generic old
front/detail assumptions were removed because the CMS permits image reordering.
Product and Journal Twitter metadata are populated alongside Open Graph tags.

No filename change is a ranking guarantee. Google describes filenames as a light
signal and emphasizes useful page context and alt text. The image sitemap helps
Google discover image URLs; indexing timing remains controlled by Google.

References:
- https://developers.google.com/search/docs/appearance/google-images
- https://developers.google.com/search/docs/crawling-indexing/sitemaps/image-sitemaps

Checks: image alias/unit/HTTP/schema/sitemap regressions, existing web/checkout
and SEO suites, public asset build, and the repository's browser compatibility
suite. Live deployment is verified separately after the push.
