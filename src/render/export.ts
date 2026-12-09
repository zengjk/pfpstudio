import { render, type PortraitAssets } from './canvas.ts';
import type { Design } from './document.ts';
import { imagePayload } from './export-metadata.ts';

export type ExportFormat = 'image/png' | 'image/jpeg';

export async function encodeImage(design: Design, assets: PortraitAssets, size: number, format: ExportFormat, quality: number) {
  const document = format === 'image/jpeg' && !design.canvasFill ? { ...design, canvasFill: '#ffffff' } : design;
  const canvas = render(document, assets, size);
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
