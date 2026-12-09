import { Zip, ZipPassThrough } from 'fflate';
import type { PortraitAssets } from './canvas.ts';
import type { Design } from './document.ts';
import { encodeImage, type ExportFormat } from './export.ts';

export async function encodeTemplatePack(
  designs: readonly Design[],
  assets: PortraitAssets,
  size: number,
  format: ExportFormat,
  quality: number,
  onProgress: (completed: number, total: number) => void,
) {
  const chunks: Uint8Array[] = [];
  let failure: Error | undefined;
  const archive = new Zip((error, bytes) => {
    if (error) failure = error;
    else chunks.push(bytes);
  });
  const extension = format === 'image/png' ? 'png' : 'jpg';
  try {
    for (const [index, design] of designs.entries()) {
      const filename = design.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const image = await encodeImage(design, assets, size, format, quality);
      const entry = new ZipPassThrough(`${String(index + 1).padStart(2, '0')}-${filename || 'portrait'}.${extension}`);
      archive.add(entry);
      entry.push(new Uint8Array(await image.arrayBuffer()), true);
      if (failure) throw failure;
      onProgress(index + 1, designs.length);
    }
    archive.end();
    if (failure) throw failure;
    return new Blob(chunks, { type: 'application/zip' });
  } catch (error) {
    archive.terminate();
    throw error;
  }
}
