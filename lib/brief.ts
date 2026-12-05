import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocType, DocumentRow, Fact, FactCategory, Patient, Provider, ShareScope, Visit } from "./types";

// PLAN.md §8.4: deterministic handover brief. Code does all aggregation; the AI only writes an
// optional overview whose sentences must cite fact ids. Nothing here interprets or advises:
// it only groups, orders and compares what the documents say.

export interface SourceRef {
  factId: number;
  documentId: number;
  docType: DocType | null;
  date: string | null;
  provider: string | null;
  page: number | null;
  verified: boolean;
  legible: boolean;
}

export interface MedEntry {
  date: string | null;
  provider: string | null;
  name: string;
  dose: string | null;
  frequency: string | null;
  status: Fact["status"];
  source: SourceRef;
}

export interface MedRow {
  key: string;
  name: string;
  latest: MedEntry;
  history: MedEntry[];
  doseChanges: string[];
  /** Most recent dose actually written on any record (handwritten prescriptions often omit it). */
  lastDose: { dose: string; date: string | null; provider: string | null; stopped: boolean } | null;
  flagged: boolean;
}

export interface MeasurementRow {
  key: string;
  name: string;
  category: "lab_result" | "vital";
  values: Array<{ date: string | null; value: string | null; unit: string | null; flag: "H" | "L" | null; range: string | null; source: SourceRef }>;
}

export interface ListItem {
  key: string;
  text: string;
  date: string | null;
  category: FactCategory;
  sources: SourceRef[];
}

export interface Alert {
  kind: "allergy" | "disagreement" | "gap" | "unclear";
  text: string;
  category: FactCategory | null; // scope that must be shared for this alert to show
  sources: SourceRef[];
}

export interface CoverageDoc {
  id: number;
  docType: DocType | null;
  date: string | null;
  categories: FactCategory[];
}

export interface OverviewSentence {
  text: string;
  factIds: number[];
}

export interface BriefContent {
  patient: Pick<Patient, "name" | "age" | "sex" | "caregiver_name" | "caregiver_relation">;
  careMoment: string;
  specialty: string | null;
  generatedAt: string;
  overview: OverviewSentence[] | null;
  alerts: Alert[];
  allergies: ListItem[];
  medications: { current: MedRow[]; stopped: MedRow[] };
  conditions: ListItem[];
  measurements: MeasurementRow[];
  events: ListItem[];
  followUps: ListItem[];
  careAdvice: ListItem[];
  coverage: Array<{
    date: string | null;
    provider: string | null;
    records: number;
    upcoming: boolean;
    /** Records of this visit with the categories of what was read from them (absent on briefs made before this field). */
    documents?: CoverageDoc[];
  }>;
  stats: { documents: number; facts: number; verified: number; unclear: number; providers: number };
  /** Every fact id the brief cites, with its category (used to scope shares and source lookups). */
  factCategories: Record<string, FactCategory>;
}

type FactRow = Fact & { document: Pick<DocumentRow, "id" | "doc_type" | "doc_date" | "provider_text" | "visit_id"> };

// Keys are compared after lowercasing and turning hyphens/underscores into spaces.
const LAB_SYNONYMS: Record<string, string> = {
  fbs: "fasting blood sugar",
  "fasting blood glucose": "fasting blood sugar",
  ppbs: "post prandial blood sugar",
  "postprandial blood sugar": "post prandial blood sugar",
  "pp blood sugar": "post prandial blood sugar",
  "post prandial blood glucose": "post prandial blood sugar",
  "fasting blood sugar (fbs)": "fasting blood sugar",
  "fasting plasma glucose": "fasting blood sugar",
  "blood pressure": "bp",
  "hba1c %": "hba1c",
};

const MEASUREMENT_LABEL: Record<string, string> = {
  bp: "Blood pressure",
  hba1c: "HbA1c",
  "fasting blood sugar": "Fasting blood sugar",
  "post prandial blood sugar": "Post-prandial blood sugar",
};

function keyOf(f: Pick<Fact, "normalized_name" | "name">): string {
  const k = (f.normalized_name || f.name)
    .toLowerCase()
    .replace(/^(tab|cap|inj|syp)[.:]?\s*/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return LAB_SYNONYMS[k] ?? k;
}

function dateOf(f: FactRow, visits: Map<number, Visit>): string | null {
  return f.fact_date ?? f.document.doc_date ?? (f.visit_id ? visits.get(f.visit_id)?.date ?? null : null);
}

function byDate<T extends { date: string | null }>(a: T, b: T): number {
  return (a.date ?? "9999").localeCompare(b.date ?? "9999");
}

export async function buildBrief(
  sb: SupabaseClient,
  patient: Patient,
  opts: { careMoment: string; specialty: string | null },
): Promise<BriefContent> {
  const [visitsRes, docsRes] = await Promise.all([
    sb.from("visit").select("*, provider(*)").eq("patient_id", patient.id).order("date"),
    sb.from("document").select("id, doc_type, doc_date, provider_text, visit_id, status").eq("patient_id", patient.id),
  ]);
  if (visitsRes.error) throw new Error(visitsRes.error.message);
  if (docsRes.error) throw new Error(docsRes.error.message);
  const visitRows = visitsRes.data as Array<Visit & { provider: Provider | null }>;
  const docs = (docsRes.data as Array<DocumentRow>).filter((d) => d.status === "ready");
  const visits = new Map(visitRows.map((v) => [v.id, v]));
  const providerOf = (f: FactRow) =>
    (f.visit_id ? visits.get(f.visit_id)?.provider?.name : null) ?? f.document.provider_text ?? null;

  const factsRes = docs.length
    ? await sb
        .from("fact")
        .select("*, document(id, doc_type, doc_date, provider_text, visit_id)")
        .in("document_id", docs.map((d) => d.id))
        .order("id")
    : { data: [], error: null };
  if (factsRes.error) throw new Error(factsRes.error.message);
  const facts = (factsRes.data as FactRow[]).filter((f) => f.caregiver_check !== "wrong");

  const src = (f: FactRow): SourceRef => ({
    factId: f.id,
    documentId: f.document_id,
    docType: f.document.doc_type,
    date: dateOf(f, visits),
    provider: providerOf(f),
    page: f.page,
    verified: f.verified,
    legible: f.legible,
  });

  const alerts: Alert[] = [];

  // ---- Medicines ----
  const medGroups = new Map<string, FactRow[]>();
  for (const f of facts.filter((x) => x.category === "medication")) {
    const k = keyOf(f);
    medGroups.set(k, [...(medGroups.get(k) ?? []), f]);
  }
  const current: MedRow[] = [];
  const stopped: MedRow[] = [];
  for (const [key, group] of medGroups) {
    const history: MedEntry[] = group
      .map((f) => ({
        date: f.document.doc_date ?? dateOf(f, visits),
        provider: providerOf(f),
        name: f.name.replace(/^(tab|cap)[.:]?\s*/i, "Tab. "),
        dose: f.dose,
        frequency: f.frequency,
        status: f.status,
        source: src(f),
      }))
      .sort(byDate);
    const latest = history[history.length - 1];

    // Dose changes between consecutive documented doses.
    const doseChanges: string[] = [];
    const dosed = history.filter((h) => h.dose);
    for (let i = 1; i < dosed.length; i++) {
      if (dosed[i].dose !== dosed[i - 1].dose) doseChanges.push(`${dosed[i - 1].dose} → ${dosed[i].dose}`);
    }

    // Disagreement: documented as stopped, later listed as taken by a different provider.
    let flagged = false;
    const stopIdx = history.findIndex((h) => h.status === "stopped");
    if (stopIdx >= 0) {
      const later = history.slice(stopIdx + 1).find(
        (h) => h.status !== "stopped" && h.provider !== history[stopIdx].provider,
      );
      if (later) {
        flagged = true;
        const stop = history[stopIdx];
        alerts.push({
          kind: "disagreement",
          category: "medication",
          text: `${capitalise(key)}: recorded as stopped (${stop.provider ?? "unknown provider"}, ${fmt(stop.date)}), listed again (${later.provider ?? "unknown provider"}, ${fmt(later.date)}).`,
          sources: [stop.source, later.source],
        });
      }
    }
    // Disagreement inside one document: the same medicine listed twice with different instructions.
    const byDoc = new Map<number, MedEntry[]>();
    for (const h of history) byDoc.set(h.source.documentId, [...(byDoc.get(h.source.documentId) ?? []), h]);
    for (const entries of byDoc.values()) {
      const variants = new Set(entries.map((e) => `${e.dose ?? ""}|${e.frequency ?? ""}`));
      if (entries.length > 1 && variants.size > 1) {
        alerts.push({
          kind: "disagreement",
          category: "medication",
          text: `${capitalise(key)}: listed ${entries.length} times on the same ${entries[0].source.docType === "prescription" ? "prescription" : "record"} (${fmt(entries[0].date)}) with different instructions: ${entries.map((e) => [e.dose, e.frequency].filter(Boolean).join(" ") || "no dose").join(" / ")}.`,
          sources: entries.map((e) => e.source),
        });
      }
    }

    const lastDosed = dosed[dosed.length - 1];
    const row: MedRow = {
      key,
      name: capitalise(key),
      latest,
      history,
      doseChanges,
      lastDose: lastDosed?.dose
        ? { dose: lastDosed.dose, date: lastDosed.date, provider: lastDosed.provider, stopped: lastDosed.status === "stopped" }
        : null,
      flagged,
    };
    (latest.status === "stopped" ? stopped : current).push(row);
  }
  current.sort((a, b) => Number(b.flagged) - Number(a.flagged) || a.key.localeCompare(b.key));

  // ---- Allergies, conditions, events, follow-up, advice ----
  const listOf = (cats: FactCategory[], dedupe: boolean): ListItem[] => {
    const items = new Map<string, ListItem>();
    for (const f of facts.filter((x) => cats.includes(x.category))) {
      const k = dedupe ? `${f.category}:${keyOf(f)}` : `${f.id}`;
      const text = [f.name, f.value && !f.name.toLowerCase().includes(f.value.toLowerCase()) ? f.value : null]
        .filter(Boolean)
        .join(": ");
      const existing = items.get(k);
      if (existing) {
        existing.sources.push(src(f));
        if (!existing.date || (dateOf(f, visits) ?? "9999") < existing.date) existing.date = dateOf(f, visits);
      } else items.set(k, { key: k, text, date: dateOf(f, visits), category: f.category, sources: [src(f)] });
    }
    return [...items.values()].sort(byDate);
  };
  const allergies = listOf(["allergy"], true);
  const conditions = listOf(["diagnosis"], true);
  const events = listOf(["event", "procedure"], false);
  const followUps = listOf(["follow_up"], false);
  const careAdvice = listOf(["care_advice"], false);

  for (const a of allergies) {
    alerts.unshift({ kind: "allergy", category: "allergy", text: `Allergy documented: ${a.text}`, sources: a.sources });
  }

  // ---- Lab results and vitals over time ----
  const mGroups = new Map<string, MeasurementRow>();
  for (const f of facts.filter((x) => x.category === "lab_result" || x.category === "vital")) {
    const k = keyOf(f);
    const row = mGroups.get(k) ?? { key: k, name: f.name, category: f.category as "lab_result" | "vital", values: [] };
    const date = dateOf(f, visits);
    const dup = row.values.find((v) => v.date === date && v.value === f.value);
    if (dup) {
      if (!dup.flag && f.lab_flag) Object.assign(dup, { flag: f.lab_flag, range: f.reference_range ?? dup.range, source: src(f) });
    } else {
      row.values.push({ date, value: f.value, unit: f.unit, flag: f.lab_flag, range: f.reference_range, source: src(f) });
    }
    mGroups.set(k, row);
  }
  const measurements = [...mGroups.values()]
    .map((r) => ({ ...r, name: MEASUREMENT_LABEL[r.key] ?? r.name, values: r.values.sort(byDate) }))
    .sort((a, b) => b.values.length - a.values.length || a.name.localeCompare(b.name));

  // ---- Coverage and gaps ----
  const coverage = visitRows.map((v) => {
    const visitDocs = docs.filter((d) => d.visit_id === v.id);
    return {
      date: v.date,
      provider: v.provider?.name ?? null,
      records: visitDocs.length,
      upcoming: v.upcoming,
      documents: visitDocs.map((d) => ({
        id: d.id,
        docType: d.doc_type,
        date: d.doc_date,
        categories: [...new Set(facts.filter((f) => f.document_id === d.id).map((f) => f.category))],
      })),
    };
  });
  for (const c of coverage.filter((c) => !c.upcoming && c.records === 0)) {
    alerts.push({ kind: "gap", category: null, text: `No record available for the ${fmt(c.date)} visit (${c.provider ?? "unknown provider"}).`, sources: [] });
  }
  const unclear = facts.filter((f) => !f.legible);
  if (unclear.length) {
    alerts.push({
      kind: "unclear",
      category: null,
      text: `${unclear.length} item(s) could not be read clearly from handwriting; check the original.`,
      sources: unclear.map(src),
    });
  }

  const rank = (a: Alert) =>
    a.kind === "allergy" ? 0 : a.kind === "disagreement" ? (a.text.includes("listed again") ? 1 : 2) : a.kind === "gap" ? 3 : 4;
  alerts.sort((a, b) => rank(a) - rank(b));

  return {
    patient: {
      name: patient.name,
      age: patient.age,
      sex: patient.sex,
      caregiver_name: patient.caregiver_name,
      caregiver_relation: patient.caregiver_relation,
    },
    careMoment: opts.careMoment,
    specialty: opts.specialty,
    generatedAt: new Date().toISOString(),
    overview: null,
    alerts,
    allergies,
    medications: { current, stopped },
    conditions,
    measurements,
    events,
    followUps,
    careAdvice,
    coverage,
    stats: {
      documents: docs.length,
      facts: facts.length,
      verified: facts.filter((f) => f.verified).length,
      unclear: unclear.length,
      providers: new Set(visitRows.filter((v) => !v.upcoming).map((v) => v.provider_id)).size,
    },
    factCategories: Object.fromEntries(facts.map((f) => [String(f.id), f.category])),
  };
}

/** Remove everything the share's scopes do not allow (server-side, before sending to a clinician). */
export function scopeBrief(brief: BriefContent, scopes: ShareScope[]): BriefContent {
  const allow = new Set<FactCategory>(scopes);
  const okSources = (sources: SourceRef[]) => sources.filter((s) => allow.has(brief.factCategories[String(s.factId)]));
  return {
    ...brief,
    overview:
      brief.overview?.filter((s) => s.factIds.every((id) => allow.has(brief.factCategories[String(id)]))) ?? null,
    alerts: brief.alerts
      .filter((a) => a.category === null || allow.has(a.category))
      .map((a) => ({ ...a, sources: okSources(a.sources) })),
    allergies: allow.has("allergy") ? brief.allergies : [],
    medications: allow.has("medication") ? brief.medications : { current: [], stopped: [] },
    conditions: allow.has("diagnosis") ? brief.conditions : [],
    measurements: brief.measurements.filter((m) => allow.has(m.category)),
    events: brief.events.filter((e) => allow.has(e.category)),
    followUps: allow.has("follow_up") ? brief.followUps : [],
    careAdvice: allow.has("care_advice") ? brief.careAdvice : [],
    // A record is shown to the doctor only if something shared was read from it.
    coverage: brief.coverage.map((c) => ({
      ...c,
      documents: c.documents?.filter((d) => d.categories.some((cat) => allow.has(cat))),
    })),
    factCategories: Object.fromEntries(
      Object.entries(brief.factCategories).filter(([, c]) => allow.has(c)),
    ),
  };
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function fmt(iso: string | null): string {
  if (!iso) return "date unknown";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${y}`;
}
