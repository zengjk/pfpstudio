function cleanPng(bytes: Uint8Array) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!signature.every((value, index) => value === bytes[index])) throw new Error('Invalid PNG export.');
  const parts = [bytes.slice(0, 8)];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const structural = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS']);
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const end = offset + view.getUint32(offset) + 12;
    if (end > bytes.length) break;
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (structural.has(type)) parts.push(bytes.slice(offset, end));
    if (type === 'IEND') return parts;
    offset = end;
  }
  throw new Error('Incomplete PNG export.');
}

function cleanJpeg(bytes: Uint8Array) {
  if (bytes[0] !== 255 || bytes[1] !== 216) throw new Error('Invalid JPEG export.');
  const parts = [bytes.slice(0, 2)];
  for (let offset = 2; offset + 4 <= bytes.length;) {
    if (bytes[offset] !== 255) break;
    let marker = offset + 1;
    while (bytes[marker] === 255) marker++;
    const kind = bytes[marker];
    if (kind === 218) {
      parts.push(bytes.slice(offset));
      return parts;
    }
    const length = bytes[marker + 1] * 256 + bytes[marker + 2];
    const end = marker + 1 + length;
    if (length < 2 || end > bytes.length || !Number.isFinite(end)) break;
    const metadata = (kind >= 224 && kind <= 239) || kind === 254;
    if (!metadata) parts.push(bytes.slice(offset, end));
    offset = end;
  }
  throw new Error('Incomplete JPEG export.');
}

export function imagePayload(bytes: Uint8Array, format: 'image/png' | 'image/jpeg') {
  return format === 'image/png' ? cleanPng(bytes) : cleanJpeg(bytes);
}
