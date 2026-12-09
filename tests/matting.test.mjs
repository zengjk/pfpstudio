import assert from 'node:assert/strict';
import test from 'node:test';
import { fitMattingInput, matteRGBA, normalizeRGB } from '../src/matting/pixels.ts';

test('preprocessing packs normalized RGB in planar channel order', () => {
  const result = normalizeRGB(new Uint8ClampedArray([0, 255, 0, 255, 255, 0, 255, 8]));
  assert.deepEqual([...result], [-1, 1, 1, -1, -1, 1]);
});

test('matting keeps fractional coverage and clamps out-of-range predictions', () => {
  const result = matteRGBA([-0.1, 0.5, 1.1]);
  assert.deepEqual([...result], [255, 255, 255, 0, 255, 255, 255, 128, 255, 255, 255, 255]);
});

test('square model input keeps portrait and landscape proportions', () => {
  assert.deepEqual(fitMattingInput(400, 800, 512), { x: 128, y: 0, width: 256, height: 512 });
  assert.deepEqual(fitMattingInput(800, 400, 512), { x: 0, y: 128, width: 512, height: 256 });
});
