import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planarBgr, primaryFace } from '../src/matting/face.ts';

test('YuNet preprocessing preserves unscaled BGR channel planes', () => {
  const rgba = new Uint8ClampedArray([12, 34, 56, 255, 78, 90, 123, 0]);
  assert.deepEqual([...planarBgr(rgba)], [56, 123, 34, 90, 12, 78]);
});

test('YuNet decoding selects the most confident face across strides', () => {
  const outputs = {
    cls_8: [.8], obj_8: [.8], bbox_8: [1, 1, 0, 0],
    cls_16: [0, .9], obj_16: [0, .9], bbox_16: [0, 0, 0, 0, .25, .75, 0, 0],
    cls_32: [1], obj_32: [.25], bbox_32: [.5, .5, 0, 0],
  };
  assert.deepEqual(primaryFace(name => outputs[name], 32), {
    left: .375, right: .875, top: .125, bottom: .625,
  });
});

test('YuNet decoding returns no face below the confidence threshold', () => {
  const outputs = { cls: [1], obj: [.25], bbox: [.5, .5, 0, 0] };
  assert.equal(primaryFace(name => outputs[name.split('_')[0]], 32), undefined);
});
