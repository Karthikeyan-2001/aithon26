import { connection } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api";
import { getActiveShare, logAccess } from "@/lib/shares";
import { db } from "@/lib/supabase";

const Body = z.object({ text: z.string().trim().min(3).max(500) });

// POST /api/s/:token/requests { text } → { request }
// The doctor asks the caregiver for a missing record or notes what is missing. Logged as "requested".
export async function POST(request: Request, ctx: RouteContext<"/api/s/[token]/requests">) {
  await connection();
  const { token } = await ctx.params;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Write a short request (3 to 500 characters).");

  const sb = db();
  const result = await getActiveShare(sb, token);
  if ("error" in result) return apiError(result.status, result.error);

  const { data, error } = await sb
    .from("clinician_request")
    .insert({ share_id: result.share.id, text: parsed.data.text })
    .select("*")
    .single();
  if (error || !data) return apiError(500, `Could not send the request: ${error?.message}`);

  await logAccess(sb, result.share.id, "requested", request.headers.get("user-agent"), parsed.data.text.slice(0, 80));
  return Response.json({ request: data }, { status: 201 });
}
