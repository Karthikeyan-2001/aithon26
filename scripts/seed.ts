// Seeds the demo (PLAN.md §9): one patient, providers, 7 visits, the pre-uploaded records
// (files in Storage + extracted facts), and the extraction cache.
//
//   npm run seed              # only if the database is empty
//   npm run seed -- --reset   # wipe demo data (keeps the extraction cache) and seed again
//
// Visit 6's prescription is NOT pre-uploaded: it is uploaded live in the demo.
// If its photo has been extracted before (seed/extractions/v6-prescription.json), the result is
// put in the cache so the live upload can fall back to it.

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { extractDocument } from "../lib/ai/extract";
import type { Extraction } from "../lib/ai/schemas";
import { STORAGE_BUCKET } from "../lib/config";
import { sha256Hex } from "../lib/ids";
import { cacheExtraction, saveExtraction, storagePathFor } from "../lib/records";
import { createAdminClient } from "../lib/supabase-admin";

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

function findFile(stem: string): string | null {
  const match = readdirSync(DOCS_DIR).find((f) => f.slice(0, -extname(f).length) === stem && MIME[extname(f).toLowerCase()]);
  return match ? join(DOCS_DIR, match) : null;
}

async function loadOrExtract(stem: string, file: string, data: Buffer, mime: string): Promise<Extraction> {
  const jsonPath = join(EXTRACTIONS_DIR, `${stem}.json`);
  const sha = sha256Hex(data);
  if (existsSync(jsonPath)) {
    const saved = JSON.parse(readFileSync(jsonPath, "utf8"));
    if (saved.sha256 === sha) return saved.extraction as Extraction;
    console.log(`  ${stem}: file changed since last extraction, reading it again…`);
  } else {
    console.log(`  ${stem}: no saved extraction, reading it with Claude…`);
  }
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

async function main() {
  const reset = process.argv.includes("--reset");
  const sb = createAdminClient();

  const { count } = await sb.from("patient").select("id", { count: "exact", head: true });
  if (count && !reset) {
    console.log("Database already has demo data. Run `npm run seed -- --reset` to wipe and reseed.");
    return;
  }
  if (reset) {
    console.log("Wiping demo data (extraction cache is kept)…");
    await wipe(sb);
  }

  console.log("Creating patient, providers and visits…");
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

  console.log("Uploading pre-existing records…");
  for (const [stem, visitKey] of Object.entries(SEEDED_DOCS)) {
    const file = findFile(stem);
    if (!file) {
      console.log(`  ${stem}: file not found in ${DOCS_DIR}, skipped`);
      continue;
    }
    const data = readFileSync(file);
    const mime = MIME[extname(file).toLowerCase()];
    const sha = sha256Hex(data);
    const extraction = await loadOrExtract(stem, file, data, mime);

    const path = storagePathFor(patient.id, sha, mime);
    const up = await sb.storage.from(STORAGE_BUCKET).upload(path, data, { contentType: mime, upsert: true });
    if (up.error) throw new Error(`upload ${stem}: ${up.error.message}`);

    const { data: doc, error } = await sb
      .from("document")
      .insert({ patient_id: patient.id, visit_id: visitIds[visitKey], storage_path: path, sha256: sha, mime, status: "reading" })
      .select("id, patient_id, visit_id")
      .single();
    if (error || !doc) throw new Error(`create document ${stem}: ${error?.message}`);

    const stats = await saveExtraction(sb, doc, extraction, { cached: false });
    await cacheExtraction(sb, sha, extraction);
    console.log(`  ${stem}: ${stats.total} facts (${stats.verified} verified, ${stats.illegible} unclear)`);
  }

  // Cache every saved extraction (including v6, which is uploaded live in the demo).
  if (existsSync(EXTRACTIONS_DIR)) {
    for (const f of readdirSync(EXTRACTIONS_DIR).filter((n) => n.endsWith(".json"))) {
      const saved = JSON.parse(readFileSync(join(EXTRACTIONS_DIR, f), "utf8"));
      if (saved.sha256 && saved.extraction) await cacheExtraction(sb, saved.sha256, saved.extraction);
    }
  }

  console.log(`\nDone. Patient id ${patient.id}; visit 4 has no record (gap); visit 6 is waiting for the live upload.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
