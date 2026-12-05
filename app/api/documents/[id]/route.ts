import { connection } from "next/server";
import { apiError } from "@/lib/api";
import { SIGNED_URL_SECONDS, STORAGE_BUCKET } from "@/lib/config";
import { getDemoPatient } from "@/lib/records";
import { db } from "@/lib/supabase";
import type { DocumentRow, Fact } from "@/lib/types";

// GET /api/documents/:id → { document, facts, fileUrl } (fileUrl is a 5-minute signed URL)
export async function GET(_request: Request, ctx: RouteContext<"/api/documents/[id]">) {
  await connection();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return apiError(400, "Bad document id.");

  const sb = db();
  const patient = await getDemoPatient(sb);
  const { data: document } = await sb
    .from("document")
    .select("*")
    .eq("id", id)
    .eq("patient_id", patient?.id ?? -1)
    .maybeSingle<DocumentRow>();
  if (!document) return apiError(404, "Document not found.");

  const { data: facts } = await sb.from("fact").select("*").eq("document_id", id).order("id").returns<Fact[]>();

  let fileUrl: string | null = null;
  if (document.storage_path) {
    const signed = await sb.storage.from(STORAGE_BUCKET).createSignedUrl(document.storage_path, SIGNED_URL_SECONDS);
    fileUrl = signed.data?.signedUrl ?? null;
  }

  return Response.json({ document, facts: facts ?? [], fileUrl });
}
