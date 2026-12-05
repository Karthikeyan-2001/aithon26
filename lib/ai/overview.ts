import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { BriefContent, OverviewSentence } from "../brief";
import { CLAUDE_MODEL } from "../config";
import { anthropic } from "./client";

// PLAN.md §8.4: a 3–5 sentence overview written only from the aggregated brief.
// Every sentence must cite fact ids; sentences without a valid citation are dropped by code.

const OverviewSchema = z.object({
  sentences: z.array(
    z.object({
      text: z.string(),
      fact_ids: z.array(z.number().int()),
    }),
  ),
});

const SYSTEM = `You write the opening overview of a patient-held history handover that a family caregiver gives to a new doctor.

Rules:
- Use only the facts in the JSON you are given. Every sentence must list the fact_ids it is based on.
- State what the records say, with dates and sources. Do not interpret, judge trends ("improving", "worsening", "well controlled"), diagnose, or recommend anything.
- Mention documented disagreements between records and missing records plainly, as things to check, without saying which record is right.
- 3 to 5 short sentences. Plain English. No headings, no lists.`;

export async function writeOverview(brief: BriefContent): Promise<OverviewSentence[] | null> {
  // Compact input: only what the overview needs, with fact ids.
  const ids = (sources: { factId: number }[]) => sources.map((s) => s.factId);
  const input = {
    patient: brief.patient,
    preparedFor: `${brief.careMoment}${brief.specialty ? ` (${brief.specialty})` : ""}`,
    alerts: brief.alerts.map((a) => ({ kind: a.kind, text: a.text, fact_ids: ids(a.sources) })),
    conditions: brief.conditions.map((c) => ({ text: c.text, first_documented: c.date, fact_ids: ids(c.sources) })),
    current_medicines: brief.medications.current.map((m) => ({
      name: m.name, dose: m.latest.dose, frequency: m.latest.frequency, as_of: m.latest.date, by: m.latest.provider, fact_ids: ids(m.history.map((h) => h.source)),
    })),
    stopped_medicines: brief.medications.stopped.map((m) => ({ name: m.name, as_of: m.latest.date, fact_ids: ids(m.history.map((h) => h.source)) })),
    measurements: brief.measurements.slice(0, 6).map((m) => ({
      name: m.name, values: m.values.map((v) => `${v.value ?? "?"}${v.unit ? ` ${v.unit}` : ""} (${v.date ?? "no date"})`), fact_ids: ids(m.values.map((v) => v.source)),
    })),
    events: brief.events.map((e) => ({ text: e.text, date: e.date, fact_ids: ids(e.sources) })),
    follow_ups: brief.followUps.map((f) => ({ text: f.text, date: f.date, fact_ids: ids(f.sources) })),
  };

  try {
    const response = await anthropic().beta.messages.parse({
      model: CLAUDE_MODEL,
      max_tokens: 4000,
      system: SYSTEM,
      messages: [{ role: "user", content: `Handover data:\n${JSON.stringify(input)}` }],
      output_config: { effort: "low", format: betaZodOutputFormat(OverviewSchema) },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) return null;

    const valid = new Set(Object.keys(brief.factCategories).map(Number));
    const sentences = response.parsed_output.sentences
      .map((s) => ({ text: s.text.trim(), factIds: s.fact_ids.filter((id) => valid.has(id)) }))
      .filter((s) => s.text && s.factIds.length > 0);
    return sentences.length ? sentences.slice(0, 5) : null;
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      console.error("overview:", err.status, err.message);
      return null;
    }
    throw err;
  }
}
