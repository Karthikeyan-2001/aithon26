// The demo's starting state (PLAN.md §9): one patient, providers, 7 visits, the pre-uploaded records
// (files in Storage + extracted facts) and the extraction cache. Used by scripts/seed.ts and by the
// PIN-protected reset API. Visit 6's prescription is NOT pre-uploaded: it is uploaded live.

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { extractDocument } from "./ai/extract";
import type { Extraction } from "./ai/schemas";
import { STORAGE_BUCKET } from "./config";
import { sha256Hex } from "./ids";
import { cacheExtraction, saveExtraction, storagePathFor } from "./records";

const DOCS_DIR = "seed/documents";
const EXTRACTIONS_DIR = "seed/extractions";

const MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

const PROVIDERS: Record<string, { name: string; kind: string }> = {
  arul: { name: "Arul Multispeciality Hospital", kind: "hospital" },
  nila: { name: "Nila Diagnostics", kind: "lab" },
  priya: { name: "Dr. Priya's Family Clinic", kind: "clinic" },
  neuro: { name: "Kovai Neuro Care (new neurologist)", kind: "specialist" },
};

const VISITS = [
  { key: "v1", provider: "arul", date: "2026-06-10", kind: "admission", note: "Admitted 6 Jun with stroke; discharged 10 Jun" },
  { key: "v2", provider: "nila", date: "2026-07-02", kind: "lab", note: "Blood tests" },
  { key: "v3", provider: "priya", date: "2026-07-20", kind: "consultation", note: "Family doctor review" },
  { key: "v4", provider: "arul", date: "2026-09-05", kind: "review", note: "Hospital review visit" },
  { key: "v5", provider: "nila", date: "2026-10-15", kind: "lab", note: "Repeat blood tests" },
  { key: "v6", provider: "priya", date: "2026-11-28", kind: "consultation", note: "Family doctor review" },
  { key: "v7", provider: "neuro", date: "2026-12-08", kind: "specialist", note: "First visit to a new neurologist", upcoming: true },
] as const;

/** Pre-uploaded records: file name stem in seed/documents → visit key. v6 is deliberately absent. */
const SEEDED_DOCS: Record<string, string> = {
  "v1-discharge-summary": "v1",
  "v1-inpatient-labs": "v1",
  "v2-lab-report": "v2",
  "v3-prescription": "v3",
  "v5-lab-report": "v5",
};

interface PreparedDoc {
  stem: string;
  visitKey: string;
  data: Buffer;
  mime: string;
  sha: string;
  extraction: Extraction;
}

function findFile(stem: string): string | null {
  const match = readdirSync(DOCS_DIR).find((f) => f.slice(0, -extname(f).length) === stem && MIME[extname(f).toLowerCase()]);
  return match ? join(DOCS_DIR, match) : null;
}

async function loadOrExtract(
  stem: string,
  file: string,
  data: Buffer,
  mime: string,
  allowExtract: boolean,
  log: (line: string) => void,
): Promise<Extraction> {
  const jsonPath = join(EXTRACTIONS_DIR, `${stem}.json`);
  const sha = sha256Hex(data);
  if (existsSync(jsonPath)) {
    const saved = JSON.parse(readFileSync(jsonPath, "utf8"));
    if (saved.sha256 === sha) return saved.extraction as Extraction;
  }
  if (!allowExtract) {
    throw new Error(`No saved reading matches ${stem}. Run \`npm run seed -- --reset\` from the laptop once.`);
  }
  log(`  ${stem}: reading it with Claude…`);
  const out = await extractDocument({ data, mime });
  writeFileSync(
    jsonPath,
    JSON.stringify({ file: file.split(/[\\/]/).pop(), sha256: sha, mime, model: out.model, extraction: out.extraction }, null, 2),
  );
  return out.extraction;
}

async function wipe(sb: SupabaseClient) {
  const { data: patients } = await sb.from("patient").select("id");
  for (const p of patients ?? []) {
    const folder = `patient-${p.id}`;
    const { data: files } = await sb.storage.from(STORAGE_BUCKET).list(folder, { limit: 1000 });
    if (files?.length) await sb.storage.from(STORAGE_BUCKET).remove(files.map((f) => `${folder}/${f.name}`));
  }
  // Cascades remove visits, documents, facts, briefs, shares, access logs and requests.
  for (const table of ["patient", "provider"]) {
    const { error } = await sb.from(table).delete().gt("id", 0);
    if (error) throw new Error(`wipe ${table}: ${error.message}`);
  }
}

export async function hasDemoData(sb: SupabaseClient): Promise<boolean> {
  const { count } = await sb.from("patient").select("id", { count: "exact", head: true });
  return Boolean(count);
}

/**
 * Wipe the demo data (the extraction cache is kept) and rebuild the starting state.
 * Every file and saved reading is loaded BEFORE anything is deleted, so a missing file
 * can't leave the demo half-empty. With allowExtract=false Claude is never called.
 */
export async function resetDemo(
  sb: SupabaseClient,
  { allowExtract, log = () => {} }: { allowExtract: boolean; log?: (line: string) => void },
): Promise<{ patientId: number; records: number }> {
  const prepared: PreparedDoc[] = [];
  for (const [stem, visitKey] of Object.entries(SEEDED_DOCS)) {
    const file = findFile(stem);
    if (!file) {
      log(`  ${stem}: file not found in ${DOCS_DIR}, skipped`);
      continue;
    }
    const data = readFileSync(file);
    const mime = MIME[extname(file).toLowerCase()];
    const extraction = await loadOrExtract(stem, file, data, mime, allowExtract, log);
    prepared.push({ stem, visitKey, data, mime, sha: sha256Hex(data), extraction });
  }
  if (!prepared.length) throw new Error(`No seed documents found in ${DOCS_DIR}.`);

  log("Wiping demo data (extraction cache is kept)…");
  await wipe(sb);

  log("Creating patient, providers and visits…");
  const { data: patient, error: pErr } = await sb
    .from("patient")
    .insert({ name: "Rajan K.", age: 64, sex: "Male", caregiver_name: "Meena", caregiver_relation: "daughter", synthetic: true })
    .select("id")
    .single();
  if (pErr || !patient) throw new Error(`create patient: ${pErr?.message}`);

  const providerIds: Record<string, number> = {};
  for (const [key, p] of Object.entries(PROVIDERS)) {
    const { data, error } = await sb.from("provider").insert(p).select("id").single();
    if (error || !data) throw new Error(`create provider: ${error?.message}`);
    providerIds[key] = data.id;
  }

  const visitIds: Record<string, number> = {};
  for (const v of VISITS) {
    const { data, error } = await sb
      .from("visit")
      .insert({
        patient_id: patient.id,
        provider_id: providerIds[v.provider],
        date: v.date,
        kind: v.kind,
        note: v.note,
        upcoming: "upcoming" in v ? v.upcoming : false,
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(`create visit: ${error?.message}`);
    visitIds[v.key] = data.id;
  }

  log("Uploading pre-existing records…");
  for (const d of prepared) {
    const path = storagePathFor(patient.id, d.sha, d.mime);
    const up = await sb.storage.from(STORAGE_BUCKET).upload(path, d.data, { contentType: d.mime, upsert: true });
    if (up.error) throw new Error(`upload ${d.stem}: ${up.error.message}`);

    const { data: doc, error } = await sb
      .from("document")
      .insert({ patient_id: patient.id, visit_id: visitIds[d.visitKey], storage_path: path, sha256: d.sha, mime: d.mime, status: "reading" })
      .select("id, patient_id, visit_id")
      .single();
    if (error || !doc) throw new Error(`create document ${d.stem}: ${error?.message}`);

    const stats = await saveExtraction(sb, doc, d.extraction, { cached: false });
    await cacheExtraction(sb, d.sha, d.extraction);
    log(`  ${d.stem}: ${stats.total} facts (${stats.verified} verified, ${stats.illegible} unclear)`);
  }

  // Cache every saved extraction (including v6, which is uploaded live in the demo).
  if (existsSync(EXTRACTIONS_DIR)) {
    for (const f of readdirSync(EXTRACTIONS_DIR).filter((n) => n.endsWith(".json"))) {
      const saved = JSON.parse(readFileSync(join(EXTRACTIONS_DIR, f), "utf8"));
      if (saved.sha256 && saved.extraction) await cacheExtraction(sb, saved.sha256, saved.extraction);
    }
  }

  return { patientId: patient.id, records: prepared.length };
}
