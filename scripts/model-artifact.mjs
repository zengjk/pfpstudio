import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

export async function modelDigest(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

export async function installModelArtifact(input, target, sha256) {
  const temporary = new URL(`${target.pathname}.${randomUUID()}.partial`, target);
  await mkdir(new URL('.', target), { recursive: true });
  try {
    await pipeline(input, createWriteStream(temporary, { flags: 'wx' }));
    if (await modelDigest(temporary) !== sha256) {
      throw new Error('Model SHA-256 does not match the documented ONNX artifact.');
    }
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
}
