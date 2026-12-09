import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';

const source = 'https://raw.githubusercontent.com/scikit-image/scikit-image/v0.25.2/skimage/data/astronaut.png';
const expected = '88431cd9653ccd539741b555fb0a46b61558b301d4110412b5bc28b5e3ea6cb5';
const directory = new URL('../tests/fixtures/downloaded/', import.meta.url);
const target = new URL('astronaut.png', directory);
const existing = await readFile(target).catch(error => {
  if (error.code !== 'ENOENT') throw error;
});
if (existing && createHash('sha256').update(existing).digest('hex') === expected) {
  console.log('Verified the cached public-domain portrait fixture.');
  process.exit(0);
}
const response = await fetch(source);
if (!response.ok) throw new Error(`Fixture download returned HTTP ${response.status}`);
const bytes = Buffer.from(await response.arrayBuffer());
if (createHash('sha256').update(bytes).digest('hex') !== expected) {
  throw new Error('Test portrait SHA-256 does not match the scikit-image data registry.');
}
await mkdir(directory, { recursive: true });
const temporary = new URL(`astronaut.png.${process.pid}.partial`, directory);
await writeFile(temporary, bytes);
await rename(temporary, target);
console.log('Verified the public-domain portrait fixture in tests/fixtures/downloaded/.');
