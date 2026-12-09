export function normalizeRGB(rgba: Uint8ClampedArray) {
  const area = rgba.length / 4;
  const result = new Float32Array(area * 3);
  for (let channel = 0; channel < 3; channel++) {
    for (let i = 0; i < area; i++) {
      result[channel * area + i] = rgba[i * 4 + channel] / 127.5 - 1;
    }
  }
  return result;
}

export function matteRGBA(alpha: ArrayLike<number>) {
  const rgba = new Uint8ClampedArray(alpha.length * 4);
  for (let i = 0; i < alpha.length; i++) {
    rgba[i * 4] = 255;
    rgba[i * 4 + 1] = 255;
    rgba[i * 4 + 2] = 255;
    rgba[i * 4 + 3] = alpha[i] * 255;
  }
  return rgba;
}

export function fitMattingInput(width: number, height: number, size: number) {
  const scale = size / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  return { x: Math.floor((size - w) / 2), y: Math.floor((size - h) / 2), width: w, height: h };
}
