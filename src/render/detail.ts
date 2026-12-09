export const neutralDetail = { blur: 0, sharpness: 0 };
export type Detail = typeof neutralDetail;

/** A local blur and unsharp mask that leave silhouette alpha unchanged. */
export function applyDetail(data: Uint8ClampedArray, width: number, height: number, detail: Detail) {
  if (!detail.blur && !detail.sharpness) return;
  const original = data.slice();
  const distance = Math.max(1, Math.round(Math.min(width, height) * (.002 + .012 * detail.blur)));
  const blend = detail.blur - detail.sharpness;
  if (!blend) return;

  for (let y = 0; y < height; y++) {
    const above = Math.max(0, y - distance) * width * 4;
    const below = Math.min(height - 1, y + distance) * width * 4;
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      const pixel = row + x * 4;
      const alpha = original[pixel + 3];
      if (!alpha) continue;
      const left = row + Math.max(0, x - distance) * 4;
      const right = row + Math.min(width - 1, x + distance) * 4;
      const top = above + x * 4;
      const bottom = below + x * 4;
      const wl = original[left + 3];
      const wr = original[right + 3];
      const wt = original[top + 3];
      const wb = original[bottom + 3];
      const total = 2 * alpha + wl + wr + wt + wb;
      for (let channel = 0; channel < 3; channel++) {
        const value = original[pixel + channel];
        const softened = (2 * alpha * value + wl * original[left + channel] + wr * original[right + channel] +
          wt * original[top + channel] + wb * original[bottom + channel]) / total;
        data[pixel + channel] = value + blend * (softened - value);
      }
    }
  }
}
