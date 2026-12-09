import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

import { buildOffline } from '../scripts/build-offline.mjs';

test('production worker precaches its shell, caches WASM on demand and ignores unrelated requests', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'pfp-offline-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(join(directory, 'dist/assets'), { recursive: true });
  await writeFile(join(directory, 'dist/index.html'), '<title>PFP Studio</title>');
  await writeFile(join(directory, 'dist/assets/runtime.wasm'), 'test wasm bytes');
  await writeFile(join(directory, 'dist/assets/editor.js'), 'console.log("editor");');
  await writeFile(join(directory, 'dist/assets/non-origin-variant.css'), 'body {}');
  await buildOffline(join(directory, 'dist'));

  const scope = 'https://example.test/editor/';
  const handlers = new Map();
  const storage = new Map([
    ['pfp-studio:' + scope + ':old', new Map()],
    ['pfp-studio:https://example.test/other/:old', new Map()],
  ]);
  let online = true;
  let claimed = false;
  const scopeUrl = value => new URL(typeof value === 'string' ? value : value.url, scope).href;
  async function network(request) {
    assert(online, 'network should not be needed offline');
    const url = scopeUrl(request);
    const vary = url.endsWith('editor.js') ? 'Origin' : url.endsWith('.css') ? 'Accept-Language' : undefined;
    return new Response('fetched:' + url, vary ? { headers: { Vary: vary } } : undefined);
  }

  runInNewContext(await readFile(join(directory, 'dist/sw.js'), 'utf8'), {
    URL,
    self: {
      registration: { scope },
      clients: { async claim() { claimed = true; } },
      addEventListener(type, handler) { handlers.set(type, handler); },
    },
    fetch: network,
    caches: {
      async keys() { return [...storage.keys()]; },
      async delete(key) { return storage.delete(key); },
      async open(key) {
        const entries = storage.get(key) ?? new Map();
        storage.set(key, entries);
        return {
          async addAll(urls) {
            for (const url of urls) entries.set(scopeUrl(url), await network(url));
          },
          async match(request, { ignoreVary = false } = {}) {
            const response = entries.get(scopeUrl(request));
            const vary = response?.headers.get('vary');
            if (!ignoreVary && vary && request.headers?.has(vary)) return undefined;
            return response?.clone();
          },
          async put(request, response) { entries.set(scopeUrl(request), response); },
        };
      },
    },
  });
  const lifecycle = type => new Promise(resolve => handlers.get(type)({ waitUntil: resolve }));
  const request = (url, method = 'GET', mode = 'cors', headers) => {
    let response;
    handlers.get('fetch')({ request: { url, method, mode, headers }, respondWith(value) { response = value; } });
    return response;
  };

  await lifecycle('install');
  await lifecycle('activate');
  assert(claimed);
  assert(!storage.has('pfp-studio:' + scope + ':old'));
  assert(storage.has('pfp-studio:https://example.test/other/:old'));
  const active = [...storage.entries()].find(([key]) => key.startsWith('pfp-studio:' + scope))[1];
  assert(active.has(scope + 'assets/editor.js'));
  assert(!active.has(scope + 'assets/runtime.wasm'));
  assert.equal(await (await request(scope + 'assets/runtime.wasm')).text(), 'fetched:' + scope + 'assets/runtime.wasm');

  online = false;
  assert.equal(await (await request(scope, 'GET', 'navigate')).text(), 'fetched:' + scope + 'index.html');
  assert.equal(await (await request(scope + 'assets/runtime.wasm')).text(), 'fetched:' + scope + 'assets/runtime.wasm');
  assert.equal(await (await request(scope + 'assets/editor.js', 'GET', 'cors',
    new Headers({ Origin: 'https://example.test' }))).text(), 'fetched:' + scope + 'assets/editor.js');
  await assert.rejects(request(scope + 'assets/non-origin-variant.css', 'GET', 'cors',
    new Headers({ 'Accept-Language': 'fr' })), /network should not be needed offline/);
  assert.equal(request(scope + 'assets/editor.js', 'POST'), undefined);
  assert.equal(request('https://unrelated.test/portrait'), undefined);
  assert.equal(request(scope + 'unknown-photo.jpg'), undefined);
});
