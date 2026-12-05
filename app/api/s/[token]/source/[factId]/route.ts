import { connection } from "next/server";
import { apiError } from "@/lib/api";
import { SIGNED_URL_SECONDS, STORAGE_BUCKET } from "@/lib/config";
import { getActiveShare, logAccess } from "@/lib/shares";
import { db } from "@/lib/supabase";
import type { DocumentRow, Fact } from "@/lib/types";

// GET /api/s/:token/source/:factId → the original page behind one fact:
// { fact, document: { doc_type, doc_date, provider_text, mime, pages, legibility }, transcript, fileUrl }
// Only for facts inside the share's scopes. fileUrl is a 5-minute signed URL. Logged as opened_source.
export async function GET(request: Request, ctx: RouteContext<"/api/s/[token]/source/[factId]">) {
  await connection();
  const { token, factId: rawId } = await ctx.params;
  const factId = Number(rawId);
  if (!Number.isInteger(factId)) return apiError(400, "Bad fact id.");

  const sb = db();
  const result = await getActiveShare(sb, token);
  if ("error" in result) return apiError(result.status, result.error);

  const category = result.brief.factCategories[String(factId)];
  if (!category || !result.share.scopes.includes(category as never)) return apiError(403, "Not shared.");

  const { data: fact } = await sb.from("fact").select("*").eq("id", factId).maybeSingle<Fact>();
  if (!fact) return apiError(404, "Source not found.");
  const { data: doc } = await sb.from("document").select("*").eq("id", fact.document_id).maybeSingle<DocumentRow>();
  if (!doc) return apiError(404, "Source not found.");

  const signed = doc.storage_path
    ? await sb.storage.from(STORAGE_BUCKET).createSignedUrl(doc.storage_path, SIGNED_URL_SECONDS)
    : null;
  const page = doc.transcript?.find((p) => p.page === fact.page) ?? doc.transcript?.[0] ?? null;

  await logAccess(sb, result.share.id, "opened_source", request.headers.get("user-agent"), fact.name);
  return Response.json({
    fact,
    document: {
      doc_type: doc.doc_type,
      doc_date: doc.doc_date,
      provider_text: doc.provider_text,
      mime: doc.mime,
      pages: doc.pages,
      legibility: doc.legibility,
    },
    transcript: page,
    fileUrl: signed?.data?.signedUrl ?? null,
  });
}
