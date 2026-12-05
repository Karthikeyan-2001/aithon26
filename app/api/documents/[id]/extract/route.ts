import { connection } from "next/server";
import { extractDocument, ExtractionError } from "@/lib/ai/extract";
import type { Extraction } from "@/lib/ai/schemas";
import { apiError } from "@/lib/api";
import { aiMode, STORAGE_BUCKET } from "@/lib/config";
import { sha256Hex } from "@/lib/ids";
import { cacheExtraction, getCachedExtraction, getDemoPatient, saveExtraction } from "@/lib/records";
import { db } from "@/lib/supabase";
import type { DocumentRow, Fact } from "@/lib/types";

export const maxDuration = 120;

const LIVE_TIMEOUT_MS = 90_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`timed out after ${ms / 1000} s`)), ms)),
  ]);
}

// POST /api/documents/:id/extract → reads the uploaded file with Claude, saves facts.
// Returns { document, facts, stats }. On a Claude failure it falls back to the extraction cache
// (same file hash) and marks the document `cached: true`; with no cache entry it returns 502.
export async function POST(_request: Request, ctx: RouteContext<"/api/documents/[id]/extract">) {
  await connection();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return apiError(400, "Bad document id.");

  const sb = db();
  const patient = await getDemoPatient(sb);
  const { data: doc } = await sb
    .from("document")
    .select("*")
    .eq("id", id)
    .eq("patient_id", patient?.id ?? -1)
    .maybeSingle<DocumentRow>();
  if (!doc) return apiError(404, "Document not found.");
  if (!doc.storage_path || !doc.mime) return apiError(409, "Document has no file.");

  const file = await sb.storage.from(STORAGE_BUCKET).download(doc.storage_path);
  if (file.error || !file.data) return apiError(409, "The file has not been uploaded yet.");
  const data = Buffer.from(await file.data.arrayBuffer());
  const sha = sha256Hex(data);

  await sb.from("document").update({ status: "reading", error: null, sha256: sha }).eq("id", id);

  let extraction: Extraction | null = null;
  let cached = false;
  let failure: string | null = null;

  if (aiMode() === "cached") {
    extraction = await getCachedExtraction(sb, sha);
    cached = true;
    if (!extraction) failure = "Offline mode: no saved reading for this file.";
  } else {
    try {
      const out = await withTimeout(extractDocument({ data, mime: doc.mime }), LIVE_TIMEOUT_MS);
      extraction = out.extraction;
      await cacheExtraction(sb, sha, extraction);
    } catch (err) {
      const reason = err instanceof ExtractionError ? err.message : err instanceof Error ? err.message : "unknown error";
      console.error(`extract document ${id}:`, reason);
      extraction = await getCachedExtraction(sb, sha);
      cached = true;
      if (!extraction) failure = `Could not read this record (${reason}). Try a clearer photo.`;
    }
  }

  if (!extraction) {
    await sb.from("document").update({ status: "failed", error: failure }).eq("id", id);
    return apiError(502, failure ?? "Could not read this record.");
  }

  const stats = await saveExtraction(sb, doc, extraction, { cached });

  const [{ data: document }, { data: facts }] = await Promise.all([
    sb.from("document").select("*").eq("id", id).single<DocumentRow>(),
    sb.from("fact").select("*").eq("document_id", id).order("id").returns<Fact[]>(),
  ]);
  return Response.json({ document, facts: facts ?? [], stats });
}
