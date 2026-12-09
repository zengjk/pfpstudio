import { createHash } from 'node:crypto';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import model from '../src/matting/model.json' with { type: 'json' };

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
