import assert from 'node:assert/strict';
import test from 'node:test';
import { rotateHue, shiftPalette } from '../src/palette.ts';
import { validDesign } from '../src/project-validation.ts';
import { templates } from '../src/templates.ts';

test('hue rotation wraps and leaves neutrals unchanged', () => {
  assert.deepEqual(rotateHue([255, 0, 0], 120), [0, 255, 0]);
  assert.deepEqual(rotateHue([255, 0, 0], -120), [0, 0, 255]);
  assert.deepEqual(rotateHue([123, 123, 123], 180), [123, 123, 123]);
});

test('variations keep template geometry and remain serializable', () => {
  for (const template of templates) {
    const palette = shiftPalette(template, 60);
    assert(validDesign(palette));
    assert.equal(palette.aspectRatio, template.aspectRatio);
    assert.equal(palette.background.shape, template.background.shape);
    assert.equal(palette.background.fill.type, template.background.fill.type);
    assert.equal(palette.subject.boundary, template.subject.boundary);
    assert.equal(palette.subject.scale, template.subject.scale);
  }
});
