import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreMatte } from './matte-metrics.mjs';

test('reports alpha error, binary overlap and soft-edge error separately', () => {
  const alpha = Uint8Array.of(0, 64, 192, 255);
  assert.deepEqual(scoreMatte(alpha, alpha), {
    meanAbsoluteAlphaError: 0, foregroundIoU: 1, referenceTransitionMeanError: 0,
  });
  const altered = scoreMatte(Uint8Array.of(0, 0, 255, 0), alpha);
  assert.equal(altered.foregroundIoU, .5);
  assert.equal(altered.meanAbsoluteAlphaError, (64 + 63 + 255) / (4 * 255));
  assert.equal(altered.referenceTransitionMeanError, (64 + 63) / (2 * 255));
});

test('allows an empty binary foreground and rejects incompatible dimensions', () => {
  const empty = Uint8Array.of(0, 0);
  assert.equal(scoreMatte(empty, empty).foregroundIoU, 1);
  assert.equal(scoreMatte(empty, empty).referenceTransitionMeanError, null);
  assert.throws(() => scoreMatte(empty, Uint8Array.of(0)), /matching/);
});
