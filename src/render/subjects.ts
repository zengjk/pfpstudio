import type { Point } from './refinement.ts';

/** Keep the four-connected component at a point, with its weak neighboring alpha. */
export function selectSubject(image: ImageData, point: Point) {
  const { data, width, height } = image;
  const x = Math.min(width - 1, Math.floor(point.x * width));
  const y = Math.min(height - 1, Math.floor(point.y * height));
  if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return false;
  const seed = y * width + x;
  const threshold = 24;
  if (data[seed * 4 + 3] < threshold) return false;

  const selected = new Uint8Array(width * height);
  const queue = new Int32Array(selected.length);
  let end = 0;
  function enqueue(pixel: number) {
    if (!selected[pixel] && data[pixel * 4 + 3] >= threshold) {
      selected[pixel] = 1;
      queue[end++] = pixel;
    }
  }
  enqueue(seed);
  for (let start = 0; start < end; start++) {
    const pixel = queue[start];
    const column = pixel % width;
    if (column) enqueue(pixel - 1);
    if (column < width - 1) enqueue(pixel + 1);
    if (pixel >= width) enqueue(pixel - width);
    if (pixel < selected.length - width) enqueue(pixel + width);
  }

  for (let pixel = 0; pixel < selected.length; pixel++) {
    if (selected[pixel]) continue;
    const index = pixel * 4 + 3;
    if (data[index] < threshold) {
      const column = pixel % width;
      if ((column && selected[pixel - 1]) || (column < width - 1 && selected[pixel + 1]) ||
          selected[pixel - width] || selected[pixel + width]) continue;
    }
    data[index] = 0;
  }
  return true;
}
