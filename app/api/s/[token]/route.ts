import { connection } from "next/server";
import { apiError } from "@/lib/api";
import { scopeBrief } from "@/lib/brief";
import { getActiveShare, logAccess } from "@/lib/shares";
import { db } from "@/lib/supabase";

// GET /api/s/:token → { brief, share } for the clinician. Filtered by the share's scopes on the
// server; every view is logged. 404 unknown link, 410 expired or revoked.
export async function GET(request: Request, ctx: RouteContext<"/api/s/[token]">) {
  await connection();
  const { token } = await ctx.params;
  const sb = db();
  const result = await getActiveShare(sb, token);
  if ("error" in result) return apiError(result.status, result.error);

  await logAccess(sb, result.share.id, "viewed", request.headers.get("user-agent"));
  return Response.json({
    brief: scopeBrief(result.brief, result.share.scopes),
    share: { scopes: result.share.scopes, expires_at: result.share.expires_at },
  });
}
