/**
 * Client-side End-to-End Encryption (E2EE) for opt-in Firebase cloud backups
 * (master prompt section 10 & RA 10173 risk minimization).
 *
 * Uses Web Crypto API (PBKDF2-SHA256 -> AES-256-GCM) with a random 16-byte
 * salt and 12-byte IV per backup so Firestore and Firebase Storage only ever
 * receive opaque ciphertext. The sync passphrase never leaves the device.
 */

export interface EncryptedEnvelope {
  v: 1;
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

const DEFAULT_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error(
      'Web Crypto SubtleCrypto is unavailable in this runtime; encrypted sync cannot run.'
    );
  }
  return subtle;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(length));
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error('Secure random generator unavailable.');
  }
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += BASE64_CHARS[(triple >> 18) & 63];
    out += BASE64_CHARS[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? BASE64_CHARS[(triple >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? BASE64_CHARS[triple & 63] : '=';
  }
  return out;
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const clean = b64.replace(/=+$/, '');
  const len = Math.floor((clean.length * 3) / 4);
  const out = new Uint8Array(new ArrayBuffer(len));
  let ptr = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = BASE64_CHARS.indexOf(clean[i]!);
    const c2 = BASE64_CHARS.indexOf(clean[i + 1]!);
    const c3 = i + 2 < clean.length ? BASE64_CHARS.indexOf(clean[i + 2]!) : 0;
    const c4 = i + 3 < clean.length ? BASE64_CHARS.indexOf(clean[i + 3]!) : 0;
    const triple = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
    if (ptr < len) out[ptr++] = (triple >> 16) & 0xff;
    if (ptr < len) out[ptr++] = (triple >> 8) & 0xff;
    if (ptr < len) out[ptr++] = triple & 0xff;
  }
  return out;
}

function encodeUtf8(text: string): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(text);
  const copy = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  copy.set(encoded);
  return copy;
}

function decodeUtf8(bytes: ArrayBuffer): string {
  return new TextDecoder().decode(bytes);
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const keyMaterial = await subtle.importKey(
    'raw',
    encodeUtf8(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/** Encrypt plaintext JSON with a user passphrase into a versioned E2EE envelope. */
export async function encryptBackupPayload(
  plaintext: string,
  passphrase: string,
  iterations: number = DEFAULT_ITERATIONS
): Promise<EncryptedEnvelope> {
  if (!passphrase || passphrase.length < 8) {
    throw new Error('Passphrase must be at least 8 characters.');
  }
  const subtle = getSubtleCrypto();
  const salt = randomBytes(SALT_BYTES);
  const iv = randomBytes(IV_BYTES);
  const key = await deriveAesKey(passphrase, salt, iterations);
  const encrypted = await subtle.encrypt({ name: 'AES-GCM', iv }, key, encodeUtf8(plaintext));

  return {
    v: 1,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
  };
}

/** Decrypt a versioned E2EE envelope with the user's passphrase. Throws on wrong passphrase or tampering. */
export async function decryptBackupPayload(
  envelope: EncryptedEnvelope,
  passphrase: string
): Promise<string> {
  if (envelope.v !== 1 || envelope.alg !== 'AES-256-GCM' || envelope.kdf !== 'PBKDF2-SHA256') {
    throw new Error('Unsupported encrypted backup format.');
  }
  const subtle = getSubtleCrypto();
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const key = await deriveAesKey(passphrase, salt, envelope.iterations);
  const decrypted = await subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  return decodeUtf8(decrypted);
}
