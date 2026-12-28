import crypto from 'node:crypto';
import { getAppSetting, setAppSetting } from './db';

const SETTING_KEY = 'botusta_master_key_v1';
let cachedKey: Buffer | null = null;

/**
 * Derives or loads a 32-byte AES-256-GCM key used strictly server-side
 * to encrypt persisted Telegram bot tokens and userbot StringSessions.
 * Values are never returned to clients.
 */
async function getMasterKey(): Promise<Buffer> {
  if (cachedKey) return cachedKey;

  const envSecret = String(process.env.SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) {
    cachedKey = crypto.createHash('sha256').update(envSecret).digest();
    return cachedKey;
  }

  try {
    const stored = await getAppSetting<{ keyB64?: string } | null>(SETTING_KEY, null);
    if (stored && typeof stored.keyB64 === 'string') {
      const buf = Buffer.from(stored.keyB64, 'base64');
      if (buf.length === 32) {
        cachedKey = buf;
        return cachedKey;
      }
    }
    const generated = crypto.randomBytes(32);
    await setAppSetting(SETTING_KEY, { keyB64: generated.toString('base64') });
    cachedKey = generated;
    return cachedKey;
  } catch {
    cachedKey = crypto.randomBytes(32);
    return cachedKey;
  }
}

export async function encryptSecret(plaintext: string): Promise<string> {
  if (!plaintext) return '';
  const key = await getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export async function decryptSecret(envelope: string): Promise<string> {
  if (!envelope || typeof envelope !== 'string') return '';
  const parts = envelope.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') return '';
  try {
    const key = await getMasterKey();
    const iv = Buffer.from(parts[1], 'base64');
    const tag = Buffer.from(parts[2], 'base64');
    const data = Buffer.from(parts[3], 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(data), decipher.final()]);
    return plain.toString('utf8');
  } catch {
    return '';
  }
}
