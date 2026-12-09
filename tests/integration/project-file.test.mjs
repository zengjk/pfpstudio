import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { zipSync } from 'fflate';
import { packProject, unpackProject } from '../../src/project-file.ts';
import { sunsetPop } from '../../src/render/document.ts';

const icon = await readFile(new URL('../../public/icon-180.png', import.meta.url));
const asset = new Blob([icon], { type: 'image/png' });
const refinement = {
  base: 'empty',
  feather: .005,
  contraction: .01,
  strokes: [{ mode: 'restore', radius: .015, softness: .25, points: [{ x: .4, y: .45 }, { x: .52, y: .57 }] }],
};

test('portable project round-trips editable settings, original bytes and the base matte', async () => {
  const initial = { version: 1, design: sunsetPop, refinement, original: asset, matte: asset, background: asset };
  const archive = await packProject(initial);
  const restored = await unpackProject(archive);
  assert.deepEqual(restored.design, sunsetPop);
  assert.deepEqual(restored.refinement, refinement);
  assert.equal(restored.original.type, 'image/png');
  assert.equal(restored.matte.type, 'image/png');
  assert.equal(restored.background.type, 'image/png');
  assert.deepEqual(Buffer.from(await restored.original.arrayBuffer()), icon);
  assert.deepEqual(Buffer.from(await restored.matte.arrayBuffer()), icon);
  assert.deepEqual(Buffer.from(await restored.background.arrayBuffer()), icon);
});

test('bad project data is rejected instead of opening with invalid settings', async () => {
  await assert.rejects(packProject({
    version: 1,
    design: { ...sunsetPop, aspectRatio: 0 },
    refinement,
  }), /cannot be saved/);
  const bogus = zipSync({ 'project.json': new TextEncoder().encode('{"version":1,"design":{}}') });
  await assert.rejects(unpackProject(new Blob([bogus])), /Unsupported/);
  await assert.rejects(unpackProject(new Blob([zipSync({ 'other.json': new Uint8Array() })])), /missing project.json/);
});
