import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { installModelArtifact, modelDigest } from '../scripts/model-artifact.mjs';

test('an invalid artifact never replaces verified local weights', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'pfp-model-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const target = pathToFileURL(join(directory, 'model.onnx'));
  const expected = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  await installModelArtifact(Readable.from(['ab', 'c']), target, expected);
  assert.equal(await modelDigest(target), expected);
  await assert.rejects(installModelArtifact(Readable.from(['altered']), target, expected), /SHA-256/);
  assert.equal(await readFile(target, 'utf8'), 'abc');
  assert.deepEqual(await readdir(directory), ['model.onnx']);
});
