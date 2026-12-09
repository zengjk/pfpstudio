import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, posix } from 'node:path';
import faceModel from '../src/matting/face-model.json' with { type: 'json' };
import manifest from '../src/matting/model.json' with { type: 'json' };

async function files(root, directory) {
  const entries = await readdir(join(root, directory), { withFileTypes: true });
  return (await Promise.all(entries.map(entry => {
    const path = posix.join(directory, entry.name);
    return entry.isDirectory() ? files(root, path) : path;
  }))).flat();
}

export async function buildOffline(root = 'dist') {
  const all = (await files(root, '')).filter(name => name !== 'sw.js').sort();
  const shell = all.filter(name => !name.endsWith('.onnx') && !name.endsWith('.wasm'));
  const hash = createHash('sha256');
  for (const filename of all) {
    hash.update(filename);
    const bytes = await readFile(join(root, filename));
    const model = [manifest, manifest.quantized, faceModel].find(entry => filename === `models/${entry.filename}`);
    if (model && createHash('sha256').update(bytes).digest('hex') !== model.sha256) {
      throw new Error(`Integrity check failed for ${model.filename}. Reinstall the model before building.`);
    }
    hash.update(bytes);
  }
  const version = hash.digest('hex').slice(0, 20);

  await writeFile(join(root, 'sw.js'), `
const prefix = 'pfp-studio:' + self.registration.scope + ':';
const version = prefix + ${JSON.stringify(version)};
const shell = ${JSON.stringify(shell.map(name => './' + name))};
const shellUrls = new Set(shell.map(name => new URL(name, self.registration.scope).href));
const resources = new Set(${JSON.stringify(all)}.map(name => new URL(name, self.registration.scope).href));
const index = new URL('index.html', self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(shell)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== version).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (!resources.has(request.url) && request.mode !== 'navigate') return;
  event.respondWith((async () => {
    const cache = await caches.open(version);
    if (request.mode === 'navigate') return (await cache.match(index)) ?? fetch(request);
    const cached = await cache.match(request);
    if (cached) return cached;
    // The static shell is built once per release, irrespective of an Origin header.
    // Module/style requests can carry a different Origin header from the install-time prefetch.
    if (shellUrls.has(request.url)) {
      const shellEntry = await cache.match(request, { ignoreVary: true });
      if (shellEntry?.headers.get('vary')?.trim().toLowerCase() === 'origin') return shellEntry;
    }
    const response = await fetch(request);
    if (response.ok && response.status === 200) await cache.put(request, response.clone()).catch(() => {});
    return response;
  })());
});
`);
}

if (import.meta.main) await buildOffline();
