export async function modelMatchesHash(bytes: ArrayBuffer, sha256: string, subtle: SubtleCrypto) {
  const digest = new Uint8Array(await subtle.digest('SHA-256', bytes));
  const hash = Array.from(digest, value => value.toString(16).padStart(2, '0')).join('');
  return hash === sha256;
}
