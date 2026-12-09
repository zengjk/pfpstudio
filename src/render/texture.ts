export const textureBlends = ['multiply', 'screen', 'overlay'] as const;
export type TextureBlend = typeof textureBlends[number];

export function texturePixels(size: number, color: string, strength: number, blend: TextureBlend) {
  const channels = [1, 3, 5].map(offset => Number.parseInt(color.slice(offset, offset + 2), 16));
  const data = new Uint8ClampedArray(size * size * 4);
  for (let pixel = 0; pixel < size * size; pixel++) {
    let hash = Math.imul(pixel + 1, 0x9e3779b1);
    hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
    const noise = ((hash ^ (hash >>> 13)) >>> 0) / 0xffffffff;
    for (let channel = 0; channel < 3; channel++) {
      const base = channels[channel];
      let mixed: number;
      switch (blend) {
        case 'multiply': mixed = base * (.45 + noise * .55); break;
        case 'screen': mixed = base + (255 - base) * noise * .55; break;
        case 'overlay':
          mixed = base < 128 ? 2 * base * noise : 255 - 2 * (255 - base) * (1 - noise);
          break;
      }
      data[pixel * 4 + channel] = base + (mixed - base) * strength;
    }
    data[pixel * 4 + 3] = 255;
  }
  return data;
}
