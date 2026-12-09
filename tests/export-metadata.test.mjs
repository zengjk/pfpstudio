import assert from 'node:assert/strict';
import test from 'node:test';
import { imagePayload } from '../src/render/export-metadata.ts';

const png = [137, 80, 78, 71, 13, 10, 26, 10];
function chunk(name) {
  return [0, 0, 0, 0, ...Buffer.from(name), 0, 0, 0, 0];
}

test('PNG retains pixel and transparency chunks and strips ancillary metadata', () => {
  const bytes = new Uint8Array([...png, ...chunk('IHDR'), ...chunk('eXIf'), ...chunk('pHYs'),
    ...chunk('tEXt'), ...chunk('tRNS'), ...chunk('IDAT'), ...chunk('IEND')]);
  const result = imagePayload(bytes, 'image/png').flatMap(part => [...part]);
  assert.deepEqual(result, [...png, ...chunk('IHDR'), ...chunk('tRNS'), ...chunk('IDAT'), ...chunk('IEND')]);
});

test('JPEG discards application metadata and comments and preserves scan data', () => {
  const image = [255, 216, 255, 219, 0, 3, 4, 255, 218, 0, 2, 3, 255, 0, 9, 255, 217];
  const metadata = [255, 225, 0, 3, 8, 255, 254, 0, 4, 2, 2];
  const bytes = new Uint8Array([...image.slice(0, 2), ...metadata, ...image.slice(2)]);
  assert.deepEqual(imagePayload(bytes, 'image/jpeg').flatMap(part => [...part]), image);
});
