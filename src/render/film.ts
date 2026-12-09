export const neutralFilm = { posterize: 0, halftone: 0, grain: 0, fade: 0 };
export type Film = typeof neutralFilm;

function noise(x: number, y: number) {
  let hash = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1);
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  return ((hash ^ (hash >>> 13)) >>> 0) / 0xffffffff - .5;
}

export function applyFilm(data: Uint8ClampedArray, width: number, height: number, film: Film) {
  if (!film.posterize && !film.halftone && !film.grain && !film.fade) return;
  const unit = Math.min(width, height);
  const grainScale = 600 / unit;
  const dotScale = 80 / unit;
  const levels = Math.max(2, Math.round(16 - film.posterize * 14));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      if (data[index + 3] === 0) continue;
      const grain = film.grain ? noise(Math.floor(x * grainScale), Math.floor(y * grainScale)) * film.grain * 52 : 0;
      let halftone = 0;
      if (film.halftone) {
        const dx = x * dotScale % 1 - .5;
        const dy = y * dotScale % 1 - .5;
        const light = (.2126 * data[index] + .7152 * data[index + 1] + .0722 * data[index + 2]) / 255;
        const radius = .52 * Math.sqrt(1 - light);
        const dot = Math.min(1, Math.max(0, (radius - Math.hypot(dx, dy)) / dotScale + .5));
        halftone = (light - dot) * 64 * film.halftone;
      }
      for (let channel = 0; channel < 3; channel++) {
        let value = data[index + channel];
        if (film.posterize) value = Math.round(value / 255 * (levels - 1)) / (levels - 1) * 255;
        value = value * (1 - film.fade * .32) + 42 * film.fade;
        data[index + channel] = value + halftone + grain;
      }
    }
  }
}
