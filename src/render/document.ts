import type { Detail } from './detail.ts';
import type { TextureBlend } from './texture.ts';
import type { Film } from './film.ts';

export type RGB = readonly [number, number, number];
export const clipModes = ['free', 'full', 'top', 'bottom', 'left', 'right', 'angle'] as const;
export type ClipMode = typeof clipModes[number];

export const defaultPath = 'M .5 0 L 1 .4 L .82 1 L .18 1 L 0 .4 Z';

export function isCustomPath(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 4096 && /^\s*[Mm]/.test(value) &&
    /^[MLCQZHVSmlcqzhvs0-9.,+\-\s]+$/.test(value);
}
export type Shape = 'circle' | 'ellipse' | 'rectangle' | 'rounded' | 'arch' | 'canvas' | 'path';

export const neutralColor = {
  exposure: 0, brightness: 0, contrast: 0, highlights: 0, shadows: 0,
  saturation: 0, temperature: 0, tint: 0, grayscale: 0, sepia: 0,
};

export const photoFilters = {
  'Black & White': { grayscale: 1, contrast: .12 },
  Sepia: { grayscale: 1, sepia: .85 },
  Vintage: { saturation: -.35, contrast: -.18, temperature: .25, shadows: .15, sepia: .2 },
  Vivid: { saturation: .45, contrast: .18 },
  Warm: { temperature: .38, saturation: .08 },
  Cool: { temperature: -.38, contrast: .08 },
} satisfies Record<string, Partial<ColorAdjustments>>;
export type PhotoFilter = keyof typeof photoFilters;

export function isPhotoFilter(value: unknown): value is PhotoFilter {
  return typeof value === 'string' && Object.hasOwn(photoFilters, value);
}

export const defaultShadow = { color: '#19152a', x: .012, y: .02, blur: .018, opacity: 0 };
export const defaultGlow = { color: '#ffc86c', blur: .024, opacity: 0 };
export const defaultOffset = { color: '#6658d8', x: .02, y: .02, opacity: 0 };
export const defaultOuterOutline = { color: '#2f2744', width: .034, opacity: 0, softness: 0 };
export type ColorAdjustments = typeof neutralColor;

export const defaultPattern = {
  type: 'pattern' as const,
  paper: '#f9d78d',
  ink: '#d65d7d',
  size: .28,
  spacing: .075,
  angle: 25,
};

export const defaultTexture = {
  type: 'texture' as const,
  color: '#e7cfa9',
  strength: .25,
  scale: .18,
  blend: 'overlay' as TextureBlend,
};

export const defaultPhotoFill: { type: 'photo'; x: number; y: number; scale: number; blur: number; filter?: PhotoFilter } = {
  type: 'photo', x: 0, y: 0, scale: 1, blur: 0,
};

export interface Design {
  schemaVersion: 1;
  name: string;
  aspectRatio: number;
  canvasFill: string | null;
  background: {
    shape: Shape;
    x: number;
    y: number;
    width: number;
    height: number;
    rotation: number;
    path?: string;
    fill: { type: 'solid'; color: string; opacity?: number } |
      { type: 'linear'; angle: number; stops: Stop[] } |
      { type: 'radial'; x: number; y: number; radius: number; stops: Stop[] } |
      typeof defaultPattern | typeof defaultTexture | typeof defaultPhotoFill |
      { type: 'transparent' };
  };
  subject: {
    x: number;
    y: number;
    scale: number;
    rotation: number;
    flipX: boolean;
    flipY: boolean;
    clip: ClipMode;
    boundary: number;
    clipAngle?: number;
    duotone: { dark: RGB; light: RGB; strength: number };
    color?: ColorAdjustments;
    filter?: PhotoFilter;
    film?: Film;
    detail?: Detail;
    shadow?: typeof defaultShadow;
    glow?: typeof defaultGlow;
    offset?: typeof defaultOffset;
    outerOutline?: typeof defaultOuterOutline;
    outline: { color: string; width: number; opacity: number; softness: number };
  };
}

export interface Stop {
  position: number;
  color: string;
}

export const sunsetPop: Design = {
  schemaVersion: 1,
  name: 'Sunset Pop',
  aspectRatio: 1,
  canvasFill: '#ffffff',
  background: {
    shape: 'circle', x: 0.5, y: 0.54, width: 0.78, height: 0.78, rotation: 0,
    fill: {
      type: 'linear', angle: 90,
      stops: [{ position: 0, color: '#ffb54e' }, { position: 1, color: '#df93b8' }],
    },
  },
  subject: {
    x: 0.5, y: 0.5, scale: 1, rotation: 0, flipX: false, flipY: false,
    clip: 'top', boundary: 0.54,
    duotone: { dark: [23, 23, 47], light: [218, 220, 235], strength: 1 },
    outline: { color: '#ffffff', width: 0.018, opacity: 1, softness: 0.001 },
  },
};
