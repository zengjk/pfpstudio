import assert from 'node:assert/strict';
import test from 'node:test';
import { blurAlpha, contractAlpha } from '../src/render/morphology.ts';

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

test('fallback blur spreads alpha symmetrically even to transparent pixels', () => {
  const image = new Uint8ClampedArray(5 * 5 * 4);
  image[(2 * 5 + 2) * 4 + 3] = 255;
  blurAlpha(image, 5, 5, 1);
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 5; x++) {
      const alpha = image[(y * 5 + x) * 4 + 3];
      assert.equal(alpha, x === 0 || x === 4 || y === 0 || y === 4 ? 0 : 28);
    }
  }
});

test('fallback blur preserves RGB and uses transparent borders on non-square masks', () => {
  const width = 7;
  const height = 3;
  const source = Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => i * 67 % 256);
  for (const radius of [1, 4, 8]) {
    const expected = source.slice();
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        for (let v = Math.max(0, y - radius); v <= Math.min(height - 1, y + radius); v++) {
          for (let u = Math.max(0, x - radius); u <= Math.min(width - 1, x + radius); u++) {
            sum += source[(v * width + u) * 4 + 3];
          }
        }
        expected[(y * width + x) * 4 + 3] = sum / (2 * radius + 1) ** 2;
      }
    }
    const blurred = source.slice();
    blurAlpha(blurred, width, height, radius);
    assert.deepEqual(blurred, expected);
  }
});
