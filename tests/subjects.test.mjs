import assert from 'node:assert/strict';
import test from 'node:test';
import { selectSubject } from '../src/render/subjects.ts';

function image(alphas, width) {
  return { width, height: alphas.length / width, data: Uint8ClampedArray.from(alphas.flatMap(alpha => [255, 255, 255, alpha])) };
}

test('a selected component keeps nearby soft alpha and removes other components', () => {
  const matte = image([220, 11, 0, 240, 8, 0, 0, 180], 4);
  assert(selectSubject(matte, { x: .1, y: .2 }));
  assert.deepEqual([...matte.data.filter((_, index) => index % 4 === 3)], [220, 11, 0, 0, 8, 0, 0, 0]);
});

test('clicking empty space preserves the entire matte', () => {
  const matte = image([255, 0, 255], 3);
  const before = matte.data.slice();
  assert.equal(selectSubject(matte, { x: .5, y: .5 }), false);
  assert.deepEqual(matte.data, before);
});
