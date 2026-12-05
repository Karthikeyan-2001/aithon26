import { createHash, randomBytes } from "node:crypto";

/** 32 random bytes, URL-safe. Used for share links; never use sequential IDs in URLs. */
export function newShareToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sha256Hex(data: ArrayBuffer | Uint8Array | string): string {
  const input = typeof data === "string" ? data : Buffer.from(data as ArrayBuffer);
  return createHash("sha256").update(input).digest("hex");
}
