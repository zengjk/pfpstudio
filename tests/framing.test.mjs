import assert from 'node:assert/strict';
import test from 'node:test';
import { alphaBounds, fitPortrait } from '../src/render/framing.ts';
import { sunsetPop } from '../src/render/document.ts';

test('framing ignores near-transparent pixels and rejects an empty mask', () => {
  const data = new Uint8ClampedArray(5 * 4 * 4);
  data[3] = 9;
  assert.equal(alphaBounds({ width: 5, height: 4, data }), undefined);
  data[(5 + 2) * 4 + 3] = 240;
  data[(2 * 5 + 3) * 4 + 3] = 110;
  assert.deepEqual(alphaBounds({ width: 5, height: 4, data }), { left: .4, right: .8, top: .25, bottom: .75 });
});

test('framing centers visible portrait pixels on a rotated and non-square design', () => {
  const bounds = { left: .25, top: .25, right: .75, bottom: .5 };
  const result = fitPortrait(bounds, { ...sunsetPop.subject, rotation: 90 }, 2, 100, 200);
  assert.equal(result.scale, 3.36);
  assert(Math.abs(result.x - .29) < 1e-10);
  assert(Math.abs(result.y - .5) < 1e-10);
});
