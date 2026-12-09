const brands = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis']);

export async function heicDimensions(file: Blob) {
  const malformed = () => new Error('The HEIC image header is incomplete or invalid.');
  let examined = 0;
  async function read(offset: number, size: number) {
    return new DataView(await file.slice(offset, offset + size).arrayBuffer());
  }

  async function* boxes(start: number, end: number) {
    let offset = start;
    while (offset + 8 <= end) {
      if (++examined > 8192) throw malformed();
      const header = await read(offset, 8);
      let size = header.getUint32(0);
      const name = String.fromCharCode(...new Uint8Array(header.buffer, 4, 4));
      let headerSize = 8;
      if (size === 1) {
        if (offset + 16 > end) throw malformed();
        size = Number((await read(offset + 8, 8)).getBigUint64(0));
        headerSize = 16;
      } else if (size === 0) {
        size = end - offset;
      }
      if (size < headerSize || size > end - offset) throw malformed();
      yield { name, start: offset + headerSize, end: offset + size };
      offset += size;
    }
  }

  let heic = false;
  for await (const box of boxes(0, file.size)) {
    if (box.name === 'ftyp') {
      if (box.end - box.start < 8 || box.end - box.start > 4096) throw malformed();
      const values = new Uint8Array((await read(box.start, box.end - box.start)).buffer);
      for (let i = 0; i + 4 <= values.length; i += 4) {
        if (i !== 4 && brands.has(String.fromCharCode(...values.subarray(i, i + 4)))) heic = true;
      }
      if (!heic) throw new Error('Choose a JPEG, PNG or WebP image, or a supported HEIC photo.');
    } else if (heic && box.name === 'meta') {
      let largest: { width: number; height: number } | undefined;
      for await (const entry of boxes(box.start + 4, box.end)) {
        if (entry.name !== 'iprp') continue;
        for await (const properties of boxes(entry.start, entry.end)) {
          if (properties.name !== 'ipco') continue;
          for await (const property of boxes(properties.start, properties.end)) {
            if (property.name !== 'ispe') continue;
            if (property.end - property.start < 12) throw malformed();
            const dimensions = await read(property.start + 4, 8);
            const width = dimensions.getUint32(0);
            const height = dimensions.getUint32(4);
            if (!width || !height) throw malformed();
            if (!largest || width * height > largest.width * largest.height) largest = { width, height };
          }
        }
      }
      if (largest) return { ...largest, format: 'heic' as const };
    }
  }
  throw malformed();
}
