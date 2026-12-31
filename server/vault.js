// Random codes, fingerprints, and the lock on the Google key and the journal.
const text = new TextEncoder();
function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.toBase64) return bytes.toBase64();
  let found = '';
  for (let i = 0; i < bytes.length; i += 0x8000) found += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); // a long page doesn't fit in one call
  return btoa(found);
}
function fromBase64(s) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); // much faster, where there is one
  const found = atob(s);
  const bytes = new Uint8Array(found.length);
  for (let i = 0; i < found.length; i++) bytes[i] = found.charCodeAt(i);
  return bytes;
}
const forUrl = (s) => s.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

export const random = (size = 32) => forUrl(toBase64(crypto.getRandomValues(new Uint8Array(size))));
export const fingerprint = async (s) => forUrl(toBase64(await crypto.subtle.digest('SHA-256', text.encode(s))));

const locks = new Map(); // the same secret opens many pages in one go
function lock(secret) {
  if (!locks.has(secret)) {
    const bytes = fromBase64(secret);
    if (bytes.length !== 32) throw new Error('VAULT_KEY has to be 32 bytes, written as base64');
    locks.clear();
    locks.set(secret, crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']));
  }
  return locks.get(secret);
}

/** Encrypts a value for one place, such as its owner. It can't be read with another secret, or moved to another place. */
export async function sealBytes(secret, place, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(place) }, await lock(secret), bytes);
  return `${toBase64(iv)}.${toBase64(sealed)}`;
}
export async function unsealBytes(secret, place, sealed) {
  const [iv, data] = sealed.split('.').map(fromBase64);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: text.encode(place) }, await lock(secret), data);
}

/** The same for text. */
export const seal = (secret, place, value) => sealBytes(secret, place, text.encode(value));
export const unseal = async (secret, place, sealed) => new TextDecoder().decode(await unsealBytes(secret, place, sealed));
