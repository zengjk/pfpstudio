import assert from 'node:assert/strict';
import test from 'node:test';
import { imageDimensions } from '../src/image-header.ts';

const blob = bytes => new Blob([new Uint8Array(bytes)]);

test('reads dimensions from PNG and progressive JPEG before decoding', async () => {
  const png = blob([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 4, 0, 0, 0, 2, 0]);
  const jpeg = blob([255, 216, 255, 225, 0, 4, 0, 0, 255, 194, 0, 8, 8, 2, 0, 4, 0, 3]);
  for (const image of [png, jpeg]) {
    assert.deepEqual(await imageDimensions(image), { width: 1024, height: 512 });
  }
});

test('reads WebP extended, lossy, and lossless dimensions', async () => {
  const riff = [82, 73, 70, 70, 22, 0, 0, 0, 87, 69, 66, 80];
  const extended = [...riff, 86, 80, 56, 88, 10, 0, 0, 0, 0, 0, 0, 0, 23, 0, 0, 15, 0, 0];
  const lossy = [...riff, 86, 80, 56, 32, 10, 0, 0, 0, 0, 0, 0, 157, 1, 42, 24, 0, 16, 0];
  const packed = 23 | (15 << 14);
  const lossless = [...riff, 86, 80, 56, 76, 5, 0, 0, 0, 47, packed & 255, (packed >> 8) & 255, (packed >> 16) & 255, 0];
  for (const image of [extended, lossy, lossless]) {
    assert.deepEqual(await imageDimensions(blob(image)), { width: 24, height: 16 });
  }
});

test('rejects truncated frames and unrelated data', async () => {
  await assert.rejects(imageDimensions(blob([255, 216, 255, 194, 0, 8])), /header/);
  await assert.rejects(imageDimensions(blob([1, 2, 3])), /JPEG, PNG or WebP/);
});

test('reads HEIC dimensions from ISO media property boxes', async () => {
  function box(name, contents) {
    const header = Buffer.alloc(8);
    header.writeUInt32BE(8 + contents.length);
    header.write(name, 4, 'ascii');
    return Buffer.concat([header, contents]);
  }
  const ftyp = box('ftyp', Buffer.from('mif1\0\0\0\0heic', 'ascii'));
  const extents = Buffer.alloc(12);
  extents.writeUInt32BE(4032, 4);
  extents.writeUInt32BE(3024, 8);
  const meta = box('meta', Buffer.concat([Buffer.alloc(4), box('iprp', box('ipco', box('ispe', extents)))]));
  assert.deepEqual(await imageDimensions(new Blob([ftyp, meta])), { width: 4032, height: 3024, format: 'heic' });
  const avif = box('ftyp', Buffer.from('avif\0\0\0\0mif1', 'ascii'));
  await assert.rejects(imageDimensions(new Blob([avif, meta])), /JPEG, PNG or WebP/);
});
