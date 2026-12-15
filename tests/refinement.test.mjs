import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyRefinement, refinedAssets } from '../src/render/refinement.ts';

test('live brush dabs match a full replay through commit, cancellation and undo', t => {
  // Log each dab in painting order, including interpolated points between pointer events.
  const previous = globalThis.document;
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  globalThis.document = {
    createElement() {
      const canvas = { dabs: [] };
      canvas.getContext = () => ({
        canvas,
        drawImage(source) { canvas.dabs = source.dabs.slice(); },
        createRadialGradient() { return { addColorStop() {} }; },
        beginPath() {},
        arc(x, y, radius) { canvas.dabs.push([this.globalCompositeOperation, x, y, radius]); },
        fill() {},
      });
      return canvas;
    },
  };

  const assets = { width: 200, height: 100 };
  const base = { ...emptyRefinement, base: 'empty' };
  const first = { mode: 'restore', radius: .1, softness: .5, points: [{ x: .2, y: .3 }] };
  const next = { ...first, points: [...first.points, { x: .6, y: .4 }, { x: .8, y: .4 }] };
  const committed = { ...base, strokes: [next] };
  const initial = refinedAssets(assets, base).matte;
  const live = refinedAssets(assets, base, first).matte;
  assert.equal(live.dabs.length, 1);
  assert.equal(refinedAssets(assets, base, next).matte, live);
  const expected = refinedAssets({ ...assets }, committed).matte.dabs;
  assert.deepEqual(live.dabs, expected);
  assert.deepEqual(initial.dabs, []);

  assert.equal(refinedAssets(assets, committed).matte, live);
  const erase = { ...next, mode: 'erase' };
  const tentative = refinedAssets(assets, committed, erase).matte;
  assert.equal(tentative.dabs.at(-1)[0], 'destination-out');
  assert.deepEqual(refinedAssets(assets, committed).matte.dabs, expected);
  assert.deepEqual(refinedAssets(assets, base).matte.dabs, []);
  assert.deepEqual(refinedAssets(assets, committed).matte.dabs, expected);
});
