import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

export interface FieldCipherConfig {
  /** Map of key id (v1, v2...) to the base64 encoded 32-byte key. */
  encryptionKeys: Record<string, string>;
  activeKeyId: string;
  /** Base64 encoded 32-byte key used for deterministic blind indexes. */
  hmacKey: string;
}

export interface FieldCipher {
  encrypt(plain: string): string;
  decrypt(value: string): string;
  blindIndex(value: string): string;
  isEncrypted(value: string): boolean;
}

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;
const ENCRYPTED_PATTERN = /^(v[0-9]+):([A-Za-z0-9+/=]+)$/;

const decodeKey = (value: string, label: string): Buffer => {
  const decoded = Buffer.from(value, 'base64');

  if (decoded.length !== KEY_BYTES) {
    throw new Error(`${label} must decode to exactly ${KEY_BYTES} bytes`);
  }

  return decoded;
};

export const createFieldCipher = (config: FieldCipherConfig): FieldCipher => {
  const keys = new Map<string, Buffer>();

  for (const [id, value] of Object.entries(config.encryptionKeys)) {
    keys.set(id, decodeKey(value, `Encryption key ${id}`));
  }

  const activeKey = keys.get(config.activeKeyId);

  if (activeKey === undefined) {
    throw new Error(`Active encryption key ${config.activeKeyId} is not configured`);
  }

  const hmacKey = decodeKey(config.hmacKey, 'HMAC key');

  return {
    encrypt(plain: string): string {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(ALGORITHM, activeKey, iv);
      const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();
      const payload = Buffer.concat([iv, tag, ciphertext]).toString('base64');

      return `${config.activeKeyId}:${payload}`;
    },

    decrypt(value: string): string {
      const match = ENCRYPTED_PATTERN.exec(value);

      if (match === null) {
        throw new Error('Stored value is not encrypted with a recognized key version');
      }

      const key = keys.get(match[1]);

      if (key === undefined) {
        throw new Error(`Missing decryption key version ${match[1]}`);
      }

      const payload = Buffer.from(match[2] as string, 'base64');

      if (payload.length < IV_BYTES + TAG_BYTES) {
        throw new Error('Encrypted payload is malformed');
      }

      const iv = payload.subarray(0, IV_BYTES);
      const tag = payload.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
      const ciphertext = payload.subarray(IV_BYTES + TAG_BYTES);
      const decipher = createDecipheriv(ALGORITHM, key, iv);
      decipher.setAuthTag(tag);

      return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    },

    blindIndex(value: string): string {
      return createHmac('sha256', hmacKey).update(value, 'utf8').digest('hex');
    },

    isEncrypted(value: string): boolean {
      return ENCRYPTED_PATTERN.test(value);
    },
  };
};

/**
 * Constant-time comparison for two hex-encoded digests. Returns false when the
 * inputs have different lengths instead of throwing.
 */
export const safeEqualHex = (left: string, right: string): boolean => {
  if (left.length !== right.length) {
    return false;
  }

  return timingSafeEqual(Buffer.from(left), Buffer.from(right));
};
