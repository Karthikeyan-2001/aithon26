import { connection } from "next/server";
import { aiMode } from "@/lib/config";
import { db, isDbConfigured } from "@/lib/supabase";

// GET /api/health → { ok, db, aiMode, version }. 503 when the database is not reachable.
export async function GET() {
  await connection();

  const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev";

  if (!isDbConfigured()) {
    return Response.json(
      { ok: false, db: "not configured", aiMode: aiMode(), version },
      { status: 503 },
    );
  }

  const { error } = await db().from("patient").select("id", { count: "exact", head: true });
  if (error) {
    return Response.json(
      { ok: false, db: `error: ${error.message}`, aiMode: aiMode(), version },
      { status: 503 },
    );
  }

  return Response.json({ ok: true, db: "ok", aiMode: aiMode(), version });
}
