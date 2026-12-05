import { connection } from "next/server";
import { apiError } from "@/lib/api";
import { db } from "@/lib/supabase";

// PATCH /api/requests/:id → marks a doctor's request as seen by the caregiver. { request }
export async function PATCH(_request: Request, ctx: RouteContext<"/api/requests/[id]">) {
  await connection();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return apiError(400, "Bad request id.");
  const { data, error } = await db()
    .from("clinician_request")
    .update({ seen_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) return apiError(500, error.message);
  if (!data) return apiError(404, "Request not found.");
  return Response.json({ request: data });
}
