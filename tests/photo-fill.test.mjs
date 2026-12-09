import assert from 'node:assert/strict';
import test from 'node:test';
import { sunsetPop } from '../src/render/document.ts';
import { blurSampleSize, photoFillLayout } from '../src/render/photo-fill.ts';

test('background photo covers a circle on a non-square canvas and keeps normalized positioning', () => {
  const shape = {
    ...sunsetPop.background, shape: 'circle', width: .5, height: .75, x: .4, y: .6, rotation: 90,
    fill: { type: 'photo', x: .1, y: -.2, scale: 1, blur: .01 },
  };
  assert.deepEqual(photoFillLayout(shape, 400, 200, 100, 200), {
    centerX: 160, centerY: 120, rotation: Math.PI / 2, x: -40, y: -120, width: 100, height: 200, blur: 2,
  });
});

test('background blur fallback uses a bounded sample size', () => {
  assert.deepEqual(blurSampleSize(800, 400, 10), { width: 40, height: 20 });
  assert.deepEqual(blurSampleSize(10_000, 0.01, .1), { width: 2048, height: 1 });
});
