import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import manifest from '../src/matting/model.json' with { type: 'json' };
import { installModelArtifact, modelDigest } from './model-artifact.mjs';

const [variant = 'fp32', localFile] = process.argv.slice(2);
if (variant !== 'fp32' && variant !== 'quantized') throw new Error('Choose fp32 or quantized.');
const model = variant === 'quantized' ? manifest.quantized : manifest;
const target = new URL(`../public/models/${model.filename}`, import.meta.url);

if (!localFile && await modelDigest(target).catch(error => {
  if (error.code !== 'ENOENT') throw error;
}) === model.sha256) {
  console.log(`Verified cached ${model.filename}.`);
} else {
  let input;
  if (localFile) {
    input = createReadStream(localFile);
  } else {
    const response = await fetch(model.url);
    if (!response.ok || !response.body) throw new Error(`Model download returned HTTP ${response.status}`);
    input = response.body;
  }
  await installModelArtifact(input, target, model.sha256);
  console.log(`Verified ${model.filename} (${(await stat(target)).size} bytes).`);
}
