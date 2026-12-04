const photoKey = (url) => new URL(url, 'https://japansterdam.com/').href;

// Copy references and framing, leaving both products' existing data untouched.
export function copyProductPhotos(target, source) {
  const images = [...(target.images || [])];
  const imageFrames = (target.imageFrames || []).map((frame) => ({ ...frame }));
  const seen = new Set(images.map(photoKey));
  let added = 0;
  for (const url of source.images || []) {
    const key = photoKey(url);
    if (seen.has(key)) continue;
    seen.add(key);
    images.push(url);
    const frame = source.imageFrames?.find((item) => photoKey(item.url) === key);
    if (frame) imageFrames.push({ ...frame, url });
    added++;
  }
  return { images, imageFrames, added };
}

export function reorderProductPhotos(images, text) {
  const parts = text.trim() ? text.trim().split(/[\s,]+/) : [];
  const order = parts.map(Number);
  if (parts.some((part) => !/^\d+$/.test(part)) || order.length !== images.length ||
      new Set(order).size !== images.length || order.some((n) => n < 1 || n > images.length)) {
    throw new Error(`Enter every photo number from 1 to ${images.length} exactly once, separated by commas or spaces.`);
  }
  return order.map((n) => images[n - 1]);
}
