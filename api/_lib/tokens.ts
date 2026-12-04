import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { ConfigurationError } from "./errors.js";

export function hashParticipantToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function readEncryptionKey(encodedKey: string): Buffer {
  const key = Buffer.from(encodedKey, "base64");
  if (key.length !== 32) throw new ConfigurationError();
  return key;
}

export function encryptParticipantToken(token: string, encodedKey: string): string {
  const key = readEncryptionKey(encodedKey);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function decryptParticipantToken(encryptedToken: string, encodedKey: string): string {
  const [encodedIv, encodedTag, encodedCiphertext, extra] = encryptedToken.split(".");
  if (!encodedIv || !encodedTag || !encodedCiphertext || extra) {
    throw new ConfigurationError();
  }

  const iv = Buffer.from(encodedIv, "base64url");
  const tag = Buffer.from(encodedTag, "base64url");
  const ciphertext = Buffer.from(encodedCiphertext, "base64url");
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
    throw new ConfigurationError();
  }

  try {
    const decipher = createDecipheriv("aes-256-gcm", readEncryptionKey(encodedKey), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new ConfigurationError();
  }
}

export function getTokenEncryptionKey(): string {
  const key = process.env.PARTICIPANT_TOKEN_ENCRYPTION_KEY;
  if (!key) throw new ConfigurationError();
  readEncryptionKey(key);
  return key;
}
