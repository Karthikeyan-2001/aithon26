import { timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api";
import { sha256Hex } from "@/lib/ids";
import { resetDemo } from "@/lib/seed-demo";
import { db } from "@/lib/supabase";

export const maxDuration = 60;

// Demo reset from the app. The site is public, so it needs RESET_PIN (env var, 4+ characters);
// without it the feature is off. Wrong guesses are limited to 5 per minute for everyone.

const MIN_PIN = 4;
const MAX_FAILURES = 5;
const WINDOW_MS = 60_000;

const state = globalThis as unknown as { resetFailures?: number[]; resetRunning?: boolean };

function configuredPin(): string | null {
  const pin = process.env.RESET_PIN?.trim();
  return pin && pin.length >= MIN_PIN ? pin : null;
}

function pinMatches(given: string, expected: string): boolean {
  // Compare fixed-length hashes in constant time.
  return timingSafeEqual(Buffer.from(sha256Hex(given)), Buffer.from(sha256Hex(expected)));
}

// GET /api/reset → { enabled }
export async function GET() {
  await connection();
  return Response.json({ enabled: configuredPin() !== null });
}

// POST /api/reset { pin } → { ok, records }. Wipes shares, requests and uploads; restores the starting state.
export async function POST(request: Request) {
  await connection();
  const expected = configuredPin();
  if (!expected) return apiError(403, "Reset is switched off on this server.");

  const now = Date.now();
  state.resetFailures = (state.resetFailures ?? []).filter((t) => now - t < WINDOW_MS);
  if (state.resetFailures.length >= MAX_FAILURES) return apiError(429, "Too many wrong PINs. Wait a minute and try again.");

  const parsed = z.object({ pin: z.string().max(100) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Enter the PIN.");
  if (!pinMatches(parsed.data.pin.trim(), expected)) {
    state.resetFailures.push(now);
    return apiError(403, "Wrong PIN.");
  }

  if (state.resetRunning) return apiError(409, "A reset is already running.");
  state.resetRunning = true;
  try {
    const { records } = await resetDemo(db(), { allowExtract: false });
    return Response.json({ ok: true, records });
  } catch (err) {
    console.error("demo reset:", err);
    return apiError(500, `Reset failed: ${err instanceof Error ? err.message : "unknown error"}`);
  } finally {
    state.resetRunning = false;
  }
}
