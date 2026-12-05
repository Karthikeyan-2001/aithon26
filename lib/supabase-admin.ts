import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Admin client using the Supabase SECRET key (bypasses RLS).
 * Do not import this from app code: use `@/lib/supabase` (server-only) instead.
 * Only scripts (seed, eval) that run outside Next.js import this file directly.
 */
export function createAdminClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set (see .env.example)");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
