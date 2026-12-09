import type { Design } from './document.ts';

type Background = Design['background'];

export function photoFillLayout(shape: Background, width: number, height: number, sourceWidth: number, sourceHeight: number) {
  const fill = shape.fill;
  if (fill.type !== 'photo') throw new Error('Expected a photo fill.');
  const unit = Math.min(width, height);
  const full = shape.shape === 'canvas';
  const shapeWidth = full ? width : shape.width * unit;
  const shapeHeight = full ? height : (shape.shape === 'circle' ? shape.width : shape.height) * unit;
  const cover = Math.max(shapeWidth / sourceWidth, shapeHeight / sourceHeight) * fill.scale;
  const drawnWidth = sourceWidth * cover;
  const drawnHeight = sourceHeight * cover;
  return {
    centerX: (full ? .5 : shape.x) * width,
    centerY: (full ? .5 : shape.y) * height,
    rotation: full ? 0 : shape.rotation * Math.PI / 180,
    x: fill.x * shapeWidth - drawnWidth / 2,
    y: fill.y * shapeHeight - drawnHeight / 2,
    width: drawnWidth,
    height: drawnHeight,
    blur: fill.blur * unit,
  };
}

export function blurSampleSize(drawnWidth: number, drawnHeight: number, radius: number) {
  const sampleSpacing = Math.max(1, radius * 2);
  return {
    width: Math.max(1, Math.min(2048, Math.round(drawnWidth / sampleSpacing))),
    height: Math.max(1, Math.min(2048, Math.round(drawnHeight / sampleSpacing))),
  };
}
