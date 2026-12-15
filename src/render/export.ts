import { renderDimensions } from './pixels.ts';
import { layer, render, type PortraitAssets } from './canvas.ts';
import type { Design } from './document.ts';
import { imagePayload } from './export-metadata.ts';

export type ExportFormat = 'image/png' | 'image/jpeg';

export async function encodeImage(design: Design, assets: PortraitAssets, size: number, format: ExportFormat, quality: number) {
  const document = format === 'image/jpeg' && !design.canvasFill ? { ...design, canvasFill: '#ffffff' } : design;
  return encodeCanvas(render(document, assets, size), format, quality);
}

export function encodeCutout(assets: PortraitAssets, size: number) {
  const { width, height } = renderDimensions(size, assets.width / assets.height);
  const target = layer(width, height);
  target.drawImage(assets.source, 0, 0, width, height);
  target.globalCompositeOperation = 'destination-in';
  target.drawImage(assets.matte, 0, 0, width, height);
  return encodeCanvas(target.canvas, 'image/png', 1);
}

async function encodeCanvas(canvas: HTMLCanvasElement, format: ExportFormat, quality: number) {
  try {
    const encoded = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(file => file?.type === format ? resolve(file) : reject(new Error('Image encoding failed.')), format, quality);
    });
    return new Blob(imagePayload(new Uint8Array(await encoded.arrayBuffer()), format), { type: format });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
