import type { Design } from './document.ts';

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function alphaBounds(image: ImageData): Bounds | undefined {
  const { width, height, data } = image;
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 64) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return undefined;
  return { left: left / width, top: top / height, right: (right + 1) / width, bottom: (bottom + 1) / height };
}

export function fitPortrait(
  bounds: Bounds, subject: Design['subject'], aspectRatio: number, imageWidth: number, imageHeight: number,
  coverage = .84, targetY = .5,
) {
  const longest = Math.max(imageWidth, imageHeight);
  const width = imageWidth / longest;
  const height = imageHeight / longest;
  const fitWidth = Math.max(1, aspectRatio);
  const fitHeight = Math.max(1, 1 / aspectRatio);
  const angle = subject.rotation * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const bw = (bounds.right - bounds.left) * width;
  const bh = (bounds.bottom - bounds.top) * height;
  const extentX = Math.abs(cos) * bw + Math.abs(sin) * bh;
  const extentY = Math.abs(sin) * bw + Math.abs(cos) * bh;
  const scale = Math.max(.1, Math.min(4, coverage * Math.min(fitWidth / extentX, fitHeight / extentY)));
  const centerX = ((bounds.left + bounds.right) / 2 - .5) * width * (subject.flipX ? -1 : 1);
  const centerY = ((bounds.top + bounds.bottom) / 2 - .5) * height * (subject.flipY ? -1 : 1);
  return {
    scale,
    x: Math.max(-1, Math.min(2, .5 - (centerX * cos - centerY * sin) * scale / fitWidth)),
    y: Math.max(-1, Math.min(2, targetY - (centerX * sin + centerY * cos) * scale / fitHeight)),
  };
}
