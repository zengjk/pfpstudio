import { layer, type PortraitAssets } from './canvas.ts';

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

export interface Refinement {
  strokes: readonly Stroke[];
  feather: number;
  contraction: number;
}

export const emptyRefinement: Refinement = { strokes: [], feather: 0, contraction: 0 };

export function refinedAssets(assets: PortraitAssets, refinement: Refinement): PortraitAssets {
  if (!refinement.strokes.length && !refinement.feather && !refinement.contraction) return assets;
  const scale = Math.min(1, 1024 / Math.max(assets.width, assets.height));
  const width = Math.max(1, Math.round(assets.width * scale));
  const height = Math.max(1, Math.round(assets.height * scale));
  const unit = Math.min(width, height);
  const matte = layer(width, height);
  matte.drawImage(assets.matte, 0, 0, width, height);
  for (const stroke of refinement.strokes) {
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
  }
  if (!refinement.feather && !refinement.contraction) return { ...assets, matte: matte.canvas };
  const edges = layer(width, height);
  if (refinement.feather) edges.filter = `blur(${refinement.feather * unit}px)`;
  edges.drawImage(matte.canvas, 0, 0);
  if (refinement.contraction) {
    const image = edges.getImageData(0, 0, width, height);
    const original = new Uint8ClampedArray(image.data);
    const radius = Math.max(1, Math.round(refinement.contraction * unit));
    for (let line = 0; line < height; line++) {
      for (let column = 0; column < width; column++) {
        let alpha = 255;
        for (let offset = -radius; offset <= radius; offset++) {
          const x = Math.max(0, Math.min(width - 1, column + offset));
          alpha = Math.min(alpha, original[(line * width + x) * 4 + 3]);
        }
        image.data[(line * width + column) * 4 + 3] = alpha;
      }
    }
    original.set(image.data);
    for (let line = 0; line < height; line++) {
      for (let column = 0; column < width; column++) {
        let alpha = 255;
        for (let offset = -radius; offset <= radius; offset++) {
          const y = Math.max(0, Math.min(height - 1, line + offset));
          alpha = Math.min(alpha, original[(y * width + column) * 4 + 3]);
        }
        image.data[(line * width + column) * 4 + 3] = alpha;
      }
    }
    edges.putImageData(image, 0, 0);
  }
  return { ...assets, matte: edges.canvas };
}
