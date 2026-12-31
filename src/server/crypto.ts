import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

import { env } from "@/server/env";

/**
 * Derive a 32-byte key for AES-256-GCM from `ENCRYPTION_KEY` (preferred) or the
 * session secret. Both are hashed so any string length is accepted.
 */
function deriveKey(): Buffer {
  const source = env.encryptionKey ?? env.sessionSecret;
  if (!source) {
    throw new Error(
      "Cannot encrypt/decrypt channel configuration: set ENCRYPTION_KEY or SESSION_SECRET.",
    );
  }
  return createHash("sha256").update(`sentinel:config:${source}`).digest();
}

const PREFIX = "v1";

/**
 * Encrypt a JSON-serialisable value for storage. Format: `v1:<iv>:<tag>:<ciphertext>`
 * (all base64). Returns a string safe to store in a text column.
 */
export function encryptJson(value: unknown): string {
  const key = deriveKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(value), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString("base64"), tag.toString("base64"), ciphertext.toString("base64")].join(
    ":",
  );
}

/** Decrypt a value produced by {@link encryptJson}. Throws on tampering. */
export function decryptJson<T = Record<string, unknown>>(payload: string): T {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== PREFIX) {
    throw new Error("Malformed encrypted payload");
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const key = deriveKey();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]);
  return JSON.parse(plaintext.toString("utf8")) as T;
}

/**
 * Mask a secret for display. Never returns the original value.
 * e.g. `https://discord.com/api/webhooks/1234/abcdef` -> `https://discord.com/…cdef`
 */
export function maskSecret(value: string): string {
  if (!value) return "";
  if (value.length <= 8) return "••••••••";
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

/** Constant-time string comparison for tokens. */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
