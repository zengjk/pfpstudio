import { sunsetPop } from '../src/render/document.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { adjustColor, applyPhotoFilter, clipCoverage, clipMaskKey, clippingPlane, mapDuotone, renderDimensions, tintAlpha } from '../src/render/pixels.ts';

test('the longer edge matches the export size', () => {
  assert.deepEqual(renderDimensions(2048, 2), { width: 2048, height: 1024 });
  assert.deepEqual(renderDimensions(1024, 0.5), { width: 512, height: 1024 });
  assert.deepEqual(renderDimensions(512, 1), { width: 512, height: 512 });
});

test('geometric and half-plane coverages form a union', () => {
  assert.equal(clipCoverage('top', 0, 1), 1);
  assert.equal(clipCoverage('top', 0, 0), 0);
  assert.equal(clipCoverage('top', 0.6, 0.4), 0.6);
  assert.equal(clipCoverage('bottom', 0, 0), 1);
  assert.equal(clipCoverage('bottom', 0, 1), 0);
  assert.equal(clipCoverage('full', 0.2, 1), 0.2);
  assert.equal(clipCoverage('free', 0, 0), 1);
});

test('duotone maps luminance and preserves soft alpha', () => {
  const pixels = new Uint8ClampedArray([0, 0, 0, 113, 255, 255, 255, 209, 128, 128, 128, 55]);
  mapDuotone(pixels, [20, 40, 60], [220, 240, 250], 1);
  assert.deepEqual([...pixels], [20, 40, 60, 113, 220, 240, 250, 209, 120, 140, 155, 55]);
});

test('grayscale preserves coverage and neutral controls preserve RGB', () => {
  const neutral = {
    exposure: 0, brightness: 0, contrast: 0, highlights: 0, shadows: 0,
    saturation: 0, temperature: 0, tint: 0, grayscale: 0, sepia: 0,
  };
  const pixel = new Uint8ClampedArray([255, 0, 0, 128]);
  adjustColor(pixel, neutral);
  assert.deepEqual([...pixel], [255, 0, 0, 128]);
  adjustColor(pixel, { ...neutral, grayscale: 1 });
  assert.deepEqual([...pixel], [54, 54, 54, 128]);
});

test('side and angled pop-outs use the same coverage union on non-square canvases', () => {
  const coverage = (mode, angle, x, y) => {
    const plane = clippingPlane(mode, .5, angle, 200, 100);
    const distance = plane.offset - plane.nx * x - plane.ny * y;
    return clipCoverage(mode, .2, Math.max(0, Math.min(1, distance)));
  };
  assert.equal(coverage('left', 0, 50, 95), 1);
  assert.equal(coverage('left', 0, 150, 5), .2);
  assert.equal(coverage('right', 0, 150, 95), 1);
  assert.equal(coverage('right', 0, 50, 5), .2);
  assert.equal(coverage('angle', 90, 15, 25), 1);
  assert.equal(coverage('angle', 90, 15, 75), .2);
  assert(Math.abs(coverage('angle', 45, 100, 50) - .5) < 1e-10);
});


test('clipping cache depends on geometry and resolution, not fill or portrait edits', () => {
  const original = clipMaskKey(sunsetPop, 512, 512);
  const edit = structuredClone(sunsetPop);
  edit.background.fill = { type: 'solid', color: '#a02131' };
  edit.subject.x = .6;
  edit.subject.outline.color = '#122345';
  assert.equal(clipMaskKey(edit, 512, 512), original);
  edit.background.x = .7;
  assert.notEqual(clipMaskKey(edit, 512, 512), original);
  assert.notEqual(clipMaskKey(sunsetPop, 512, 400), original);
  assert.notEqual(clipMaskKey({ ...sunsetPop, subject: { ...sunsetPop.subject, boundary: .7 } }, 512, 512), original);
});


test('silhouette tint leaves every alpha value unchanged', () => {
  const pixels = new Uint8ClampedArray([255, 255, 255, 0, 0, 0, 0, 123, 0, 200, 0, 255]);
  tintAlpha(pixels, '#816a17');
  assert.deepEqual([...pixels], [129, 106, 23, 0, 129, 106, 23, 123, 129, 106, 23, 255]);
});

test('black and white filter removes chroma and preserves alpha', () => {
  const pixels = new Uint8ClampedArray([200, 60, 100, 128, 0, 0, 0, 0]);
  applyPhotoFilter(pixels, 'Black & White');
  assert.equal(pixels[0], pixels[1]);
  assert.equal(pixels[1], pixels[2]);
  assert.equal(pixels[3], 128);
  assert.equal(pixels[7], 0);
});
