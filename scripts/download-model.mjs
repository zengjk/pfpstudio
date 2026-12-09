import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import faceModel from '../src/matting/face-model.json' with { type: 'json' };
import manifest from '../src/matting/model.json' with { type: 'json' };
import { installModelArtifact, modelDigest } from './model-artifact.mjs';

const [variant = 'fp32', localFile] = process.argv.slice(2);
const models = { fp32: manifest, quantized: manifest.quantized, face: faceModel };
if (!Object.hasOwn(models, variant)) throw new Error('Choose fp32, quantized or face.');
const model = models[variant];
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
