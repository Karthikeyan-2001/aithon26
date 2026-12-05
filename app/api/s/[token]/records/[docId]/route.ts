import { connection } from "next/server";
import { apiError } from "@/lib/api";
import { scopeBrief } from "@/lib/brief";
import { SIGNED_URL_SECONDS, STORAGE_BUCKET } from "@/lib/config";
import { getActiveShare, logAccess } from "@/lib/shares";
import { db } from "@/lib/supabase";
import type { DocumentRow, Fact } from "@/lib/types";

// GET /api/s/:token/records/:docId → one whole record for the doctor:
// { document: { doc_type, doc_date, provider_text, mime, pages }, facts, fileUrl }
// Only records that something shared was read from; only the shared items are listed; items the
// caregiver marked wrong are left out. fileUrl is a 5-minute signed URL. Logged as opened_source.
export async function GET(request: Request, ctx: RouteContext<"/api/s/[token]/records/[docId]">) {
  await connection();
  const { token, docId: rawId } = await ctx.params;
  const docId = Number(rawId);
  if (!Number.isInteger(docId)) return apiError(400, "Bad record id.");

  const sb = db();
  const result = await getActiveShare(sb, token);
  if ("error" in result) return apiError(result.status, result.error);

  const scoped = scopeBrief(result.brief, result.share.scopes);
  const shared = scoped.coverage.some((c) => c.documents?.some((d) => d.id === docId));
  if (!shared) return apiError(403, "Not shared.");

  const { data: doc } = await sb.from("document").select("*").eq("id", docId).maybeSingle<DocumentRow>();
  if (!doc) return apiError(404, "Record not found.");
  const { data: facts } = await sb
    .from("fact")
    .select("*")
    .eq("document_id", docId)
    .in("category", result.share.scopes)
    .order("id")
    .returns<Fact[]>();

  const signed = doc.storage_path
    ? await sb.storage.from(STORAGE_BUCKET).createSignedUrl(doc.storage_path, SIGNED_URL_SECONDS)
    : null;

  await logAccess(
    sb,
    result.share.id,
    "opened_source",
    request.headers.get("user-agent"),
    `whole record: ${doc.doc_type ?? "record"} ${doc.doc_date ?? ""}`.trim(),
  );
  return Response.json({
    document: { doc_type: doc.doc_type, doc_date: doc.doc_date, provider_text: doc.provider_text, mime: doc.mime, pages: doc.pages },
    facts: (facts ?? []).filter((f) => f.caregiver_check !== "wrong"),
    fileUrl: signed?.data?.signedUrl ?? null,
  });
}
