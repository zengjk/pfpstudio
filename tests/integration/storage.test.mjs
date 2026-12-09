import assert from 'node:assert/strict';
import test from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import { sunsetPop } from '../../src/render/document.ts';
import { readProject, writeProject } from '../../src/storage.ts';

const refinement = { feather: .01, contraction: 0, strokes: [] };

test('autosave restores the latest settings and independent asset bytes', async context => {
  const previous = globalThis.indexedDB;
  globalThis.indexedDB = new IDBFactory();
  context.after(() => {
    if (previous === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = previous;
  });
  assert.equal(await readProject(), undefined);
  const initial = {
    version: 1,
    design: sunsetPop,
    refinement,
    original: new Blob(['portrait'], { type: 'image/jpeg' }),
    matte: new Blob(['matte'], { type: 'image/png' }),
    background: new Blob(['background'], { type: 'image/webp' }),
  };
  await writeProject(initial, new AbortController().signal);
  const updated = { ...initial, design: { ...sunsetPop, name: 'Changed palette' }, refinement: { ...refinement, feather: .02 } };
  await writeProject(updated, new AbortController().signal);
  const restored = await readProject();
  assert.deepEqual(restored.design, updated.design);
  assert.deepEqual(restored.refinement, updated.refinement);
  assert.equal(await restored.original.text(), 'portrait');
  assert.equal(await restored.matte.text(), 'matte');
  assert.equal(await restored.background.text(), 'background');
  assert.equal(restored.background.type, 'image/webp');

  const canceled = new AbortController();
  canceled.abort();
  await assert.rejects(writeProject(initial, canceled.signal), { name: 'AbortError' });
  assert.equal((await readProject()).design.name, 'Changed palette');
});
