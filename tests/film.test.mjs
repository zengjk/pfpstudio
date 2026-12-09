import assert from 'node:assert/strict';
import test from 'node:test';
import { applyFilm, neutralFilm } from '../src/render/film.ts';

test('film grain and halftone are deterministic and preserve alpha', () => {
  const pixels = new Uint8ClampedArray([100, 120, 180, 35, 100, 120, 180, 220, 200, 120, 60, 0]);
  const first = pixels.slice();
  const second = pixels.slice();
  const effect = { ...neutralFilm, grain: 1, halftone: 1, fade: .4 };
  applyFilm(first, 3, 1, effect);
  applyFilm(second, 3, 1, effect);
  assert.deepEqual(first, second);
  assert.notDeepEqual(first, pixels);
  assert.deepEqual([first[3], first[7], ...first.slice(8)], [35, 220, 200, 120, 60, 0]);
});

test('full posterization quantizes to two levels and neutral settings leave pixels unchanged', () => {
  const pixels = new Uint8ClampedArray([26, 121, 129, 255]);
  applyFilm(pixels, 1, 1, neutralFilm);
  assert.deepEqual([...pixels], [26, 121, 129, 255]);
  applyFilm(pixels, 1, 1, { ...neutralFilm, posterize: 1 });
  assert.deepEqual([...pixels], [0, 0, 255, 255]);
});
