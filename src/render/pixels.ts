import { neutralColor, photoFilters, type PhotoFilter, type ClipMode, type RGB } from './document.ts';

export function renderDimensions(size: number, aspectRatio: number) {
  return {
    width: Math.max(1, Math.round(size * Math.min(1, aspectRatio))),
    height: Math.max(1, Math.round(size * Math.min(1, 1 / aspectRatio))),
  };
}

export function clipCoverage(mode: ClipMode, shape: number, top: number) {
  switch (mode) {
    case 'free': return 1;
    case 'full': return shape;
    case 'top':
    case 'left':
    case 'angle': return Math.max(shape, top);
    case 'bottom':
    case 'right': return Math.max(shape, 1 - top);
  }
}

export function clippingPlane(mode: ClipMode, boundary: number, degrees: number, width: number, height: number) {
  const angle = degrees * Math.PI / 180;
  const nx = mode === 'angle' ? Math.cos(angle) : mode === 'left' || mode === 'right' ? 1 : 0;
  const ny = mode === 'angle' ? Math.sin(angle) : mode === 'top' || mode === 'bottom' ? 1 : 0;
  const extent = Math.abs(nx) * width + Math.abs(ny) * height;
  return {
    nx,
    ny,
    offset: nx * width / 2 + ny * height / 2 + (boundary - .5) * extent + .5,
  };
}

export function mapDuotone(data: Uint8ClampedArray, dark: RGB, light: RGB, strength: number) {
  for (let i = 0; i < data.length; i += 4) {
    const tone = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    for (let channel = 0; channel < 3; channel++) {
      const mapped = dark[channel] + tone / 255 * (light[channel] - dark[channel]);
      data[i + channel] += strength * (mapped - data[i + channel]);
    }
  }
}

export function adjustColor(data: Uint8ClampedArray, adjustment: import('./document.ts').ColorAdjustments) {
  const exposure = 2 ** adjustment.exposure;
  const contrast = 1 + adjustment.contrast;
  const saturation = (1 + adjustment.saturation) * (1 - adjustment.grayscale);
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    let r = data[i] / 255;
    let g = data[i + 1] / 255;
    let b = data[i + 2] / 255;
    const luma = .2126 * r + .7152 * g + .0722 * b;
    const tone = adjustment.brightness + adjustment.shadows * (1 - luma) ** 2 * .5 +
      adjustment.highlights * luma ** 2 * .5;
    r = (r * exposure - .5) * contrast + .5 + tone + adjustment.temperature * .18 + adjustment.tint * .09;
    g = (g * exposure - .5) * contrast + .5 + tone - adjustment.tint * .12;
    b = (b * exposure - .5) * contrast + .5 + tone - adjustment.temperature * .18 + adjustment.tint * .09;
    const gray = .2126 * r + .7152 * g + .0722 * b;
    r = gray + (r - gray) * saturation;
    g = gray + (g - gray) * saturation;
    b = gray + (b - gray) * saturation;
    const sepia = adjustment.sepia;
    data[i] = 255 * (r + sepia * (.393 * r + .769 * g + .189 * b - r));
    data[i + 1] = 255 * (g + sepia * (.349 * r + .686 * g + .168 * b - g));
    data[i + 2] = 255 * (b + sepia * (.272 * r + .534 * g + .131 * b - b));
  }
}

export function applyPhotoFilter(data: Uint8ClampedArray, filter: PhotoFilter) {
  adjustColor(data, { ...neutralColor, ...photoFilters[filter] });
}

export function clipMaskKey(design: import('./document.ts').Design, width: number, height: number) {
  const { background, subject } = design;
  return JSON.stringify([
    width, height, background.shape, background.x, background.y, background.width, background.height,
    background.rotation, background.path, subject.clip, subject.boundary, subject.clipAngle,
  ]);
}

export function tintAlpha(data: Uint8ClampedArray, color: string) {
  const r = Number.parseInt(color.slice(1, 3), 16);
  const g = Number.parseInt(color.slice(3, 5), 16);
  const b = Number.parseInt(color.slice(5, 7), 16);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}
