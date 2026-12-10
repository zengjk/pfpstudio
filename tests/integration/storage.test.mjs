import assert from 'node:assert/strict';
import test from 'node:test';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { sunsetPop } from '../../src/render/document.ts';
import { readProject, writeProject } from '../../src/storage.ts';

const refinement = { feather: .01, contraction: 0, strokes: [] };

function freshStorage(context) {
  const previous = globalThis.indexedDB;
  globalThis.indexedDB = new IDBFactory();
  context.after(() => {
    if (previous === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = previous;
  });
}

const projectWithAssets = () => ({
  version: 1,
  design: sunsetPop,
  refinement,
  original: new Blob(['portrait'], { type: 'image/jpeg' }),
  matte: new Blob(['matte'], { type: 'image/png' }),
  background: new Blob(['background'], { type: 'image/webp' }),
});

test('autosave restores the latest settings and independent asset bytes', async context => {
  freshStorage(context);
  assert.equal(await readProject(), undefined);
  const initial = projectWithAssets();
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

test('autosave falls back to bytes when IndexedDB rejects Blob values', async context => {
  freshStorage(context);
  const put = IDBObjectStore.prototype.put;
  let failedBlobs = 0;
  let latestRecord;
  context.mock.method(IDBObjectStore.prototype, 'put', function (project, key) {
    if (key === 'active' && [project.original, project.matte, project.background].some(asset => asset instanceof Blob)) {
      failedBlobs++;
      throw new DOMException('Blob values are unavailable', 'UnknownError');
    }
    latestRecord = project;
    return put.call(this, project, key);
  });

  const initial = projectWithAssets();
  const { signal } = new AbortController();
  await writeProject(initial, signal);
  await writeProject({ ...initial, design: { ...sunsetPop, name: 'Updated offline' } }, signal);
  assert.equal(failedBlobs, 1);
  assert.ok(latestRecord.original.bytes instanceof ArrayBuffer);
  const restored = await readProject();
  assert.equal(restored.design.name, 'Updated offline');
  for (const key of ['original', 'matte', 'background']) {
    assert.ok(restored[key] instanceof Blob);
    assert.equal(restored[key].type, initial[key].type);
    assert.deepEqual(await restored[key].arrayBuffer(), await initial[key].arrayBuffer());
  }
});
