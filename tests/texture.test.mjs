import assert from 'node:assert/strict';
import test from 'node:test';
import { textureBlends, texturePixels } from '../src/render/texture.ts';

test('paper texture is deterministic and neutral at zero strength', () => {
  assert.deepEqual([...texturePixels(1, '#a05030', 0, 'multiply')], [160, 80, 48, 255]);
  for (const blend of textureBlends) {
    const first = texturePixels(8, '#a05030', .8, blend);
    assert.deepEqual(first, texturePixels(8, '#a05030', .8, blend));
    assert.notDeepEqual(first, texturePixels(8, '#a05030', 0, blend));
    assert(first.filter((_, index) => index % 4 === 3).every(value => value === 255));
  }
});
