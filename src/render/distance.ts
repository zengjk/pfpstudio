// A finite sentinel keeps intersections defined even when a scanline has no seeds.
const outside = 1e12;

function transformLine(input: Float64Array, length: number, result: Float64Array, sites: Int32Array, limits: Float64Array) {
  let last = 0;
  sites[0] = 0;
  limits[0] = -Infinity;
  limits[1] = Infinity;
  for (let q = 1; q < length; q++) {
    let p = sites[last];
    let crossing = (input[q] - input[p] + q * q - p * p) / (2 * (q - p));
    while (crossing <= limits[last]) {
      p = sites[--last];
      crossing = (input[q] - input[p] + q * q - p * p) / (2 * (q - p));
    }
    sites[++last] = q;
    limits[last] = crossing;
    limits[last + 1] = Infinity;
  }
  last = 0;
  for (let q = 0; q < length; q++) {
    while (limits[last + 1] < q) last++;
    const p = sites[last];
    result[q] = (q - p) ** 2 + input[p];
  }
}

export function silhouetteDistances(image: ImageData) {
  const { width, height, data } = image;
  const distances = new Float32Array(width * height);
  const input = new Float64Array(height);
  const output = new Float64Array(height);
  const sites = new Int32Array(height);
  const limits = new Float64Array(height + 1);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    // The first pass has binary seeds, so the nearest pixel in either
    // direction gives the exact horizontal distance without a parabola scan.
    let previous = -1;
    for (let x = 0; x < width; x++) {
      if (data[(row + x) * 4 + 3] >= 128) previous = x;
      distances[row + x] = previous < 0 ? outside : (x - previous) ** 2;
    }
    if (previous < 0) continue;
    for (let x = previous - 1; x >= 0; x--) {
      const left = distances[row + x];
      if (left === 0) previous = x;
      else distances[row + x] = Math.min(left, (previous - x) ** 2);
    }
  }
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) input[y] = distances[y * width + x];
    transformLine(input, height, output, sites, limits);
    for (let y = 0; y < height; y++) distances[y * width + x] = output[y];
  }
  return distances;
}

export function paintOutline(output: Uint8ClampedArray, image: ImageData, distances: Float32Array, radius: number) {
  for (let pixel = 0; pixel < distances.length; pixel++) {
    const alpha = pixel * 4 + 3;
    const coverage = Math.max(0, Math.min(1, radius + 0.5 - Math.sqrt(distances[pixel])));
    output[alpha] = Math.max(image.data[alpha], coverage * 255);
  }
}
