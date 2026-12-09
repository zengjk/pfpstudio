import assert from 'node:assert/strict';
import test from 'node:test';
import { modelMatchesHash } from '../src/matting/integrity.ts';

test('model checksum rejects altered bytes', async () => {
  const sha256 = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
  const encode = text => new TextEncoder().encode(text).buffer;
  assert(await modelMatchesHash(encode('abc'), sha256, crypto.subtle));
  assert(!await modelMatchesHash(encode('abd'), sha256, crypto.subtle));
});
