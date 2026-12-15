import { blurAlpha } from './morphology.ts';
import { applyDetail } from './detail.ts';
import { blurSampleSize, photoFillLayout } from './photo-fill.ts';
import { texturePixels } from './texture.ts';
import { applyFilm } from './film.ts';
import { defaultGlow, defaultOffset, defaultOuterOutline, defaultShadow, isCustomPath, type Design } from './document.ts';
import { adjustColor, applyPhotoFilter, clipCoverage, clipMaskKey, clippingPlane, mapDuotone, renderDimensions, tintAlpha } from './pixels.ts';
import { paintOutline, silhouetteDistances } from './distance.ts';

export interface BackgroundPhoto {
  image: ImageBitmap;
  original: Blob;
}

export interface PortraitAssets {
  backgroundPhoto?: BackgroundPhoto;
  source: CanvasImageSource;
  original?: Blob;
  matte: CanvasImageSource;
  width: number;
  height: number;
}

export function layer(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is unavailable.');
  return context;
}

export function drawMatte(
  target: CanvasRenderingContext2D, source: HTMLCanvasElement, x: number, y: number, blur: number, color: string,
) {
  if (blur <= 0) {
    target.drawImage(source, x, y);
    return;
  }
  if (typeof target.filter === 'string') {
    target.save();
    target.filter = `blur(${blur}px)`;
    target.drawImage(source, x, y);
    target.restore();
    return;
  }
  const { width, height } = source;
  const sourceContext = source.getContext('2d');
  if (!sourceContext) throw new Error('Canvas 2D is unavailable.');
  const mask = sourceContext.getImageData(0, 0, width, height);
  const radius = Math.max(1, Math.round(blur));
  for (let pass = 0; pass < 3; pass++) blurAlpha(mask.data, width, height, radius);
  tintAlpha(mask.data, color);
  const softened = layer(width, height);
  softened.putImageData(mask, 0, 0);
  target.drawImage(softened.canvas, x, y);
}

function shapePath(shape: Design['background'], width: number, height: number) {
  const unit = Math.min(width, height);
  const path = new Path2D();
  if (shape.shape === 'canvas') {
    path.rect(0, 0, width, height);
    return path;
  }
  const w = shape.width * unit;
  const h = shape.height * unit;
  const local = new Path2D();
  switch (shape.shape) {
    case 'circle': local.arc(0, 0, w / 2, 0, 2 * Math.PI); break;
    case 'ellipse': local.ellipse(0, 0, w / 2, h / 2, 0, 0, 2 * Math.PI); break;
    case 'rounded': local.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.16); break;
    case 'arch':
      local.ellipse(0, 0, w / 2, h / 2, 0, Math.PI, 2 * Math.PI);
      local.lineTo(w / 2, h / 2);
      local.lineTo(-w / 2, h / 2);
      local.closePath();
      break;
    case 'rectangle': local.rect(-w / 2, -h / 2, w, h); break;
    case 'path': {
      if (!isCustomPath(shape.path)) {
        throw new Error('Unsupported custom path.');
      }
      local.addPath(new Path2D(shape.path), new DOMMatrix().translate(-w / 2, -h / 2).scale(w, h));
      break;
    }
  }
  path.addPath(local, new DOMMatrix().translate(shape.x * width, shape.y * height).rotate(shape.rotation));
  return path;
}

function backgroundPaint(ctx: CanvasRenderingContext2D, background: Design['background']) {
  const fill = background.fill;
  if (fill.type === 'solid') return fill.color;
  if (fill.type === 'transparent' || fill.type === 'photo') return 'transparent';
  const { width, height } = ctx.canvas;
  const unit = Math.min(width, height);
  const cx = background.shape === 'canvas' ? width / 2 : background.x * width;
  const cy = background.shape === 'canvas' ? height / 2 : background.y * height;
  if (fill.type === 'pattern') {
    const tileSize = 64;
    const tile = layer(tileSize, tileSize);
    tile.fillStyle = fill.paper;
    tile.fillRect(0, 0, tileSize, tileSize);
    tile.fillStyle = fill.ink;
    tile.beginPath();
    tile.arc(tileSize / 2, tileSize / 2, fill.size * tileSize / 2, 0, Math.PI * 2);
    tile.fill();
    const pattern = ctx.createPattern(tile.canvas, 'repeat');
    if (!pattern) return fill.paper;
    const scale = fill.spacing * unit / tileSize;
    pattern.setTransform(new DOMMatrix().translate(cx, cy).rotate(fill.angle).scale(scale)
      .translate(-tileSize / 2, -tileSize / 2));
    return pattern;
  }
  if (fill.type === 'texture') {
    const size = 64;
    const tile = layer(size, size);
    const image = tile.createImageData(size, size);
    image.data.set(texturePixels(size, fill.color, fill.strength, fill.blend));
    tile.putImageData(image, 0, 0);
    const pattern = ctx.createPattern(tile.canvas, 'repeat');
    if (!pattern) return fill.color;
    pattern.setTransform(new DOMMatrix().translate(cx, cy).scale(fill.scale * unit / size));
    return pattern;
  }
  let gradient: CanvasGradient;
  if (fill.type === 'linear') {
    const angle = fill.angle * Math.PI / 180;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const w = background.shape === 'canvas' ? width : background.width * unit;
    const h = background.shape === 'canvas' ? height : background.height * unit;
    const radius = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
    gradient = ctx.createLinearGradient(cx - dx * radius, cy - dy * radius, cx + dx * radius, cy + dy * radius);
  } else {
    const x = cx + (fill.x - 0.5) * background.width * unit;
    const y = cy + (fill.y - 0.5) * background.height * unit;
    gradient = ctx.createRadialGradient(x, y, 0, x, y, fill.radius * unit);
  }
  for (const stop of fill.stops) gradient.addColorStop(stop.position, stop.color);
  return gradient;
}

const softenedPhotos = new WeakMap<ImageBitmap, HTMLCanvasElement>();
const filteredPhotos = new WeakMap<ImageBitmap, { key: string; canvas: HTMLCanvasElement }>();

function samplePhoto(image: ImageBitmap, width: number, height: number, radius: number) {
  const size = blurSampleSize(width, height, radius);
  const cached = softenedPhotos.get(image);
  if (cached?.width === size.width && cached.height === size.height) return cached;
  const target = layer(size.width, size.height);
  target.imageSmoothingQuality = 'high';
  target.drawImage(image, 0, 0, size.width, size.height);
  softenedPhotos.set(image, target.canvas);
  return target.canvas;
}

function paintPhoto(ctx: CanvasRenderingContext2D, background: Design['background'], image: ImageBitmap, preview: boolean) {
  const { width, height } = ctx.canvas;
  const { fill } = background;
  if (fill.type !== 'photo') return;
  const layout = photoFillLayout(background, width, height, image.width, image.height);
  // Moving the portrait does not change the background's filtered pixels.
  const key = preview && fill.filter ? JSON.stringify([width, height, layout, fill.filter]) : undefined;
  const cached = key && filteredPhotos.get(image);
  if (cached && cached.key === key) {
    ctx.drawImage(cached.canvas, 0, 0);
    return;
  }
  const photoLayer = fill.filter ? layer(width, height) : ctx;
  photoLayer.translate(layout.centerX, layout.centerY);
  photoLayer.rotate(layout.rotation);
  let photo: CanvasImageSource = image;
  if (layout.blur) {
    if (typeof photoLayer.filter === 'string') photoLayer.filter = `blur(${layout.blur}px)`;
    else photo = samplePhoto(image, layout.width, layout.height, layout.blur);
  }
  photoLayer.drawImage(photo, layout.x, layout.y, layout.width, layout.height);
  if (fill.filter) {
    const pixels = photoLayer.getImageData(0, 0, width, height);
    applyPhotoFilter(pixels.data, fill.filter);
    photoLayer.putImageData(pixels, 0, 0);
    if (key) filteredPhotos.set(image, { key, canvas: photoLayer.canvas });
    ctx.drawImage(photoLayer.canvas, 0, 0);
  }
}

interface PortraitCache {
  assets: PortraitAssets;
  geometry: string;
  pixels: ImageData;
  portrait: CanvasRenderingContext2D;
  color?: string;
  distances?: Float32Array;
  outlines?: Map<number, ImageData>;
  effects?: { key: string; canvas: HTMLCanvasElement };
}

const portraits = new WeakMap<HTMLCanvasElement, PortraitCache>();
const outlineColors = new WeakMap<ImageData, string>();
const clipMasks = new WeakMap<HTMLCanvasElement, { key: string; canvas: HTMLCanvasElement }>();

function clipMask(design: Design, path: Path2D, width: number, height: number, target?: HTMLCanvasElement) {
  const key = clipMaskKey(design, width, height);
  const saved = target && clipMasks.get(target);
  if (saved?.key === key) return saved.canvas;

  const mask = layer(width, height);
  mask.fill(path);
  const { clip, boundary, clipAngle } = design.subject;
  if (clip !== 'full') {
    const pixels = mask.getImageData(0, 0, width, height);
    const plane = clippingPlane(clip, boundary, clipAngle ?? 45, width, height);
    for (let y = 0; y < height; y++) {
      const row = plane.offset - plane.ny * (y + .5);
      for (let x = 0; x < width; x++) {
        const coverage = Math.max(0, Math.min(1, row - plane.nx * (x + .5)));
        const alpha = (y * width + x) * 4 + 3;
        pixels.data[alpha] = 255 * clipCoverage(clip, pixels.data[alpha] / 255, coverage);
      }
    }
    mask.putImageData(pixels, 0, 0);
  }
  if (target) clipMasks.set(target, { key, canvas: mask.canvas });
  return mask.canvas;
}

function renderPortrait(assets: PortraitAssets, subject: Design['subject'], width: number, height: number, target?: HTMLCanvasElement) {
  const { x, y, rotation, flipX, flipY, scale } = subject;
  const geometry = JSON.stringify([width, height, x, y, rotation, flipX, flipY, scale]);
  let cache = target ? portraits.get(target) : undefined;
  if (!cache || cache.assets !== assets || cache.geometry !== geometry) {
    const fittedScale = Math.min(width, height) * scale / Math.max(assets.width, assets.height);
    const w = assets.width * fittedScale;
    const h = assets.height * fittedScale;
    const portrait = layer(width, height);
    function transform(context: CanvasRenderingContext2D) {
      context.translate(x * width, y * height);
      context.rotate(rotation * Math.PI / 180);
      context.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    }
    const integerBounds = rotation === 0 && [x * width - w / 2, y * height - h / 2, w, h].every(Number.isInteger);
    portrait.save();
    transform(portrait);
    portrait.drawImage(assets.source, -w / 2, -h / 2, w, h);
    portrait.globalCompositeOperation = 'destination-in';
    if (integerBounds) {
      portrait.drawImage(assets.matte, -w / 2, -h / 2, w, h);
      portrait.restore();
    } else {
      // A full-size alpha source clears any fractional image-edge coverage left
      // outside the transformed draw rectangle by the rasterizer.
      portrait.restore();
      const mask = layer(width, height);
      transform(mask);
      mask.drawImage(assets.matte, -w / 2, -h / 2, w, h);
      portrait.globalCompositeOperation = 'destination-in';
      portrait.drawImage(mask.canvas, 0, 0);
    }
    const pixels = portrait.getImageData(0, 0, width, height);
    cache = { assets, geometry, pixels, portrait };
    if (target) portraits.set(target, cache);
  }
  const color = JSON.stringify([subject.color, subject.duotone, subject.film, subject.detail, subject.filter]);
  if (cache.color !== color) {
    if (subject.color || subject.duotone.strength || subject.film || subject.detail || subject.filter) {
      const image = cache.portrait.createImageData(width, height);
      image.data.set(cache.pixels.data);
      if (subject.detail) applyDetail(image.data, width, height, subject.detail);
      if (subject.color) adjustColor(image.data, subject.color);
      if (subject.duotone.strength) {
        mapDuotone(image.data, subject.duotone.dark, subject.duotone.light, subject.duotone.strength);
      }
      if (subject.filter) applyPhotoFilter(image.data, subject.filter);
      if (subject.film) applyFilm(image.data, width, height, subject.film);
      cache.portrait.putImageData(image, 0, 0);
    } else if (cache.color) {
      cache.portrait.putImageData(cache.pixels, 0, 0);
    }
    cache.color = color;
  }
  return cache;
}

function paintEffects(
  composite: CanvasRenderingContext2D, portraitLayer: PortraitCache, subject: Design['subject'], reuse: boolean,
) {
  const shadow = subject.shadow ?? defaultShadow;
  const glow = subject.glow ?? defaultGlow;
  const offset = subject.offset ?? defaultOffset;
  const key = JSON.stringify([shadow, glow, offset, subject.outerOutline, subject.outline]);
  if (portraitLayer.effects?.key === key) {
    composite.drawImage(portraitLayer.effects.canvas, 0, 0);
    return;
  }
  const { pixels } = portraitLayer;
  const { width, height } = pixels;
  const unit = Math.min(width, height);
  // Avoid retaining extra layers for one-shot exports or transforms in motion.
  const effects = reuse ? layer(width, height) : composite;
  let scratch: CanvasRenderingContext2D | undefined;
  for (const effect of [{ ...glow, x: 0, y: 0 }, shadow, { ...offset, blur: 0 }]) {
    if (effect.opacity <= 0) continue;
    scratch ??= layer(width, height);
    const tinted = scratch.createImageData(width, height);
    for (let index = 3; index < tinted.data.length; index += 4) tinted.data[index] = pixels.data[index];
    tintAlpha(tinted.data, effect.color);
    scratch.putImageData(tinted, 0, 0);
    effects.globalAlpha = effect.opacity;
    drawMatte(effects, scratch.canvas, effect.x * unit, effect.y * unit, effect.blur * unit, effect.color);
  }

  for (const outline of [subject.outerOutline ?? defaultOuterOutline, subject.outline]) {
    if (outline.width <= 0 || outline.opacity <= 0) continue;
    scratch ??= layer(width, height);
    let alpha = portraitLayer.outlines?.get(outline.width);
    if (!alpha) {
      alpha = scratch.createImageData(width, height);
      portraitLayer.distances ??= silhouetteDistances(pixels);
      paintOutline(alpha.data, pixels, portraitLayer.distances, outline.width * unit);
      if (reuse) {
        portraitLayer.outlines ??= new Map();
        if (portraitLayer.outlines.size >= 2) {
          const oldest = portraitLayer.outlines.keys().next().value;
          if (oldest !== undefined) portraitLayer.outlines.delete(oldest);
        }
        portraitLayer.outlines.set(outline.width, alpha);
      }
    }
    if (outlineColors.get(alpha) !== outline.color) {
      tintAlpha(alpha.data, outline.color);
      outlineColors.set(alpha, outline.color);
    }
    scratch.putImageData(alpha, 0, 0);
    effects.globalAlpha = outline.opacity;
    drawMatte(effects, scratch.canvas, 0, 0, outline.softness * unit, outline.color);
  }

  if (reuse) {
    portraitLayer.effects = { key, canvas: effects.canvas };
    composite.drawImage(effects.canvas, 0, 0);
  }
}

export function render(design: Design, assets: PortraitAssets, size: number, target?: HTMLCanvasElement) {
  const { width, height } = renderDimensions(size, design.aspectRatio);
  const output = target ?? layer(width, height).canvas;
  if (output.width !== width) output.width = width;
  if (output.height !== height) output.height = height;
  const ctx = output.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable.');
  if (target && !design.canvasFill) ctx.clearRect(0, 0, width, height);

  if (design.canvasFill) {
    ctx.fillStyle = design.canvasFill;
    ctx.fillRect(0, 0, width, height);
  }
  const path = shapePath(design.background, width, height);
  ctx.fillStyle = backgroundPaint(ctx, design.background);
  if (design.background.fill.type === 'solid') ctx.globalAlpha = design.background.fill.opacity ?? 1;
  ctx.fill(path);
  ctx.globalAlpha = 1;
  if (design.background.fill.type === 'photo' && assets.backgroundPhoto) {
    ctx.save();
    ctx.clip(path);
    paintPhoto(ctx, design.background, assets.backgroundPhoto.image, !!target);
    ctx.restore();
  }

  const subject = design.subject;
  const previous = target && portraits.get(target);
  const portraitLayer = renderPortrait(assets, subject, width, height, target);
  const { portrait } = portraitLayer;

  const composite = layer(width, height);
  paintEffects(composite, portraitLayer, subject, previous === portraitLayer);
  composite.globalAlpha = 1;
  composite.drawImage(portrait.canvas, 0, 0);

  if (subject.clip !== 'free') {
    composite.globalCompositeOperation = 'destination-in';
    composite.drawImage(clipMask(design, path, width, height, target), 0, 0);
  }
  ctx.drawImage(composite.canvas, 0, 0);
  return output;
}
