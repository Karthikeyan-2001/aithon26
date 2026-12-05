import { connection } from "next/server";
import { z } from "zod";
import { writeOverview } from "@/lib/ai/overview";
import { apiError } from "@/lib/api";
import { buildBrief } from "@/lib/brief";
import { getDemoPatient } from "@/lib/records";
import { db } from "@/lib/supabase";

export const maxDuration = 60;

const Body = z.object({
  careMoment: z.string().min(1).max(80).default("New specialist visit"),
  specialty: z.string().max(80).nullable().default(null),
});

// POST /api/briefs { careMoment?, specialty? } → { brief: { id, content } }
// Aggregates all ready records into a handover brief and adds an AI overview (cited sentences only).
export async function POST(request: Request) {
  await connection();
  const parsed = Body.safeParse((await request.json().catch(() => ({}))) ?? {});
  if (!parsed.success) return apiError(400, "Bad brief request.");

  const sb = db();
  const patient = await getDemoPatient(sb);
  if (!patient) return apiError(409, "No patient yet. Run the seed script.");

  const content = await buildBrief(sb, patient, parsed.data);
  content.overview = await writeOverview(content);

  const { data, error } = await sb
    .from("brief")
    .insert({ patient_id: patient.id, care_moment: content.careMoment, specialty: content.specialty, content })
    .select("id")
    .single();
  if (error || !data) return apiError(500, `Could not save the brief: ${error?.message}`);

  return Response.json({ brief: { id: data.id, content } }, { status: 201 });
}
