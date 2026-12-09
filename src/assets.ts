import { layer } from './render/canvas.ts';

export async function decodePhoto(file: Blob) {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const signature = new TextDecoder('ascii').decode(header);
  const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
  const png = signature.slice(1, 4) === 'PNG' && header[0] === 137;
  const webp = signature.startsWith('RIFF') && signature.slice(8) === 'WEBP';
  if (!jpeg && !png && !webp) throw new Error('Choose a JPEG, PNG or WebP image.');
  if (file.size > 50 * 1024 * 1024) throw new Error('Choose an image smaller than 50 MB.');
  const source = await createImageBitmap(file);
  if (source.width * source.height > 32_000_000) {
    source.close();
    throw new Error('Choose an image smaller than 32 megapixels.');
  }
  const scale = Math.min(1, 768 / Math.max(source.width, source.height));
  const matte = layer(Math.max(1, Math.round(source.width * scale)), Math.max(1, Math.round(source.height * scale)));
  matte.drawImage(source, 0, 0, matte.canvas.width, matte.canvas.height);
  const pixels = matte.getImageData(0, 0, matte.canvas.width, matte.canvas.height).data;
  let hasAlpha = false;
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] < 250) {
      hasAlpha = true;
      break;
    }
  }
  // Source alpha is retained by the renderer. A neutral matte avoids applying it twice.
  matte.clearRect(0, 0, matte.canvas.width, matte.canvas.height);
  matte.fillRect(0, 0, matte.canvas.width, matte.canvas.height);
  return { source, original: file, matte: matte.canvas, width: source.width, height: source.height, hasAlpha };
}
