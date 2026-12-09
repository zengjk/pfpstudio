import { defaultGlow, defaultOffset, defaultPattern, defaultShadow, defaultTexture, sunsetPop, type Design, type RGB } from './render/document.ts';

import { neutralFilm } from './render/film.ts';

interface Palette {
  name: string;
  ink: RGB;
  light: RGB;
  start: string;
  end: string;
  paper: string;
  shape: Design['background']['shape'];
  clip: Design['subject']['clip'];
  angle: number;
}

const palettes: Palette[] = [
  { name: 'Clean Studio', ink: [37, 33, 31], light: [255, 242, 225], start: '#f6e8d7', end: '#d4bca7', paper: '#fff9ef', shape: 'arch', clip: 'full', angle: 90 },
  { name: 'Mono', ink: [12, 13, 17], light: [248, 248, 247], start: '#edecea', end: '#8d8d8d', paper: '#f9f9f9', shape: 'rectangle', clip: 'full', angle: 110 },
  { name: 'Riso', ink: [37, 39, 96], light: [255, 217, 217], start: '#f67b94', end: '#fbd181', paper: '#fff0d9', shape: 'circle', clip: 'top', angle: 60 },
  { name: 'Editorial', ink: [46, 24, 18], light: [253, 236, 217], start: '#b33b27', end: '#813024', paper: '#f9eddc', shape: 'rectangle', clip: 'bottom', angle: 15 },
  { name: 'After Dark', ink: [16, 13, 38], light: [214, 229, 255], start: '#8245d6', end: '#2c255d', paper: '#19132a', shape: 'ellipse', clip: 'top', angle: 110 },
  { name: 'Pop Art', ink: [44, 17, 95], light: [255, 230, 141], start: '#ffe339', end: '#ff8674', paper: '#fdd9ec', shape: 'rounded', clip: 'free', angle: 45 },
  { name: 'Earth', ink: [40, 36, 22], light: [252, 231, 191], start: '#c1905f', end: '#7f8b55', paper: '#ece1cb', shape: 'arch', clip: 'full', angle: 80 },
  { name: 'Soft Candy', ink: [95, 51, 108], light: [255, 245, 250], start: '#b4cef9', end: '#f5a0cf', paper: '#fff4f8', shape: 'ellipse', clip: 'top', angle: 130 },
  { name: 'Acid', ink: [29, 26, 31], light: [247, 255, 181], start: '#d5fb3d', end: '#85c928', paper: '#221828', shape: 'rounded', clip: 'free', angle: 30 },
  { name: 'Blueprint', ink: [14, 28, 82], light: [203, 246, 255], start: '#4dadf9', end: '#203fb5', paper: '#d7edff', shape: 'rectangle', clip: 'top', angle: 140 },
  { name: 'Y2K', ink: [39, 39, 92], light: [244, 251, 255], start: '#9b79ff', end: '#6cf1e6', paper: '#e4e6ff', shape: 'ellipse', clip: 'bottom', angle: 35 },
];

const treatments: Record<string, Partial<Design['subject']>> = {
  'Clean Studio': { scale: .92, outline: { ...sunsetPop.subject.outline, width: 0 } },
  Mono: { y: .58, outline: { ...sunsetPop.subject.outline, width: 0 }, film: { ...neutralFilm, grain: .2 } },
  Riso: { outline: { ...sunsetPop.subject.outline, width: .01, color: '#fff0d9' }, film: { ...neutralFilm, halftone: .42 } },
  Editorial: { y: .54, scale: .93, outline: { ...sunsetPop.subject.outline, width: .005, color: '#f9eddc' } },
  'After Dark': { glow: { ...defaultGlow, color: '#b386fd', opacity: .7, blur: .038 }, outline: { ...sunsetPop.subject.outline, color: '#ded2ff', width: .008 } },
  'Pop Art': { rotation: -6, outline: { ...sunsetPop.subject.outline, width: .027, color: '#fff1a2' },
    offset: { ...defaultOffset, x: .026, y: .023, color: '#6618bc', opacity: .9 } },
  Earth: { scale: .94, outline: { ...sunsetPop.subject.outline, width: .012, color: '#ece1cb' }, film: { ...neutralFilm, fade: .17 } },
  'Soft Candy': { shadow: { ...defaultShadow, color: '#936db1', opacity: .23, blur: .026 },
    outline: { ...sunsetPop.subject.outline, width: .015, softness: .003 } },
  Acid: { rotation: 8, outline: { ...sunsetPop.subject.outline, color: '#e4ff69', width: .023 },
    film: { ...neutralFilm, posterize: .25 } },
  Blueprint: { scale: .97, outline: { ...sunsetPop.subject.outline, color: '#d1faff', width: .01 } },
  Y2K: { y: .59, scale: .9, outline: { ...sunsetPop.subject.outline, color: '#faf8ff', width: .015 },
    outerOutline: { color: '#83e7fa', width: .029, opacity: 1, softness: .002 } },
};

function templateFill(palette: Palette): Design['background']['fill'] {
  if (palette.name === 'Riso' || palette.name === 'Blueprint') {
    return { ...defaultPattern, paper: palette.end, ink: palette.start, size: palette.name === 'Blueprint' ? .12 : .28 };
  }
  if (palette.name === 'Earth') return { ...defaultTexture, color: palette.start, blend: 'multiply' };
  if (palette.name === 'After Dark' || palette.name === 'Y2K') {
    return {
      type: 'radial', x: .39, y: .33, radius: .65,
      stops: [{ position: 0, color: palette.start }, { position: 1, color: palette.end }],
    };
  }
  return {
    type: 'linear', angle: palette.angle,
    stops: [{ position: 0, color: palette.start }, { position: 1, color: palette.end }],
  };
}

export const templates: readonly Design[] = [sunsetPop, ...palettes.map((palette): Design => ({
  ...sunsetPop,
  name: palette.name,
  canvasFill: palette.paper,
  background: {
    ...sunsetPop.background,
    shape: palette.shape,
    height: palette.shape === 'ellipse' ? .66 : .81,
    fill: templateFill(palette),
  },
  subject: {
    ...sunsetPop.subject,
    ...treatments[palette.name],
    clip: palette.clip,
    duotone: { dark: palette.ink, light: palette.light, strength: 1 },
  },
}))];
