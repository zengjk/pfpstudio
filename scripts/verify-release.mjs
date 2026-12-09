import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { modelDigest } from './model-artifact.mjs';
import manifest from '../src/matting/model.json' with { type: 'json' };

const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run this script with npm run verify:release.');

const model = process.env.VITE_PFP_MODEL === 'quantized' ? manifest.quantized : manifest;
const corpus = resolve(process.env.PFP_PORTRAITS || 'tests/fixtures/downloaded');
const digest = await modelDigest(new URL(`../public/models/${model.filename}`, import.meta.url)).catch(error => {
  if (error.code !== 'ENOENT') throw error;
  throw new Error('Install the selected MODNet artifact before verifying the release.');
});
if (digest !== model.sha256) throw new Error('The installed MODNet artifact failed checksum verification.');
const portraits = await readdir(corpus).catch(() => []);
if (!portraits.some(name => /\.(jpe?g|png|webp)$/i.test(name))) {
  throw new Error('Run npm run fixtures:download or set PFP_PORTRAITS to an authorized portrait corpus.');
}

function run(name, extra = {}) {
  const result = spawnSync(process.execPath, [npm, 'run', name], {
    stdio: 'inherit',
    env: { ...process.env, ...extra },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run('test');
run('test:integration');
run('typecheck');
const browserEnv = { PFP_E2E_BRANDED: '1', PFP_PORTRAITS: corpus };
run('test:e2e', { ...browserEnv, PFP_E2E_BUILD: '0' });
run('test:e2e', { ...browserEnv, PFP_E2E_BUILD: '1' });
