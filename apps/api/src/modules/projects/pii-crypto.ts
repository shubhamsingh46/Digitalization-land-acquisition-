import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function encryptionKey(): Buffer {
  const configured = process.env.PII_ENCRYPTION_KEY;
  if (!configured || !/^[a-fA-F0-9]{64}$/.test(configured)) {
    throw new Error(
      "PII_ENCRYPTION_KEY must be set to 32 random bytes encoded as 64 hexadecimal characters.",
    );
  }
  return Buffer.from(configured, "hex");
}

export function encryptPii(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function decryptPii(encrypted: string): string {
  const [ivPart, tagPart, ciphertextPart, ...rest] = encrypted.split(".");
  if (!ivPart || !tagPart || !ciphertextPart || rest.length)
    throw new Error("Stored protected data is invalid.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivPart, "base64url"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextPart, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
