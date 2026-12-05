import { connection } from "next/server";
import { apiError } from "@/lib/api";
import { getDemoPatient, getTimeline } from "@/lib/records";
import { db } from "@/lib/supabase";

// GET /api/timeline → { patient, visits, gaps } for the demo patient (caregiver home).
export async function GET() {
  await connection();
  const sb = db();
  const patient = await getDemoPatient(sb);
  if (!patient) return apiError(409, "No patient yet. Run the seed script.");
  return Response.json({ patient, ...(await getTimeline(sb, patient.id)) });
}
