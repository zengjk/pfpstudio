import assert from 'node:assert/strict';
import test from 'node:test';
import { contractAlpha } from '../src/render/morphology.ts';

test('fast mask contraction matches the minimum across a square neighborhood', () => {
  for (const [width, height] of [[1, 1], [1, 9], [9, 1], [5, 11], [17, 19]]) {
    const original = Uint8ClampedArray.from({ length: width * height * 4 }, (_, index) => (index * 173 + index ** 2) % 256);
    for (const radius of [0, 1, 4, 20]) {
      const actual = original.slice();
      contractAlpha(actual, width, height, radius);
      const expected = original.slice();
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let alpha = 255;
          for (let v = Math.max(0, y - radius); v <= Math.min(height - 1, y + radius); v++) {
            for (let u = Math.max(0, x - radius); u <= Math.min(width - 1, x + radius); u++) {
              alpha = Math.min(alpha, original[(v * width + u) * 4 + 3]);
            }
          }
          expected[(y * width + x) * 4 + 3] = alpha;
        }
      }
      assert.deepEqual(actual, expected);
    }
  }
});
