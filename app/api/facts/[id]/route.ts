import { connection } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api";
import { db } from "@/lib/supabase";

const Body = z.object({ caregiver_check: z.enum(["ok", "wrong"]).nullable() });

// PATCH /api/facts/:id { caregiver_check: "ok" | "wrong" | null } → { fact }
// The caregiver confirms or flags what the AI read. A "wrong" fact is hidden from the doctor's handover.
export async function PATCH(request: Request, ctx: RouteContext<"/api/facts/[id]">) {
  await connection();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return apiError(400, "Bad fact id.");
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, 'Send { caregiver_check: "ok" | "wrong" | null }.');

  const { data: fact, error } = await db()
    .from("fact")
    .update({ caregiver_check: parsed.data.caregiver_check })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) return apiError(500, error.message);
  if (!fact) return apiError(404, "Fact not found.");
  return Response.json({ fact });
}
