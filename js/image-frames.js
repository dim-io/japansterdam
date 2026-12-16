// Frames belong to image URLs, so changing photo order preserves the crop.
export function imageRotation(product, url) {
  const rotation = product.imageFrames?.find((f) => f.url === url)?.rotation;
  return [90, 180, 270].includes(rotation) ? rotation : 0;
}
export function imageFrameStyle(product, url) {
  // Keep the entire Evisu model visible in both 4:5 views.
  if (/(?:-photo-304d355a00026bee|\/278428dd-1dd7-41ed-a955-3b9b1e120a6a)\.jpg(?:\?|$)/.test(url)) return 'object-fit:contain;object-position:center;background:var(--stone)';
  const frame = product.imageFrames?.find((f) => f.url === url);
  const coordinate = (v) => Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 50;
  const rotation = imageRotation(product, url);
  // Swap the image box before quarter turns, preserving the 4:5 frame without stretching.
  const turn = rotation % 180 ? ';position:absolute;width:125%;height:80%;max-width:none;left:-12.5%;top:10%' : '';
  return `object-fit:${frame?.fit === 'contain' ? 'contain' : 'cover'};object-position:${coordinate(frame?.x)}% ${coordinate(frame?.y)}%` + turn + (rotation ? `;transform:rotate(${rotation}deg)` : '');
}
