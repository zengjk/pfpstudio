import assert from 'node:assert/strict';
import test from 'node:test';
import { snapPosition, transformPose } from '../src/gesture.ts';

const pose = { x: .5, y: .5, scale: 1, rotation: 0 };

test('drag offsets are normalized independently across the canvas axes', () => {
  assert.deepEqual(transformPose(pose, [{ x: 1, y: 1 }], [{ x: 21, y: 11 }], 200, 100), {
    x: .6, y: .6, scale: 1, rotation: 0,
  });
});

test('pinch and twist keep the subject anchored to the moving gesture center', () => {
  assert.deepEqual(transformPose(pose, [{ x: 40, y: 50 }, { x: 60, y: 50 }],
    [{ x: 50, y: 20 }, { x: 50, y: 60 }], 100, 100), {
    x: .5, y: .4, scale: 2, rotation: 90,
  });
});

test('drags retain the same position range the inspector can display', () => {
  const start = [{ x: 0, y: 0 }];
  const finish = [{ x: -2000, y: 2000 }];
  assert.deepEqual(transformPose(pose, start, finish, 200, 100), { ...pose, x: -1, y: 2 });
});


test('snapping uses displayed pixels and shape bounds in a non-square canvas', () => {
  const shape = { shape: 'circle', width: .5, height: .5, rotation: 0, x: .4, y: .4 };
  const result = snapPosition({ ...pose, x: .27, y: .66 }, shape, 400, 200);
  assert.equal(result.pose.x, .275);
  assert.equal(result.pose.y, .65);
  assert.deepEqual(result.guides, { x: .275, y: .65 });
  const outsideTolerance = snapPosition({ ...pose, x: .255, y: .8 }, shape, 800, 200);
  assert.deepEqual(outsideTolerance.guides, { x: undefined, y: undefined });
});
