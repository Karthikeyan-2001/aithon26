// Shared types: mirror supabase/schema.sql. Change both together.

export type ProviderKind = "hospital" | "clinic" | "lab" | "specialist";
export type DocumentStatus = "uploaded" | "reading" | "ready" | "failed";
export type DocType =
  | "discharge_summary"
  | "prescription"
  | "lab_report"
  | "consultation_note"
  | "bill"
  | "other";
export type FactCategory =
  | "diagnosis"
  | "medication"
  | "lab_result"
  | "allergy"
  | "procedure"
  | "vital"
  | "follow_up"
  | "care_advice"
  | "event";
export type FactStatus = "started" | "continued" | "changed" | "stopped" | "mentioned";
export type AccessEvent = "viewed" | "opened_source" | "asked" | "requested";

/** The four categories from the brief's evidence, used for the completeness check. */
export const COMPLETENESS_CATEGORIES = [
  "diagnosis",
  "medication",
  "care_advice",
  "follow_up",
] as const satisfies readonly FactCategory[];

/** What a caregiver can choose to share. "discharge_summary" etc. are document types. */
export const SHARE_SCOPES = [
  "medication",
  "diagnosis",
  "allergy",
  "lab_result",
  "procedure",
  "event",
  "follow_up",
  "care_advice",
  "vital",
] as const satisfies readonly FactCategory[];
export type ShareScope = (typeof SHARE_SCOPES)[number];

export interface Patient {
  id: number;
  name: string;
  age: number | null;
  sex: string | null;
  caregiver_name: string | null;
  caregiver_relation: string | null;
  synthetic: boolean;
}

export interface Provider {
  id: number;
  name: string;
  kind: ProviderKind;
}

export interface Visit {
  id: number;
  patient_id: number;
  provider_id: number | null;
  date: string | null; // YYYY-MM-DD
  kind: string | null;
  note: string | null;
  upcoming: boolean;
}

export interface TranscriptPage {
  page: number;
  transcript: string;
}

export interface DocumentRow {
  id: number;
  patient_id: number;
  visit_id: number | null;
  storage_path: string | null;
  sha256: string | null;
  mime: string | null;
  pages: number | null;
  doc_type: DocType | null;
  doc_date: string | null;
  provider_text: string | null;
  legibility: "good" | "partial" | "poor" | null;
  status: DocumentStatus;
  transcript: TranscriptPage[] | null;
  summary: string | null;
  cached: boolean;
  error: string | null;
  created_at: string;
}

export interface Fact {
  id: number;
  document_id: number;
  visit_id: number | null;
  category: FactCategory;
  name: string;
  normalized_name: string | null;
  value: string | null;
  unit: string | null;
  dose: string | null;
  frequency: string | null;
  status: FactStatus | null;
  reference_range: string | null;
  lab_flag: "H" | "L" | null;
  fact_date: string | null;
  page: number | null;
  quote: string | null;
  verified: boolean;
  legible: boolean;
  caregiver_check: "ok" | "wrong" | null;
}

export interface Share {
  id: number;
  brief_id: number;
  token: string;
  scopes: ShareScope[];
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
}

export interface AccessLogEntry {
  id: number;
  share_id: number;
  at: string;
  event: AccessEvent;
  detail: string | null;
  user_agent_short: string | null;
}

export interface ClinicianRequest {
  id: number;
  share_id: number;
  text: string;
  created_at: string;
  seen_at: string | null;
}

/** Output of the extraction call (PLAN.md §8.1), before it is saved as rows. */
export interface ExtractionResult {
  doc_type: DocType;
  document_date: string | null;
  provider_name: string | null;
  clinician_name: string | null;
  legibility: "good" | "partial" | "poor";
  pages: TranscriptPage[];
  facts: Array<{
    category: FactCategory;
    name: string;
    normalized_name: string | null;
    value: string | null;
    unit: string | null;
    dose: string | null;
    frequency: string | null;
    status: FactStatus | null;
    reference_range: string | null;
    lab_flag: "H" | "L" | null;
    date: string | null;
    page: number;
    quote: string;
    legible: boolean;
  }>;
}

/** Standard error body for every API route. */
export interface ApiError {
  error: string;
}
