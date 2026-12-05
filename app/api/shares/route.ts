import { connection } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api";
import { appBaseUrl } from "@/lib/config";
import { newShareToken } from "@/lib/ids";
import { getDemoPatient } from "@/lib/records";
import { db } from "@/lib/supabase";
import { SHARE_SCOPES } from "@/lib/types";

const Body = z.object({
  briefId: z.number().int().positive(),
  scopes: z.array(z.enum(SHARE_SCOPES)).min(1),
  expiresInHours: z.number().int().min(1).max(24 * 7),
});

// POST /api/shares { briefId, scopes, expiresInHours } → { share, url }
export async function POST(request: Request) {
  await connection();
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Choose at least one thing to share and an expiry.");
  const { briefId, scopes, expiresInHours } = parsed.data;

  const sb = db();
  const patient = await getDemoPatient(sb);
  const { data: brief } = await sb.from("brief").select("id").eq("id", briefId).eq("patient_id", patient?.id ?? -1).maybeSingle();
  if (!brief) return apiError(404, "Brief not found.");

  const token = newShareToken();
  const { data: share, error } = await sb
    .from("share")
    .insert({
      brief_id: briefId,
      token,
      scopes,
      expires_at: new Date(Date.now() + expiresInHours * 3_600_000).toISOString(),
    })
    .select("*")
    .single();
  if (error || !share) return apiError(500, `Could not create the link: ${error?.message}`);

  // Prefer the address the caregiver is actually using (works on localhost, LAN and production).
  const origin = request.headers.get("origin") ?? appBaseUrl();
  return Response.json({ share, url: `${origin}/share/${token}` }, { status: 201 });
}
