import { describe, expect, it } from 'vitest';
import {
  decryptZenMindEnvelope,
  encryptWithSession,
  encryptZenMindText,
  evaluatePasswordStrength,
  FileCryptoError,
  isEncryptedZenMindEnvelope,
  MIN_PBKDF2_ITERATIONS,
  type EncryptedZenMindEnvelope,
} from './fileCrypto';

// Use the minimum permitted iteration floor so unit tests stay fast while exercising real PBKDF2-SHA-512 + AES-256-GCM
const TEST_ITERATIONS = MIN_PBKDF2_ITERATIONS;

describe('fileCrypto (WebCrypto AES-256-GCM + PBKDF2-SHA-512)', () => {
  const samplePayload = JSON.stringify({
    version: '1.0.0',
    title: 'Secret Roadmap',
    savedAt: '2026-12-04T00:00:00.000Z',
    content: {
      layout: 'mindMap',
      root: { data: { text: 'Confidential Strategy' }, children: [{ data: { text: 'Launch Plan' } }] },
    },
  });

  it('encrypts and decrypts a .zenmind payload round-trip with a non-extractable key', async () => {
    const { envelope, session } = await encryptZenMindText(
      samplePayload,
      'correct-horse-battery-staple',
      'standard',
      TEST_ITERATIONS
    );

    expect(isEncryptedZenMindEnvelope(envelope)).toBe(true);
    expect(envelope.encrypted).toBe(true);
    expect(envelope.cipher.name).toBe('AES-256-GCM');
    expect(envelope.kdf.name).toBe('PBKDF2');
    expect(envelope.kdf.hash).toBe('SHA-512');
    expect(envelope.ciphertext).not.toContain('Confidential Strategy');
    expect(session.key.extractable).toBe(false);

    const decrypted = await decryptZenMindEnvelope(envelope, 'correct-horse-battery-staple');
    expect(decrypted.plaintext).toBe(samplePayload);
    expect(decrypted.session.key.extractable).toBe(false);
  });

  it('generates a fresh random IV on every save with an existing session key', async () => {
    const { envelope: first, session } = await encryptZenMindText(
      samplePayload,
      'my-passphrase-123',
      'standard',
      TEST_ITERATIONS
    );
    const second = await encryptWithSession(samplePayload, session);

    expect(second.cipher.iv).not.toBe(first.cipher.iv);
    expect(second.ciphertext).not.toBe(first.ciphertext);
    expect(second.kdf.salt).toBe(first.kdf.salt);

    const decrypted = await decryptZenMindEnvelope(second, 'my-passphrase-123');
    expect(decrypted.plaintext).toBe(samplePayload);
  });

  it('rejects an incorrect password with WRONG_PASSWORD', async () => {
    const { envelope } = await encryptZenMindText(
      samplePayload,
      'right-password',
      'standard',
      TEST_ITERATIONS
    );

    await expect(decryptZenMindEnvelope(envelope, 'wrong-password')).rejects.toMatchObject({
      name: 'FileCryptoError',
      code: 'WRONG_PASSWORD',
    });
  });

  it('rejects tampered ciphertext and tampered header metadata (AAD verification)', async () => {
    const { envelope } = await encryptZenMindText(
      samplePayload,
      'aad-test-password',
      'standard',
      TEST_ITERATIONS
    );

    // Tamper ciphertext byte
    const tamperedCiphertext: EncryptedZenMindEnvelope = {
      ...envelope,
      ciphertext:
        (envelope.ciphertext[0] === 'A' ? 'B' : 'A') + envelope.ciphertext.slice(1),
    };
    await expect(decryptZenMindEnvelope(tamperedCiphertext, 'aad-test-password')).rejects.toBeInstanceOf(
      FileCryptoError
    );

    // Tamper authenticated version header
    const tamperedHeader = {
      ...envelope,
      version: '2.0.0' as '1.0.0',
    };
    await expect(decryptZenMindEnvelope(tamperedHeader, 'aad-test-password')).rejects.toMatchObject({
      code: 'WRONG_PASSWORD',
    });
  });

  it('rejects envelopes with out-of-bounds KDF iterations or unsupported algorithms', async () => {
    const { envelope } = await encryptZenMindText(
      samplePayload,
      'bounds-password',
      'standard',
      TEST_ITERATIONS
    );

    await expect(
      decryptZenMindEnvelope(
        { ...envelope, kdf: { ...envelope.kdf, iterations: 10 } },
        'bounds-password'
      )
    ).rejects.toMatchObject({ code: 'INVALID_ENVELOPE' });

    await expect(
      decryptZenMindEnvelope(
        { ...envelope, cipher: { ...envelope.cipher, name: 'AES-128-CBC' as 'AES-256-GCM' } },
        'bounds-password'
      )
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_FORMAT' });
  });

  it('correctly identifies encrypted envelopes vs plaintext maps', () => {
    expect(isEncryptedZenMindEnvelope(null)).toBe(false);
    expect(isEncryptedZenMindEnvelope({ version: '1.0.0', content: {} })).toBe(false);
    expect(isEncryptedZenMindEnvelope({ encrypted: true })).toBe(false);
  });

  it('evaluates password strength reasonably', () => {
    expect(evaluatePasswordStrength('').score).toBe(0);
    expect(evaluatePasswordStrength('abc').score).toBe(1);
    expect(evaluatePasswordStrength('password12').score).toBe(2);
    expect(evaluatePasswordStrength('Tr0ub4dor&3!LongPass').score).toBe(3);
  });
});
