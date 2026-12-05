// Run the extraction pipeline on one local file, without the database.
// Usage: npm run try-extract -- seed/documents/v5-lab-report.pdf
// Writes the full result to seed/extractions/<file-name>.json (used later to fill the cache).

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { extractDocument } from "../lib/ai/extract";
import { sha256Hex } from "../lib/ids";
import { verificationStats, verifyFacts } from "../lib/verify";

const MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".heic": "image/heic",
};

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: npm run try-extract -- <path-to-pdf-or-image>");
    process.exit(1);
  }
  const mime = MIME[extname(file).toLowerCase()];
  if (!mime) throw new Error(`Unknown file type: ${file}`);

  const data = readFileSync(file);
  console.log(`Reading ${basename(file)} (${(data.length / 1024).toFixed(0)} KB, ${mime})…`);

  const out = await extractDocument({ data, mime });
  const facts = verifyFacts(out.extraction);
  const stats = verificationStats(facts);
  const e = out.extraction;

  console.log(
    `\n${e.doc_type} · ${e.document_date ?? "no date"} · ${e.provider_name ?? "no provider"} · legibility ${e.legibility}`,
  );
  console.log(
    `${out.model}${out.servedByFallback ? " (fallback)" : ""} · ${(out.ms / 1000).toFixed(1)} s · ${out.inputTokens} in / ${out.outputTokens} out tokens`,
  );
  console.log(
    `Facts: ${stats.total} · verified ${stats.verified} · unverified ${stats.unverified} · illegible ${stats.illegible}\n`,
  );
  for (const f of facts) {
    const mark = f.verified ? "✓" : "✗";
    const detail = [f.value, f.unit, f.dose, f.frequency, f.status, f.lab_flag].filter(Boolean).join(" ");
    console.log(`${mark} [${f.category}] ${f.name}${detail ? ` — ${detail}` : ""}${f.legible ? "" : " (unclear)"}`);
    if (!f.verified) console.log(`    quote not found: "${f.quote}"`);
  }

  mkdirSync("seed/extractions", { recursive: true });
  const outPath = join("seed/extractions", `${basename(file, extname(file))}.json`);
  writeFileSync(
    outPath,
    JSON.stringify({ file: basename(file), sha256: sha256Hex(data), mime, model: out.model, extraction: e }, null, 2),
  );
  console.log(`\nSaved ${outPath}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? `${err.name}: ${err.message}` : err);
  process.exit(1);
});
