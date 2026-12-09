import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { imageDimensions } from '../src/image-header.ts';

test('web manifest and Apple touch icon point to PNGs of the advertised dimensions', async () => {
  const directory = new URL('../public/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', directory), 'utf8'));
  for (const size of [192, 512]) {
    const icon = manifest.icons.find(icon => icon.sizes === `${size}x${size}` && icon.type === 'image/png');
    assert(icon);
    const png = await readFile(new URL(icon.src, directory));
    assert.deepEqual(await imageDimensions(new Blob([png])), { width: size, height: size });
  }
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const touch = html.match(/rel="apple-touch-icon" href="([^"]+)"/)?.[1];
  assert(touch);
  const png = await readFile(new URL(touch, directory));
  assert.deepEqual(await imageDimensions(new Blob([png])), { width: 180, height: 180 });
});
