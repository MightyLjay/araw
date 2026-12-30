// Random codes, fingerprints, and the lock on the Google key.
const text = new TextEncoder();
const toBase64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const forUrl = (s) => s.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

export const random = (size = 32) => forUrl(toBase64(crypto.getRandomValues(new Uint8Array(size))));
export const fingerprint = async (s) => forUrl(toBase64(await crypto.subtle.digest('SHA-256', text.encode(s))));

const lock = (secret) => {
  const bytes = fromBase64(secret);
  if (bytes.length !== 32) throw new Error('VAULT_KEY has to be 32 bytes, written as base64');
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
};

/** Encrypts a value for one owner. It can't be read with another secret, or moved to another owner. */
export async function seal(secret, owner, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(owner) }, await lock(secret), text.encode(value));
  return `${toBase64(iv)}.${toBase64(sealed)}`;
}

export async function unseal(secret, owner, sealed) {
  const [iv, data] = sealed.split('.').map(fromBase64);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: text.encode(owner) }, await lock(secret), data));
}
