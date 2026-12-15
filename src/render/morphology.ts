/** Erode coverage with a square kernel, preserving the original RGB channels. */
export function contractAlpha(data: Uint8ClampedArray, width: number, height: number, radius: number) {
  if (radius <= 0) return;
  const temporary = new Uint8Array(width * height);
  const deque = new Int32Array(Math.max(width, height));

  function scan(length: number, read: (index: number) => number, write: (index: number, value: number) => void) {
    let head = 0;
    let tail = 0;
    let next = 0;
    for (let index = 0; index < length; index++) {
      while (head < tail && deque[head] < index - radius) head++;
      while (next < length && next <= index + radius) {
        const sample = read(next);
        while (head < tail && read(deque[tail - 1]) >= sample) tail--;
        deque[tail++] = next++;
      }
      write(index, read(deque[head]));
    }
  }

  for (let y = 0; y < height; y++) {
    const row = y * width;
    scan(width, x => data[(row + x) * 4 + 3], (x, value) => { temporary[row + x] = value; });
  }
  for (let x = 0; x < width; x++) {
    scan(height, y => temporary[y * width + x], (y, value) => { data[(y * width + x) * 4 + 3] = value; });
  }
}

/** Apply a separable box blur to alpha, treating pixels outside the image as transparent. */
export function blurAlpha(data: Uint8ClampedArray, width: number, height: number, radius: number) {
  if (radius <= 0) return;
  const horizontal = new Float32Array(width * height);
  const diameter = radius * 2 + 1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    for (let x = 0; x <= Math.min(radius, width - 1); x++) sum += data[(row + x) * 4 + 3];
    for (let x = 0; x < width; x++) {
      horizontal[row + x] = sum / diameter;
      if (x >= radius) sum -= data[(row + x - radius) * 4 + 3];
      if (x + radius + 1 < width) sum += data[(row + x + radius + 1) * 4 + 3];
    }
  }
  // Update all vertical windows together so each image row is read contiguously.
  const sums = new Float64Array(width);
  for (let y = 0; y <= Math.min(radius, height - 1); y++) {
    for (let x = 0; x < width; x++) sums[x] += horizontal[y * width + x];
  }
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const remove = row - radius * width;
    const add = row + (radius + 1) * width;
    for (let x = 0; x < width; x++) {
      data[(row + x) * 4 + 3] = sums[x] / diameter;
      if (remove >= 0) sums[x] -= horizontal[remove + x];
      if (add < horizontal.length) sums[x] += horizontal[add + x];
    }
  }
}
