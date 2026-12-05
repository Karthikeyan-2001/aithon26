import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "./supabase-admin";

// Server-only: importing this from a client component fails the build,
// which keeps the secret key out of the browser bundle.

const globalForSupabase = globalThis as unknown as { supabaseAdmin?: SupabaseClient };

export function db(): SupabaseClient {
  globalForSupabase.supabaseAdmin ??= createAdminClient();
  return globalForSupabase.supabaseAdmin;
}

export function isDbConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
}
