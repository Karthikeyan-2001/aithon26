import type { SupabaseClient } from "@supabase/supabase-js";
import type { Extraction } from "./ai/schemas";
import { verifyFacts, verificationStats } from "./verify";
import type { ClinicianRequest, DocumentRow, Fact, Patient, Provider, Visit } from "./types";
import { COMPLETENESS_CATEGORIES } from "./types";

// Data access shared by API routes (via db()) and scripts (via createAdminClient()).
// Every function takes the Supabase client so it works in both places.

function must<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  if (result.data === null) throw new Error(`${what}: no data`);
  return result.data;
}

/** The demo has one patient: the first one created by the seed script. */
export async function getDemoPatient(sb: SupabaseClient): Promise<Patient | null> {
  const { data, error } = await sb.from("patient").select("*").order("id").limit(1).maybeSingle();
  if (error) throw new Error(`load patient: ${error.message}`);
  return data as Patient | null;
}

export function storagePathFor(patientId: number, sha256: string, mime: string): string {
  const ext = mime === "application/pdf" ? "pdf" : mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  return `patient-${patientId}/${sha256}.${ext}`;
}

function dayDiff(a: string, b: string): number {
  return Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 86_400_000;
}

function normName(s: string | null | undefined): string {
  return (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * Find the visit this document belongs to (same date ±1 day, preferring the same provider),
 * or create one from what the document says. "AI proposes the visit; caregiver confirms."
 */
export async function matchOrCreateVisit(
  sb: SupabaseClient,
  patientId: number,
  extraction: Extraction,
): Promise<number | null> {
  const date = extraction.document_date;
  if (!date) return null;

  const visits = must(
    await sb.from("visit").select("*, provider(*)").eq("patient_id", patientId),
    "load visits",
  ) as Array<Visit & { provider: Provider | null }>;

  const docProvider = normName(extraction.provider_name);
  const sameDay = visits.filter((v) => v.date && dayDiff(v.date, date) <= 1);
  const best =
    sameDay.find((v) => {
      const p = normName(v.provider?.name);
      return p && docProvider && (p.includes(docProvider) || docProvider.includes(p.split(" ")[0]));
    }) ?? sameDay[0];
  if (best) return best.id;

  // No match: find or create the provider, then a new visit.
  let providerId: number | null = null;
  if (extraction.provider_name) {
    const providers = must(await sb.from("provider").select("*"), "load providers") as Provider[];
    const existing = providers.find((p) => {
      const n = normName(p.name);
      return n.includes(docProvider) || docProvider.includes(n);
    });
    if (existing) providerId = existing.id;
    else {
      const kind = extraction.doc_type === "lab_report" ? "lab" : extraction.doc_type === "discharge_summary" ? "hospital" : "clinic";
      const created = must(
        await sb.from("provider").insert({ name: extraction.provider_name, kind }).select("id").single(),
        "create provider",
      ) as { id: number };
      providerId = created.id;
    }
  }
  const visit = must(
    await sb
      .from("visit")
      .insert({ patient_id: patientId, provider_id: providerId, date, kind: extraction.doc_type, note: "Added from an uploaded record" })
      .select("id")
      .single(),
    "create visit",
  ) as { id: number };
  return visit.id;
}

/** Write an extraction onto a document row and replace its facts. Returns verification stats. */
export async function saveExtraction(
  sb: SupabaseClient,
  doc: Pick<DocumentRow, "id" | "patient_id" | "visit_id">,
  extraction: Extraction,
  opts: { cached: boolean },
) {
  const visitId = doc.visit_id ?? (await matchOrCreateVisit(sb, doc.patient_id, extraction));
  const facts = verifyFacts(extraction);

  const del = await sb.from("fact").delete().eq("document_id", doc.id);
  if (del.error) throw new Error(`clear facts: ${del.error.message}`);

  if (facts.length) {
    const ins = await sb.from("fact").insert(
      facts.map((f) => ({
        document_id: doc.id,
        visit_id: visitId,
        category: f.category,
        name: f.name,
        normalized_name: f.normalized_name,
        value: f.value,
        unit: f.unit,
        dose: f.dose,
        frequency: f.frequency,
        status: f.status,
        reference_range: f.reference_range,
        lab_flag: f.lab_flag,
        fact_date: f.date,
        page: f.matched_page ?? f.page,
        quote: f.quote,
        verified: f.verified,
        legible: f.legible,
      })),
    );
    if (ins.error) throw new Error(`insert facts: ${ins.error.message}`);
  }

  const upd = await sb
    .from("document")
    .update({
      visit_id: visitId,
      doc_type: extraction.doc_type,
      doc_date: extraction.document_date,
      provider_text: extraction.provider_name,
      legibility: extraction.legibility,
      pages: extraction.pages.length,
      transcript: extraction.pages,
      status: "ready",
      cached: opts.cached,
      error: null,
    })
    .eq("id", doc.id);
  if (upd.error) throw new Error(`update document: ${upd.error.message}`);

  return { visitId, ...verificationStats(facts) };
}

export async function cacheExtraction(sb: SupabaseClient, sha256: string, extraction: Extraction) {
  const { error } = await sb.from("extraction_cache").upsert({ sha256, result: extraction });
  if (error) throw new Error(`cache extraction: ${error.message}`);
}

export async function getCachedExtraction(sb: SupabaseClient, sha256: string): Promise<Extraction | null> {
  const { data, error } = await sb.from("extraction_cache").select("result").eq("sha256", sha256).maybeSingle();
  if (error) throw new Error(`read cache: ${error.message}`);
  return (data?.result as Extraction | undefined) ?? null;
}

// ---------- Timeline (caregiver home) ----------

export interface TimelineVisit extends Visit {
  provider: Provider | null;
  documents: Array<Pick<DocumentRow, "id" | "doc_type" | "doc_date" | "status" | "legibility" | "cached" | "mime">>;
  completeness: Record<(typeof COMPLETENESS_CATEGORIES)[number], boolean>;
  factCount: number;
  unverified: number;
  illegible: number;
}

export interface Timeline {
  patient: Patient;
  visits: TimelineVisit[];
  gaps: number[]; // visit ids (past visits) with no record
  requests: ClinicianRequest[]; // doctor requests not yet marked seen, newest first
}

export async function getTimeline(sb: SupabaseClient, patientId: number): Promise<Omit<Timeline, "patient">> {
  const [visitsRes, docsRes] = await Promise.all([
    sb.from("visit").select("*, provider(*)").eq("patient_id", patientId).order("date", { ascending: true }),
    sb.from("document").select("id, visit_id, doc_type, doc_date, status, legibility, cached, mime").eq("patient_id", patientId).order("id"),
  ]);
  const visits = must(visitsRes, "load visits") as Array<Visit & { provider: Provider | null }>;
  const docs = must(docsRes, "load documents") as Array<TimelineVisit["documents"][number] & { visit_id: number | null }>;

  const docIds = docs.map((d) => d.id);
  const facts = docIds.length
    ? (must(
        await sb.from("fact").select("visit_id, category, verified, legible").in("document_id", docIds),
        "load facts",
      ) as Array<Pick<Fact, "visit_id" | "category" | "verified" | "legible">>)
    : [];

  const result: TimelineVisit[] = visits.map((v) => {
    const vf = facts.filter((f) => f.visit_id === v.id);
    const completeness = Object.fromEntries(
      COMPLETENESS_CATEGORIES.map((c) => [c, vf.some((f) => f.category === c)]),
    ) as TimelineVisit["completeness"];
    return {
      ...v,
      documents: docs.filter((d) => d.visit_id === v.id),
      completeness,
      factCount: vf.length,
      unverified: vf.filter((f) => !f.verified).length,
      illegible: vf.filter((f) => !f.legible).length,
    };
  });

  const gaps = result.filter((v) => !v.upcoming && v.documents.length === 0).map((v) => v.id);
  return { visits: result, gaps, requests: await getOpenRequests(sb, patientId) };
}

/** Doctor requests (from any of this patient's shares) the caregiver has not marked as seen. */
export async function getOpenRequests(sb: SupabaseClient, patientId: number): Promise<ClinicianRequest[]> {
  const { data: briefs } = await sb.from("brief").select("id").eq("patient_id", patientId);
  if (!briefs?.length) return [];
  const { data: shares } = await sb.from("share").select("id").in("brief_id", briefs.map((b) => b.id));
  if (!shares?.length) return [];
  const { data } = await sb
    .from("clinician_request")
    .select("*")
    .in("share_id", shares.map((s) => s.id))
    .is("seen_at", null)
    .order("created_at", { ascending: false });
  return (data ?? []) as ClinicianRequest[];
}
