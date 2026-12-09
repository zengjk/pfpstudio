import { layer } from './render/canvas.ts';
import { imageDimensions } from './image-header.ts';

export async function decodeImage(file: Blob) {
  if (file.size > 50 * 1024 * 1024) throw new Error('Choose an image smaller than 50 MB.');
  const declared = await imageDimensions(file);
  if (!declared.width || !declared.height || declared.width * declared.height > 32_000_000) {
    throw new Error('Choose an image with dimensions between 1 pixel and 32 megapixels.');
  }
  let source: ImageBitmap;
  if ('format' in declared && declared.format === 'heic') {
    const typedFile = file.type === 'image/heic' ? file : new Blob([file], { type: 'image/heic' });
    try {
      source = await createImageBitmap(typedFile);
    } catch {
      const url = URL.createObjectURL(typedFile);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        source = await createImageBitmap(image);
      } catch {
        throw new Error('This browser could not decode the HEIC photo. Choose a JPEG, PNG or WebP copy.');
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  } else {
    source = await createImageBitmap(file);
  }
  if (source.width * source.height > 32_000_000) {
    source.close();
    throw new Error('Choose an image smaller than 32 megapixels.');
  }
  return source;
}

export async function decodePhoto(file: Blob) {
  const source = await decodeImage(file);
  try {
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
  } catch (error) {
    source.close();
    throw error;
  }
}
