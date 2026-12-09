import { drawMatte, layer, type PortraitAssets } from './canvas.ts';
import { selectSubject } from './subjects.ts';
import { contractAlpha } from './morphology.ts';

export interface Point {
  x: number;
  y: number;
}

export interface Stroke {
  mode: 'erase' | 'restore';
  radius: number;
  softness: number;
  points: readonly Point[];
}

export type BaseMatte = 'automatic' | 'full' | 'empty';

export interface Refinement {
  base?: BaseMatte;
  selection?: Point;
  strokes: readonly Stroke[];
  feather: number;
  contraction: number;
}

export const emptyRefinement: Refinement = { strokes: [], feather: 0, contraction: 0 };

const committedMattes = new WeakMap<PortraitAssets, { base: BaseMatte; selection?: Point; strokes: readonly Stroke[]; canvas: HTMLCanvasElement }>();

function paintStroke(matte: CanvasRenderingContext2D, stroke: Stroke) {
  const { width, height } = matte.canvas;
  const unit = Math.min(width, height);
  matte.globalCompositeOperation = stroke.mode === 'erase' ? 'destination-out' : 'source-over';
  const radius = Math.max(0.5, stroke.radius * unit);
  const dab = ({ x, y }: Point) => {
    const px = x * width;
    const py = y * height;
    if (stroke.softness) {
      const gradient = matte.createRadialGradient(px, py, radius * (1 - stroke.softness), px, py, radius);
      gradient.addColorStop(0, '#fff');
      gradient.addColorStop(1, '#fff0');
      matte.fillStyle = gradient;
    } else {
      matte.fillStyle = '#fff';
    }
    matte.beginPath();
    matte.arc(px, py, radius, 0, Math.PI * 2);
    matte.fill();
  };
  for (const [index, point] of stroke.points.entries()) {
    const previous = stroke.points[index - 1];
    if (previous) {
      const dx = point.x - previous.x;
      const dy = point.y - previous.y;
      const count = Math.ceil(Math.hypot(dx * width, dy * height) / (radius / 3));
      for (let i = 1; i < count; i++) {
        dab({ x: previous.x + dx * i / count, y: previous.y + dy * i / count });
      }
    }
    dab(point);
  }
  matte.globalCompositeOperation = 'source-over';
}

function committedMatte(assets: PortraitAssets, base: BaseMatte, selection: Point | undefined, strokes: readonly Stroke[], width: number, height: number) {
  const cached = committedMattes.get(assets);
  const sameBase = cached?.base === base && cached?.selection === selection ? cached : undefined;
  if (sameBase?.strokes === strokes) return sameBase.canvas;
  const extendsCache = sameBase && sameBase.strokes.length <= strokes.length &&
    sameBase.strokes.every((stroke, index) => strokes[index] === stroke);
  const matte = layer(width, height);
  if (extendsCache) {
    matte.drawImage(sameBase.canvas, 0, 0);
  } else if (base === 'automatic') {
    matte.drawImage(assets.matte, 0, 0, width, height);
    if (selection) {
      const pixels = matte.getImageData(0, 0, width, height);
      if (selectSubject(pixels, selection)) matte.putImageData(pixels, 0, 0);
    }
  } else if (base === 'full') {
    matte.fillRect(0, 0, width, height);
  }
  const start = extendsCache ? sameBase.strokes.length : 0;
  for (let i = start; i < strokes.length; i++) paintStroke(matte, strokes[i]);
  committedMattes.set(assets, { base, selection, strokes, canvas: matte.canvas });
  return matte.canvas;
}

export function refinedAssets(assets: PortraitAssets, refinement: Refinement, draft?: Stroke | null): PortraitAssets {
  const base = refinement.base ?? 'automatic';
  if (base === 'automatic' && !refinement.selection && !draft && !refinement.strokes.length && !refinement.feather && !refinement.contraction) return assets;
  const scale = Math.min(1, 1024 / Math.max(assets.width, assets.height));
  const width = Math.max(1, Math.round(assets.width * scale));
  const height = Math.max(1, Math.round(assets.height * scale));
  const unit = Math.min(width, height);
  let painted = committedMatte(assets, base, refinement.selection, refinement.strokes, width, height);
  if (draft) {
    const working = layer(width, height);
    working.drawImage(painted, 0, 0);
    paintStroke(working, draft);
    painted = working.canvas;
  }
  if (!refinement.feather && !refinement.contraction) return { ...assets, matte: painted };
  const edges = layer(width, height);
  drawMatte(edges, painted, 0, 0, refinement.feather * unit, '#ffffff');
  if (refinement.contraction) {
    const image = edges.getImageData(0, 0, width, height);
    const radius = Math.max(1, Math.round(refinement.contraction * unit));
    contractAlpha(image.data, width, height, radius);
    edges.putImageData(image, 0, 0);
  }
  return { ...assets, matte: edges.canvas };
}
