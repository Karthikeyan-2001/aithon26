import { connection } from "next/server";
import { apiError } from "@/lib/api";
import { db } from "@/lib/supabase";

// GET /api/shares/:id/log → { share, events, requests } for the caregiver's access log.
export async function GET(_request: Request, ctx: RouteContext<"/api/shares/[id]/log">) {
  await connection();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return apiError(400, "Bad share id.");
  const sb = db();
  const [{ data: share }, { data: events }, { data: requests }] = await Promise.all([
    sb.from("share").select("id, scopes, expires_at, revoked_at, created_at").eq("id", id).maybeSingle(),
    sb.from("access_log").select("*").eq("share_id", id).order("at", { ascending: false }).limit(50),
    sb.from("clinician_request").select("*").eq("share_id", id).order("created_at", { ascending: false }),
  ]);
  if (!share) return apiError(404, "Share not found.");
  return Response.json({ share, events: events ?? [], requests: requests ?? [] });
}
