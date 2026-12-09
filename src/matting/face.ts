import type { Bounds } from '../render/framing.ts';

export function planarBgr(data: Uint8ClampedArray) {
  const area = data.length / 4;
  const input = new Float32Array(area * 3);
  for (let i = 0; i < area; i++) {
    input[i] = data[i * 4 + 2];
    input[area + i] = data[i * 4 + 1];
    input[area * 2 + i] = data[i * 4];
  }
  return input;
}

export function primaryFace(read: (name: string) => ArrayLike<number>, size: number) {
  let score = .55;
  let best: Bounds | undefined;
  const clip = (value: number) => Math.min(1, Math.max(0, value));
  for (const stride of [8, 16, 32]) {
    const columns = size / stride;
    const classes = read('cls_' + stride);
    const objects = read('obj_' + stride);
    const boxes = read('bbox_' + stride);
    for (let i = 0; i < classes.length; i++) {
      const current = Math.sqrt(clip(classes[i]) * clip(objects[i]));
      if (!(current > score)) continue;
      const x = (i % columns + boxes[i * 4]) / columns;
      const y = (Math.floor(i / columns) + boxes[i * 4 + 1]) / columns;
      const halfWidth = Math.exp(boxes[i * 4 + 2]) / columns / 2;
      const halfHeight = Math.exp(boxes[i * 4 + 3]) / columns / 2;
      const bounds = {
        left: clip(x - halfWidth), top: clip(y - halfHeight),
        right: clip(x + halfWidth), bottom: clip(y + halfHeight),
      };
      if (!(bounds.right > bounds.left && bounds.bottom > bounds.top)) continue;
      score = current;
      best = bounds;
    }
  }
  return best;
}
