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
