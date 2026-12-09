import assert from 'node:assert/strict';
import test from 'node:test';
import { transformPose } from '../src/gesture.ts';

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
