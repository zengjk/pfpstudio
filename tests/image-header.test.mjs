import assert from 'node:assert/strict';
import test from 'node:test';
import { imageDimensions } from '../src/image-header.ts';

const blob = bytes => new Blob([new Uint8Array(bytes)]);

test('reads dimensions from PNG and progressive JPEG before decoding', async () => {
  const png = blob([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 4, 0, 0, 0, 2, 0]);
  const jpeg = blob([255, 216, 255, 225, 0, 4, 0, 0, 255, 194, 0, 8, 8, 2, 0, 4, 0, 3]);
  for (const image of [png, jpeg]) {
    assert.deepEqual(await imageDimensions(image), { width: 1024, height: 512 });
  }
});

test('reads WebP extended, lossy, and lossless dimensions', async () => {
  const riff = [82, 73, 70, 70, 22, 0, 0, 0, 87, 69, 66, 80];
  const extended = [...riff, 86, 80, 56, 88, 10, 0, 0, 0, 0, 0, 0, 0, 23, 0, 0, 15, 0, 0];
  const lossy = [...riff, 86, 80, 56, 32, 10, 0, 0, 0, 0, 0, 0, 157, 1, 42, 24, 0, 16, 0];
  const packed = 23 | (15 << 14);
  const lossless = [...riff, 86, 80, 56, 76, 5, 0, 0, 0, 47, packed & 255, (packed >> 8) & 255, (packed >> 16) & 255, 0];
  for (const image of [extended, lossy, lossless]) {
    assert.deepEqual(await imageDimensions(blob(image)), { width: 24, height: 16 });
  }
});

test('rejects truncated frames and unrelated data', async () => {
  await assert.rejects(imageDimensions(blob([255, 216, 255, 194, 0, 8])), /header/);
  await assert.rejects(imageDimensions(blob([1, 2, 3])), /JPEG, PNG or WebP/);
});
