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
const drafts = new WeakMap<HTMLCanvasElement, { stroke: Stroke; working: CanvasRenderingContext2D }>();

function paintStroke(matte: CanvasRenderingContext2D, stroke: Stroke, start = 0) {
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
  for (let index = start; index < stroke.points.length; index++) {
    const point = stroke.points[index];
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

function continuesStroke(previous: Stroke, next: Stroke) {
  return previous.mode === next.mode && previous.radius === next.radius && previous.softness === next.softness &&
    previous.points.length <= next.points.length && previous.points.every((point, i) => next.points[i] === point);
}

// Keep one live layer separate from the committed mask. Interpolate from the
// last endpoint without repainting it, which would change soft brush coverage.
function paintDraft(committed: HTMLCanvasElement, stroke: Stroke) {
  const cached = drafts.get(committed);
  if (cached && continuesStroke(cached.stroke, stroke)) {
    paintStroke(cached.working, stroke, cached.stroke.points.length);
    cached.stroke = stroke;
    return cached.working.canvas;
  }
  const working = layer(committed.width, committed.height);
  working.drawImage(committed, 0, 0);
  paintStroke(working, stroke);
  drafts.set(committed, { stroke, working });
  return working.canvas;
}

function committedMatte(assets: PortraitAssets, base: BaseMatte, selection: Point | undefined, strokes: readonly Stroke[], width: number, height: number) {
  const cached = committedMattes.get(assets);
  const sameBase = cached?.base === base && cached?.selection === selection ? cached : undefined;
  if (sameBase?.strokes === strokes) return sameBase.canvas;
  const extendsCache = sameBase && sameBase.strokes.length <= strokes.length &&
    sameBase.strokes.every((stroke, index) => strokes[index] === stroke);
  if (extendsCache && strokes.length === sameBase.strokes.length + 1) {
    const pending = drafts.get(sameBase.canvas);
    if (pending && pending.stroke === strokes.at(-1)) {
      drafts.delete(sameBase.canvas);
      const canvas = pending.working.canvas;
      committedMattes.set(assets, { base, selection, strokes, canvas });
      return canvas;
    }
  }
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
  if (draft) painted = paintDraft(painted, draft);
  else drafts.delete(painted);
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
