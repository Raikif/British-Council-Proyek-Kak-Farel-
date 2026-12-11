import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const DEVELOPMENT_KEY = 'vtm-local-development-encryption-key';

function getEncryptionKey() {
  const secret = process.env.GROQ_ENCRYPTION_KEY ?? process.env.JWT_SECRET;
  if (!secret && process.env.NODE_ENV === 'production') {
    throw new Error('GROQ_ENCRYPTION_KEY harus diatur pada environment produksi.');
  }
  return createHash('sha256').update(secret || DEVELOPMENT_KEY).digest();
}

export function encryptSecret(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${ciphertext.toString('base64url')}`;
}

export function decryptSecret(value: string) {
  if (!value.startsWith('enc:v1:')) return value;
  const [, , ivValue, tagValue, ciphertextValue] = value.split(':');
  if (!ivValue || !tagValue || !ciphertextValue) throw new Error('Format API key terenkripsi tidak valid.');
  const decipher = createDecipheriv('aes-256-gcm', getEncryptionKey(), Buffer.from(ivValue, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextValue, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}
