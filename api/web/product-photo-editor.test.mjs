import test from 'node:test';
import assert from 'node:assert/strict';
import { copyProductPhotos, reorderProductPhotos } from '../../admin/product-photos.js';

test('copying a gallery keeps both products intact, skips duplicates and retains framing', () => {
  const target = { images: ['assets/cover.jpg'], imageFrames: [{ url: 'assets/cover.jpg', fit: 'contain' }] };
  const source = { images: ['https://japansterdam.com/assets/cover.jpg', 'assets/pants.jpg', 'assets/pants.jpg'], imageFrames: [{ url: 'assets/pants.jpg', rotation: 90, fit: 'contain', x: 20, y: 30 }] };
  const before = structuredClone({ target, source });
  const copied = copyProductPhotos(target, source);
  assert.equal(copied.added, 1);
  assert.deepEqual(copied.images, ['assets/cover.jpg', 'assets/pants.jpg']);
  assert.deepEqual(copied.imageFrames, [...target.imageFrames, ...source.imageFrames]);
  copied.imageFrames[1].rotation = 180;
  assert.deepEqual({ target, source }, before);
  assert.equal(copyProductPhotos(copied, source).added, 0);
});

test('reordering retains every photo exactly once and changes no source data', () => {
  const images = ['cover', 'shirt', 'pants'];
  assert.deepEqual(reorderProductPhotos(images, '1, 3\n2'), ['cover', 'pants', 'shirt']);
  assert.deepEqual(reorderProductPhotos(images, '3 1 2'), ['pants', 'cover', 'shirt']);
  assert.deepEqual(images, ['cover', 'shirt', 'pants']);
  for (const invalid of ['', '1,2', '1,1,3', '0,1,2', '1,2,4', '1,2,3,4', '1,2,3.0', '1,x,3']) {
    assert.throws(() => reorderProductPhotos(images, invalid), /exactly once/);
  }
});
