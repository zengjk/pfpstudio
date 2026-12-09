import type { Design, RGB } from './render/document.ts';

export function rotateHue(color: RGB, degrees: number): RGB {
  const [r, g, b] = color.map(value => value / 255);
  const high = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const delta = high - low;
  if (!delta || degrees % 360 === 0) return color;

  const hue = high === r ? (g - b) / delta : high === g ? 2 + (b - r) / delta : 4 + (r - g) / delta;
  const shifted = ((hue + degrees / 60) % 6 + 6) % 6;
  const mid = delta * (1 - Math.abs(shifted % 2 - 1));
  const sectors: readonly RGB[] = [[delta, mid, 0], [mid, delta, 0], [0, delta, mid],
    [0, mid, delta], [mid, 0, delta], [delta, 0, mid]];
  const [x, y, z] = sectors[Math.floor(shifted)];
  return [Math.round((x + low) * 255), Math.round((y + low) * 255), Math.round((z + low) * 255)];
}

export function shiftPalette(design: Design, degrees: number): Design {
  const shift = (hex: string) => {
    const color = [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16));
    return '#' + rotateHue([color[0], color[1], color[2]], degrees)
      .map(channel => channel.toString(16).padStart(2, '0')).join('');
  };
  const { subject, background } = design;
  const { fill } = background;
  let shifted = fill;
  switch (fill.type) {
    case 'linear':
    case 'radial':
      shifted = { ...fill, stops: fill.stops.map(stop => ({ ...stop, color: shift(stop.color) })) };
      break;
    case 'pattern':
      shifted = { ...fill, paper: shift(fill.paper), ink: shift(fill.ink) };
      break;
    case 'solid':
    case 'texture':
      shifted = { ...fill, color: shift(fill.color) };
      break;
  }
  return {
    ...design,
    canvasFill: design.canvasFill ? shift(design.canvasFill) : null,
    background: { ...background, fill: shifted },
    subject: {
      ...subject,
      duotone: { ...subject.duotone, dark: rotateHue(subject.duotone.dark, degrees), light: rotateHue(subject.duotone.light, degrees) },
      outline: { ...subject.outline, color: shift(subject.outline.color) },
      outerOutline: subject.outerOutline && { ...subject.outerOutline, color: shift(subject.outerOutline.color) },
      shadow: subject.shadow && { ...subject.shadow, color: shift(subject.shadow.color) },
      glow: subject.glow && { ...subject.glow, color: shift(subject.glow.color) },
      offset: subject.offset && { ...subject.offset, color: shift(subject.offset.color) },
    },
  };
}
