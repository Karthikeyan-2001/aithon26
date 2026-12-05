// Seeds the demo (see lib/seed-demo.ts).
//
//   npm run seed              # only if the database is empty
//   npm run seed -- --reset   # wipe demo data (keeps the extraction cache) and seed again

import { hasDemoData, resetDemo } from "../lib/seed-demo";
import { createAdminClient } from "../lib/supabase-admin";

async function main() {
  const sb = createAdminClient();
  if (!process.argv.includes("--reset") && (await hasDemoData(sb))) {
    console.log("Database already has demo data. Run `npm run seed -- --reset` to wipe and reseed.");
    return;
  }
  const { patientId } = await resetDemo(sb, { allowExtract: true, log: (line) => console.log(line) });
  console.log(`\nDone. Patient id ${patientId}; visit 4 has no record (gap); visit 6 is waiting for the live upload.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
