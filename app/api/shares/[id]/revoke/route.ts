import { connection } from "next/server";
import { apiError } from "@/lib/api";
import { db } from "@/lib/supabase";

// POST /api/shares/:id/revoke → { share }. The link stops working immediately (410).
export async function POST(_request: Request, ctx: RouteContext<"/api/shares/[id]/revoke">) {
  await connection();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return apiError(400, "Bad share id.");
  const { data: share, error } = await db()
    .from("share")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) return apiError(500, error.message);
  if (!share) return apiError(404, "Share not found.");
  return Response.json({ share });
}
