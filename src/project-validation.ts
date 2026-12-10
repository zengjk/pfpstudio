import { textureBlends } from './render/texture.ts';
import { clipModes, isCustomPath, isPhotoFilter, neutralColor, type Design } from './render/document.ts';
import type { Refinement } from './render/refinement.ts';

type Dict = Record<string, unknown>;

function record(value: unknown): value is Dict {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function values(item: Dict, limits: Record<string, readonly [number, number]>) {
  return Object.entries(limits).every(([key, [min, max]]) => {
    const value = item[key];
    return typeof value === 'number' && value >= min && value <= max;
  });
}

function color(value: unknown): value is string {
  return typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value);
}

function rgb(value: unknown) {
  return Array.isArray(value) && value.length === 3 &&
    value.every(channel => Number.isInteger(channel) && channel >= 0 && channel <= 255);
}

export function validDesign(value: unknown): value is Design {
  if (!record(value) || value.schemaVersion !== 1 || typeof value.name !== 'string' || value.name.length > 160 ||
      !values(value, { aspectRatio: [.25, 4] }) || (value.canvasFill !== null && !color(value.canvasFill))) return false;
  const { subject, background } = value;
  if (!record(subject) || !record(background) ||
      !values(subject, { x: [-16, 16], y: [-16, 16], scale: [.1, 4], rotation: [-180, 180], boundary: [0, 1] }) ||
      typeof subject.flipX !== 'boolean' || typeof subject.flipY !== 'boolean' ||
      !clipModes.some(mode => mode === subject.clip) ||
      (subject.clipAngle !== undefined && !values(subject, { clipAngle: [0, 360] }))) return false;
  if (subject.filter !== undefined && !isPhotoFilter(subject.filter)) return false;
  const { duotone, outline, shadow } = subject;
  if (!record(duotone) || !rgb(duotone.dark) || !rgb(duotone.light) || !values(duotone, { strength: [0, 1] }) ||
      !record(outline) || !color(outline.color) || !values(outline, { width: [0, .06], opacity: [0, 1], softness: [0, .033] })) return false;
  if (shadow !== undefined && (!record(shadow) || !color(shadow.color) ||
      !values(shadow, { x: [-.16, .16], y: [-.16, .16], blur: [0, .1], opacity: [0, 1] }))) return false;
  const { glow, offset, outerOutline } = subject;
  if (glow !== undefined && (!record(glow) || !color(glow.color) ||
      !values(glow, { blur: [0, .1], opacity: [0, 1] }))) return false;
  if (offset !== undefined && (!record(offset) || !color(offset.color) ||
      !values(offset, { x: [-.16, .16], y: [-.16, .16], opacity: [0, 1] }))) return false;
  if (outerOutline !== undefined && (!record(outerOutline) || !color(outerOutline.color) ||
      !values(outerOutline, { width: [0, .12], opacity: [0, 1], softness: [0, .033] }))) return false;
  if (subject.color !== undefined && (!record(subject.color) ||
      !values(subject.color, { ...Object.fromEntries(Object.keys(neutralColor).map(key => [key, [-1, 1]])),
        exposure: [-2, 2], sepia: [0, 1], grayscale: [0, 1] }))) return false;
  if (subject.film !== undefined && (!record(subject.film) ||
      !values(subject.film, { posterize: [0, 1], halftone: [0, 1], grain: [0, 1], fade: [0, 1] }))) return false;
  if (subject.detail !== undefined && (!record(subject.detail) ||
      !values(subject.detail, { blur: [0, 1], sharpness: [0, 1] }))) return false;
  if (!values(background, { x: [-.5, 1.5], y: [-.5, 1.5], width: [.05, 2], height: [.05, 2], rotation: [-180, 180] }) ||
      !['circle', 'ellipse', 'rectangle', 'rounded', 'arch', 'canvas', 'path'].some(shape => shape === background.shape)) return false;
  if (background.shape === 'path' && !isCustomPath(background.path)) return false;
  const { fill } = background;
  if (!record(fill)) return false;
  if (fill.type === 'transparent') return true;
  if (fill.type === 'solid') return color(fill.color) && (fill.opacity === undefined || values(fill, { opacity: [0, 1] }));
  if (fill.type === 'photo') return values(fill, { x: [-1, 1], y: [-1, 1], scale: [1, 4], blur: [0, .1] }) &&
    (fill.filter === undefined || isPhotoFilter(fill.filter));
  if (fill.type === 'pattern') return color(fill.paper) && color(fill.ink) &&
    values(fill, { size: [.05, .95], spacing: [.015, .25], angle: [0, 360] });
  if (fill.type === 'texture') return color(fill.color) &&
    values(fill, { strength: [0, 1], scale: [.06, .8] }) && textureBlends.some(blend => blend === fill.blend);
  if (fill.type !== 'linear' && fill.type !== 'radial') return false;
  if (!Array.isArray(fill.stops) || fill.stops.length < 2 || fill.stops.length > 128 ||
      !fill.stops.every(stop => record(stop) && color(stop.color) && values(stop, { position: [0, 1] }))) return false;
  return fill.type === 'linear' ? values(fill, { angle: [0, 360] })
    : values(fill, { x: [0, 1], y: [0, 1], radius: [.01, 2] });
}

export function validRefinement(value: unknown): value is Refinement {
  if (!record(value) || !values(value, { feather: [0, .025], contraction: [0, .02] }) ||
      !Array.isArray(value.strokes) ||
      (value.base !== undefined && !['automatic', 'full', 'empty'].some(base => base === value.base))) return false;
  if (value.selection !== undefined && (!record(value.selection) ||
      !values(value.selection, { x: [0, 1], y: [0, 1] }))) return false;
  return value.strokes.every(stroke => record(stroke) && (stroke.mode === 'erase' || stroke.mode === 'restore') &&
    values(stroke, { radius: [.005, .15], softness: [0, 1] }) &&
    Array.isArray(stroke.points) &&
    stroke.points.every(point => record(point) && values(point, { x: [-1, 2], y: [-1, 2] })));
}
