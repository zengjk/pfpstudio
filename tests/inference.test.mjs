import assert from 'node:assert/strict';
import test from 'node:test';
import { inferMatte } from '../src/matting/inference.ts';

test('inference copies its matte before disposing the model output', async () => {
  const input = { disposed: false, dispose() { this.disposed = true; } };
  const output = { dims: [1, 1, 1, 2], data: new Float32Array([.25, .75]), dispose() { this.data.fill(0); } };
  const session = {
    inputNames: ['photo'],
    outputNames: ['matte'],
    async run(values) {
      assert.equal(values.photo, input);
      return { matte: output };
    },
  };
  const matte = await inferMatte(session, input);
  assert.deepEqual(matte, { width: 2, height: 1, alpha: new Float32Array([.25, .75]) });
  assert(input.disposed);
  assert.deepEqual([...output.data], [0, 0]);
});

test('inference disposes inputs and outputs when result validation fails', async () => {
  const input = { disposed: false, dispose() { this.disposed = true; } };
  const output = { dims: [1, 1, 1, 2, 1], disposed: false, dispose() { this.disposed = true; } };
  await assert.rejects(inferMatte({
    inputNames: ['photo'], outputNames: ['matte'], async run() { return { matte: output }; },
  }, input), /Unexpected MODNet output shape/);
  assert(input.disposed && output.disposed);
});
