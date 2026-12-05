import { z } from "zod";

// JSON schema for the extraction call (PLAN.md §8.1). Sent as a structured output,
// so the response is guaranteed to parse. Keep in sync with ExtractionResult in lib/types.ts.

const nullableString = z.string().nullable();

export const ExtractedFactSchema = z.object({
  category: z.enum([
    "diagnosis",
    "medication",
    "lab_result",
    "allergy",
    "procedure",
    "vital",
    "follow_up",
    "care_advice",
    "event",
  ]),
  name: z.string().describe("As written on the document, e.g. 'Tab. Amlodipine' or 'HbA1c'"),
  normalized_name: nullableString.describe(
    "Lowercase generic/canonical name used only for matching across documents, e.g. 'amlodipine', 'hba1c', 'ldl cholesterol', 'ischaemic stroke'",
  ),
  value: nullableString.describe("Result or finding as written, e.g. '7.4' or '152/94'"),
  unit: nullableString,
  dose: nullableString.describe("Medicines only, e.g. '10 mg'"),
  frequency: nullableString.describe("Medicines only, as written, e.g. '1-0-1 after food'"),
  status: z
    .enum(["started", "continued", "changed", "stopped", "mentioned"])
    .nullable()
    .describe("Medicines: what this document says happened to it. Others: 'mentioned' or null"),
  reference_range: nullableString.describe("Only if printed on the document"),
  lab_flag: z.enum(["H", "L"]).nullable().describe("Only if the document itself prints H/L"),
  date: nullableString.describe("YYYY-MM-DD if the document gives a date for this fact, else null"),
  page: z.number().int().describe("1-based page number where the quote appears"),
  quote: z
    .string()
    .describe("Exact text copied character-for-character from your transcript of that page, a short span that contains this fact"),
  legible: z.boolean().describe("false if any part of this fact was unreadable"),
});

export const ExtractionSchema = z.object({
  doc_type: z.enum([
    "discharge_summary",
    "prescription",
    "lab_report",
    "consultation_note",
    "bill",
    "other",
  ]),
  document_date: nullableString.describe("YYYY-MM-DD; Indian documents write dates day first (DD/MM/YYYY)"),
  provider_name: nullableString.describe("Hospital, clinic or lab name as written"),
  clinician_name: nullableString,
  legibility: z.enum(["good", "partial", "poor"]),
  pages: z.array(
    z.object({
      page: z.number().int(),
      transcript: z.string().describe("Word-for-word text of the page; unreadable words as [unclear]"),
    }),
  ),
  facts: z.array(ExtractedFactSchema),
});

export type Extraction = z.infer<typeof ExtractionSchema>;
export type ExtractedFact = z.infer<typeof ExtractedFactSchema>;
