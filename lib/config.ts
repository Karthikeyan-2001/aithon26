// Shared constants and env access. Safe to import from server code and scripts.

export const CLAUDE_MODEL = "claude-opus-5-5";
export const STORAGE_BUCKET = "records";
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
] as const;
export const SIGNED_URL_SECONDS = 5 * 60;
export const DEFAULT_SHARE_HOURS = 24;
/** The single demo patient created by the seed script. */
export const DEMO_PATIENT_ID = 1;

export function aiMode(): "live" | "cached" {
  return process.env.AI_MODE === "cached" ? "cached" : "live";
}

export function appBaseUrl(): string {
  return (process.env.APP_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}
