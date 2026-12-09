import { createHash } from 'node:crypto';
import { mkdir, writeFile, rename } from 'node:fs/promises';

const url = 'https://huggingface.co/Xenova/modnet/resolve/main/onnx/model.onnx';
const sha256 = '07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9';
const target = new URL('../public/models/modnet.onnx', import.meta.url);
const temp = new URL('../public/models/modnet.onnx.partial', import.meta.url);
const response = await fetch(url);
if (!response.ok) throw new Error(`Model download returned HTTP ${response.status}`);
const bytes = Buffer.from(await response.arrayBuffer());
if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
  throw new Error('Model SHA-256 does not match the documented ONNX artifact.');
}
await mkdir(new URL('.', target), { recursive: true });
await writeFile(temp, bytes);
await rename(temp, target);
console.log(`Verified MODNet model (${bytes.length} bytes).`);
