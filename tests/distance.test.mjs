import assert from 'node:assert/strict';
import test from 'node:test';
import { paintOutline, silhouetteDistances } from '../src/render/distance.ts';

test('distance field matches exact Euclidean distances to the closest silhouette pixel', () => {
  const width = 11;
  const height = 9;
  const data = new Uint8ClampedArray(width * height * 4);
  const seeds = [[0, 1], [7, 4], [3, 8], [10, 2]];
  for (const [x, y] of seeds) data[(y * width + x) * 4 + 3] = 255;
  const distances = silhouetteDistances({ width, height, data });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      assert.equal(distances[y * width + x], Math.min(...seeds.map(([u, v]) => (x - u) ** 2 + (y - v) ** 2)));
    }
  }
});

test('outline remains solid inside a wide radius and antialiased at its edge', () => {
  const data = new Uint8ClampedArray(7 * 4);
  data[3] = 255;
  data[27] = 42;
  const image = { width: 7, height: 1, data };
  const output = new Uint8ClampedArray(data.length);
  paintOutline(output, image, silhouetteDistances(image), 3);
  assert.deepEqual([3, 7, 11, 15, 19, 23, 27].map(i => output[i]), [255, 255, 255, 128, 0, 0, 42]);
});

test('a single-row silhouette finds seeds in both directions and handles an empty mask', () => {
  const image = { width: 7, height: 1, data: new Uint8ClampedArray(7 * 4) };
  image.data[3] = 127;
  const output = new Uint8ClampedArray(image.data.length);
  paintOutline(output, image, silhouetteDistances(image), 5);
  assert.deepEqual(output, image.data);
  image.data[2 * 4 + 3] = 128;
  image.data[5 * 4 + 3] = 255;
  assert.deepEqual([...silhouetteDistances(image)], [4, 1, 0, 1, 1, 0, 1]);
});
