import assert from 'node:assert/strict';
import test from 'node:test';
import { validDesign, validRefinement } from '../src/project-validation.ts';
import { templates } from '../src/templates.ts';

test('all template documents can be reopened as portable projects', () => {
  assert.equal(templates.length, 12);
  assert(templates.every(validDesign));
});

test('invalid canvas settings and unbounded brush coordinates are rejected', () => {
  assert.equal(validDesign({ ...templates[0], aspectRatio: 0 }), false);
  assert.equal(validRefinement({
    feather: 0, contraction: 0,
    strokes: [{ radius: .02, mode: 'erase', softness: .5, points: [{ x: Infinity, y: .5 }] }],
  }), false);
});
