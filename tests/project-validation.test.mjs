import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultPath, defaultPhotoFill, photoFilters } from '../src/render/document.ts';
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

test('accepts a reusable custom path and validates the clipping angle', () => {
  const design = {
    ...templates[0],
    background: { ...templates[0].background, shape: 'path', path: defaultPath },
    subject: { ...templates[0].subject, clip: 'angle', clipAngle: 43 },
  };
  assert(validDesign(design));
  assert(!validDesign({ ...design, background: { ...design.background, path: '<svg />' } }));
  assert(!validDesign({ ...design, subject: { ...design.subject, clipAngle: -10 } }));
});

test('long locally edited brush sessions remain eligible for restore', () => {
  const points = Array.from({ length: 20_001 }, (_, index) => ({ x: (index % 100) / 100, y: .5 }));
  assert(validRefinement({
    feather: 0, contraction: 0,
    strokes: [{ mode: 'erase', radius: .02, softness: .4, points }],
  }));
});

test('pattern fills round-trip with normalized spacing and reject invalid spacing', () => {
  const riso = templates.find(template => template.name === 'Riso');
  assert.equal(riso.background.fill.type, 'pattern');
  assert(validDesign(riso));
  const invalid = structuredClone(riso);
  invalid.background.fill.spacing = 0;
  assert(!validDesign(invalid));
});

test('photo filters are independently restored on both layers', () => {
  for (const filter of Object.keys(photoFilters)) {
    const design = {
      ...templates[0],
      subject: { ...templates[0].subject, filter },
      background: { ...templates[0].background, fill: { ...defaultPhotoFill, filter } },
    };
    assert(validDesign(JSON.parse(JSON.stringify(design))));
    assert(!validDesign({ ...design, subject: { ...design.subject, filter: 'unknown' } }));
    assert(!validDesign({ ...design, background: {
      ...design.background, fill: { ...defaultPhotoFill, filter: 'unknown' },
    } }));
  }
});
