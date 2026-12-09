import { heicDimensions } from './heic-header.ts';

const invalid = () => new Error('The image header is incomplete or invalid.');

async function jpegDimensions(file: Blob) {
  let start = -1;
  let cache = new Uint8Array();
  async function bytesAt(offset: number, length: number) {
    if (offset < start || offset + length > start + cache.length) {
      start = offset;
      cache = new Uint8Array(await file.slice(offset, offset + 64 * 1024).arrayBuffer());
    }
    const bytes = cache.subarray(offset - start, offset - start + length);
    if (bytes.length !== length) throw invalid();
    return bytes;
  }

  for (let offset = 2; offset < file.size;) {
    const lead = await bytesAt(offset, 2);
    if (lead[0] !== 255) throw invalid();
    const marker = lead[1];
    if (marker === 255) {
      offset++;
      continue;
    }
    if (marker === 218 || marker === 217 || marker === 0) throw invalid();
    const lengthBytes = await bytesAt(offset + 2, 2);
    const length = lengthBytes[0] * 256 + lengthBytes[1];
    if (length < 2 || offset + 2 + length > file.size) throw invalid();
    if (marker >= 192 && marker <= 207 && ![196, 200, 204].includes(marker)) {
      if (length < 8) throw invalid();
      const dimensions = await bytesAt(offset + 5, 4);
      return { height: dimensions[0] * 256 + dimensions[1], width: dimensions[2] * 256 + dimensions[3] };
    }
    offset += 2 + length;
  }
  throw invalid();
}

export async function imageDimensions(file: Blob) {
  const header = new Uint8Array(await file.slice(0, 30).arrayBuffer());
  const text = (offset: number, length: number) => String.fromCharCode(...header.subarray(offset, offset + length));
  const view = new DataView(header.buffer);
  if (header[0] === 255 && header[1] === 216 && header[2] === 255) return jpegDimensions(file);
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => header[index] === value)) {
    if (header.length < 24 || view.getUint32(8) !== 13 || text(12, 4) !== 'IHDR') throw invalid();
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (text(0, 4) === 'RIFF' && text(8, 4) === 'WEBP') {
    if (header.length < 25) throw invalid();
    switch (text(12, 4)) {
      case 'VP8X': {
        if (header.length < 30 || view.getUint32(16, true) < 10) throw invalid();
        const extent = (offset: number) => 1 + header[offset] + header[offset + 1] * 256 + header[offset + 2] * 65536;
        return { width: extent(24), height: extent(27) };
      }
      case 'VP8L': {
        if (header[20] !== 47 || view.getUint32(16, true) < 5) throw invalid();
        const packed = view.getUint32(21, true);
        return { width: (packed & 0x3fff) + 1, height: ((packed >>> 14) & 0x3fff) + 1 };
      }
      case 'VP8 ': {
        if (header.length < 30 || view.getUint32(16, true) < 10 ||
            header[23] !== 157 || header[24] !== 1 || header[25] !== 42) throw invalid();
        return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
      }
      default: throw invalid();
    }
  }
  if (text(4, 4) === 'ftyp') return heicDimensions(file);
  throw new Error('Choose a JPEG, PNG or WebP image, or a supported HEIC photo.');
}
