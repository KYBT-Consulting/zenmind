/**
 * Password-based file encryption for `.zenmind` documents using standard Web Crypto API:
 * - Cipher: AES-256-GCM (128-bit post-quantum security margin under Grover's algorithm)
 * - KDF: PBKDF2-HMAC-SHA-512 with high iteration count and random 128-bit salt
 * - Integrity: Canonical header metadata (`version`, `kdf`, `cipher`) bound via GCM AAD
 * - Nonce hygiene: Fresh random 96-bit IV generated on every save / auto-save
 */

export type KdfStrength = 'standard' | 'high';

export const KDF_ITERATIONS: Record<KdfStrength, number> = {
  standard: 600_000,
  high: 1_200_000,
};

/** Guardrails against tampered envelopes (DoS via huge count or downgrade via tiny count). */
export const MIN_PBKDF2_ITERATIONS = 100_000;
export const MAX_PBKDF2_ITERATIONS = 5_000_000;

export interface EncryptedZenMindKdf {
  name: 'PBKDF2';
  hash: 'SHA-512';
  salt: string;
  iterations: number;
}

export interface EncryptedZenMindCipher {
  name: 'AES-256-GCM';
  iv: string;
}

export interface EncryptedZenMindEnvelope {
  version: '1.0.0';
  encrypted: true;
  kdf: EncryptedZenMindKdf;
  cipher: EncryptedZenMindCipher;
  ciphertext: string;
}

/**
 * In-memory encryption session held per unlocked tab so manual saves and auto-save
 * can re-encrypt with a fresh IV without re-prompting for the passphrase.
 * The `CryptoKey` is non-extractable and discarded when the tab closes or locks.
 */
export interface TabEncryptionSession {
  key: CryptoKey;
  kdf: EncryptedZenMindKdf;
}

export type FileCryptoErrorCode =
  | 'WRONG_PASSWORD'
  | 'INVALID_ENVELOPE'
  | 'UNSUPPORTED_FORMAT'
  | 'CRYPTO_UNAVAILABLE';

export class FileCryptoError extends Error {
  readonly code: FileCryptoErrorCode;
  constructor(code: FileCryptoErrorCode, message: string) {
    super(message);
    this.name = 'FileCryptoError';
    this.code = code;
  }
}

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new FileCryptoError(
      'CRYPTO_UNAVAILABLE',
      'Web Crypto API is unavailable in this environment (HTTPS or desktop runtime required).'
    );
  }
  return subtle;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  if (!globalThis.crypto?.getRandomValues) {
    throw new FileCryptoError('CRYPTO_UNAVAILABLE', 'Secure random generator is unavailable.');
  }
  const bytes = new Uint8Array(new ArrayBuffer(length));
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function buildAad(version: string, kdf: EncryptedZenMindKdf, cipher: EncryptedZenMindCipher): Uint8Array<ArrayBuffer> {
  const canonical = JSON.stringify({
    version,
    kdf: {
      name: kdf.name,
      hash: kdf.hash,
      salt: kdf.salt,
      iterations: kdf.iterations,
    },
    cipher: {
      name: cipher.name,
      iv: cipher.iv,
    },
  });
  const encoded = new TextEncoder().encode(canonical);
  const copy = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  copy.set(encoded);
  return copy;
}

/** Type guard for detecting an encrypted `.zenmind` JSON envelope. */
export function isEncryptedZenMindEnvelope(value: unknown): value is EncryptedZenMindEnvelope {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (obj.encrypted !== true) return false;
  if (typeof obj.version !== 'string') return false;
  if (typeof obj.ciphertext !== 'string' || !obj.ciphertext) return false;
  const kdf = obj.kdf as Record<string, unknown> | undefined;
  const cipher = obj.cipher as Record<string, unknown> | undefined;
  if (!kdf || typeof kdf !== 'object' || !cipher || typeof cipher !== 'object') return false;
  return (
    typeof kdf.name === 'string' &&
    typeof kdf.salt === 'string' &&
    typeof kdf.iterations === 'number' &&
    typeof cipher.name === 'string' &&
    typeof cipher.iv === 'string'
  );
}

function validateEnvelopeForDecrypt(envelope: EncryptedZenMindEnvelope): {
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  ciphertext: Uint8Array<ArrayBuffer>;
} {
  if (envelope.kdf.name !== 'PBKDF2' || envelope.kdf.hash !== 'SHA-512') {
    throw new FileCryptoError(
      'UNSUPPORTED_FORMAT',
      `Unsupported key derivation algorithm (${envelope.kdf.name}/${envelope.kdf.hash}).`
    );
  }
  if (envelope.cipher.name !== 'AES-256-GCM') {
    throw new FileCryptoError('UNSUPPORTED_FORMAT', `Unsupported cipher (${envelope.cipher.name}).`);
  }
  if (
    !Number.isInteger(envelope.kdf.iterations) ||
    envelope.kdf.iterations < MIN_PBKDF2_ITERATIONS ||
    envelope.kdf.iterations > MAX_PBKDF2_ITERATIONS
  ) {
    throw new FileCryptoError('INVALID_ENVELOPE', 'Invalid key derivation parameters in encrypted file.');
  }

  try {
    const salt = base64ToBytes(envelope.kdf.salt);
    const iv = base64ToBytes(envelope.cipher.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    if (salt.byteLength < 16 || iv.byteLength !== 12 || ciphertext.byteLength < 16) {
      throw new FileCryptoError('INVALID_ENVELOPE', 'Encrypted file header or payload is malformed.');
    }
    return { salt, iv, ciphertext };
  } catch (err) {
    if (err instanceof FileCryptoError) throw err;
    throw new FileCryptoError('INVALID_ENVELOPE', 'Encrypted file contains invalid base64 data.');
  }
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const pwBytes = new TextEncoder().encode(password);
  const keyMaterial = await subtle.importKey('raw', pwBytes, 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-512',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Derive a new non-extractable AES-256-GCM session key with a fresh 128-bit salt.
 * Used when encrypting a map for the first time or changing its password.
 */
export async function createEncryptionSession(
  password: string,
  strength: KdfStrength = 'standard',
  iterationsOverride?: number
): Promise<TabEncryptionSession> {
  const iterations = iterationsOverride ?? KDF_ITERATIONS[strength];
  if (iterations < MIN_PBKDF2_ITERATIONS || iterations > MAX_PBKDF2_ITERATIONS) {
    throw new FileCryptoError('INVALID_ENVELOPE', 'PBKDF2 iteration count is outside allowed bounds.');
  }
  const salt = randomBytes(16);
  const key = await deriveAesKey(password, salt, iterations);
  return {
    key,
    kdf: {
      name: 'PBKDF2',
      hash: 'SHA-512',
      salt: bytesToBase64(salt),
      iterations,
    },
  };
}

/**
 * Encrypt a plaintext `.zenmind` JSON string using an existing in-memory tab session.
 * Always generates a fresh 96-bit random IV so auto-save never reuses a GCM nonce.
 */
export async function encryptWithSession(
  plaintext: string,
  session: TabEncryptionSession
): Promise<EncryptedZenMindEnvelope> {
  const subtle = getSubtle();
  const iv = randomBytes(12);
  const cipher: EncryptedZenMindCipher = {
    name: 'AES-256-GCM',
    iv: bytesToBase64(iv),
  };
  const version = '1.0.0' as const;
  const aad = buildAad(version, session.kdf, cipher);
  const plainBytes = new TextEncoder().encode(plaintext);

  const encryptedBuf = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: aad,
      tagLength: 128,
    },
    session.key,
    plainBytes
  );

  return {
    version,
    encrypted: true,
    kdf: { ...session.kdf },
    cipher,
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
  };
}

/** Convenience helper: derive a new session and encrypt in one step. */
export async function encryptZenMindText(
  plaintext: string,
  password: string,
  strength: KdfStrength = 'standard',
  iterationsOverride?: number
): Promise<{ envelope: EncryptedZenMindEnvelope; session: TabEncryptionSession }> {
  const session = await createEncryptionSession(password, strength, iterationsOverride);
  const envelope = await encryptWithSession(plaintext, session);
  return { envelope, session };
}

/**
 * Decrypt an encrypted `.zenmind` envelope with the supplied password.
 * Returns both the decrypted JSON string and the non-extractable in-memory session key
 * so subsequent saves / auto-saves don't have to re-prompt.
 */
export async function decryptZenMindEnvelope(
  envelope: EncryptedZenMindEnvelope,
  password: string
): Promise<{ plaintext: string; session: TabEncryptionSession }> {
  const subtle = getSubtle();
  const { salt, iv, ciphertext } = validateEnvelopeForDecrypt(envelope);
  const key = await deriveAesKey(password, salt, envelope.kdf.iterations);
  const aad = buildAad(envelope.version, envelope.kdf, envelope.cipher);

  try {
    const plainBuf = await subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: aad,
        tagLength: 128,
      },
      key,
      ciphertext
    );
    const plaintext = new TextDecoder().decode(plainBuf);
    return {
      plaintext,
      session: {
        key,
        kdf: { ...envelope.kdf },
      },
    };
  } catch {
    throw new FileCryptoError(
      'WRONG_PASSWORD',
      'Incorrect password or the encrypted file has been modified.'
    );
  }
}

/** Simple password strength estimator for UI feedback (0 = empty, 1 = weak, 2 = fair, 3 = strong). */
export function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3;
  label: string;
} {
  if (!password) return { score: 0, label: '' };
  let points = 0;
  if (password.length >= 8) points++;
  if (password.length >= 14) points++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points++;
  if (/\d/.test(password)) points++;
  if (/[^a-zA-Z0-9]/.test(password)) points++;

  if (password.length < 8 || points <= 1) return { score: 1, label: 'Weak' };
  if (points <= 3) return { score: 2, label: 'Fair' };
  return { score: 3, label: 'Strong' };
}
