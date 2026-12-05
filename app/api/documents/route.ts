import { connection } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api";
import { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES, STORAGE_BUCKET } from "@/lib/config";
import { getDemoPatient, storagePathFor } from "@/lib/records";
import { db } from "@/lib/supabase";

const Body = z.object({
  mime: z.enum(ALLOWED_UPLOAD_TYPES),
  size: z.number().int().positive(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  visitId: z.number().int().positive().nullable().optional(),
});

// POST /api/documents { mime, size, sha256, visitId? }
// → { document, upload: { url } }: the phone PUTs the file straight to Supabase Storage at `url`,
//   then calls POST /api/documents/:id/extract. Same file uploaded twice → { document, duplicate: true }.
export async function POST(request: Request) {
  await connection();

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, "Send mime (JPEG, PNG, WebP or PDF), size and sha256.");
  const { mime, size, sha256, visitId } = parsed.data;
  if (size > MAX_UPLOAD_BYTES) return apiError(400, "File is larger than 10 MB.");

  const sb = db();
  const patient = await getDemoPatient(sb);
  if (!patient) return apiError(409, "No patient yet. Run the seed script.");

  const { data: existing } = await sb
    .from("document")
    .select("*")
    .eq("patient_id", patient.id)
    .eq("sha256", sha256)
    .eq("status", "ready")
    .maybeSingle();
  if (existing) return Response.json({ document: existing, duplicate: true });

  if (visitId) {
    const { data: visit } = await sb.from("visit").select("id").eq("id", visitId).eq("patient_id", patient.id).maybeSingle();
    if (!visit) return apiError(404, "Visit not found.");
  }

  const path = storagePathFor(patient.id, sha256, mime);
  const { data: document, error } = await sb
    .from("document")
    .insert({ patient_id: patient.id, visit_id: visitId ?? null, storage_path: path, sha256, mime, status: "uploaded" })
    .select("*")
    .single();
  if (error || !document) return apiError(500, `Could not create the document: ${error?.message}`);

  const signed = await sb.storage.from(STORAGE_BUCKET).createSignedUploadUrl(path, { upsert: true });
  if (signed.error) return apiError(500, `Could not prepare the upload: ${signed.error.message}`);

  return Response.json({ document, upload: { url: signed.data.signedUrl } }, { status: 201 });
}
