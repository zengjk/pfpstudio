import assert from 'node:assert/strict';
import test from 'node:test';
import { applyDetail, neutralDetail } from '../src/render/detail.ts';

test('foreground detail preserves matte coverage and ignores transparent neighbor color', () => {
  const pixels = new Uint8ClampedArray([0, 0, 0, 0, 220, 100, 42, 91, 220, 100, 42, 254]);
  const expected = pixels.slice();
  applyDetail(pixels, 3, 1, { ...neutralDetail, blur: 1 });
  assert.deepEqual(pixels, expected);
});

test('blur reduces and sharpening increases local contrast', () => {
  const data = new Uint8ClampedArray([50, 50, 50, 255, 150, 150, 150, 255, 50, 50, 50, 255]);
  const blur = data.slice();
  const sharp = data.slice();
  applyDetail(blur, 3, 1, { ...neutralDetail, blur: 1 });
  applyDetail(sharp, 3, 1, { ...neutralDetail, sharpness: 1 });
  assert(blur[4] < data[4]);
  assert(sharp[4] > data[4]);
  assert.deepEqual([blur[3], blur[7], blur[11]], [255, 255, 255]);
});
