import { createHash } from 'node:crypto';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import manifest from '../src/matting/model.json' with { type: 'json' };

const variant = process.argv[2] ?? 'fp32';
if (variant !== 'fp32' && variant !== 'quantized') throw new Error('Choose fp32 or quantized.');
const model = variant === 'quantized' ? manifest.quantized : manifest;
const target = new URL(`../public/models/${model.filename}`, import.meta.url);
const temp = new URL(`../public/models/${model.filename}.${process.pid}.partial`, import.meta.url);
const response = await fetch(model.url);
if (!response.ok) throw new Error(`Model download returned HTTP ${response.status}`);
const bytes = Buffer.from(await response.arrayBuffer());
if (createHash('sha256').update(bytes).digest('hex') !== model.sha256) {
  throw new Error('Model SHA-256 does not match the documented ONNX artifact.');
}
await mkdir(new URL('.', target), { recursive: true });
await writeFile(temp, bytes);
await rename(temp, target);
console.log(`Verified MODNet model (${bytes.length} bytes).`);
