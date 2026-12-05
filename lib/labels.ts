// Human-readable labels shared by caregiver and clinician screens. Safe for client components.

import type { DocType, FactCategory } from "./types";

export const DOC_TYPE_LABEL: Record<DocType, string> = {
  discharge_summary: "Discharge summary",
  prescription: "Prescription",
  lab_report: "Lab report",
  consultation_note: "Consultation note",
  bill: "Bill",
  other: "Other record",
};

export const CATEGORY_LABEL: Record<FactCategory, string> = {
  diagnosis: "Conditions",
  medication: "Medicines",
  lab_result: "Lab results",
  allergy: "Allergies",
  procedure: "Procedures & scans",
  vital: "Vitals",
  follow_up: "Follow-up",
  care_advice: "Care advice",
  event: "Events",
};

export const CATEGORY_ORDER: FactCategory[] = [
  "allergy",
  "medication",
  "diagnosis",
  "lab_result",
  "vital",
  "procedure",
  "event",
  "follow_up",
  "care_advice",
];

export const COMPLETENESS_LABEL = {
  diagnosis: "Diagnosis",
  medication: "Medicines",
  care_advice: "Care advice",
  follow_up: "Follow-up",
} as const;

/** "2026-06-10" → "10 Jun 2026" (no timezone shifts). */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "No date";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d} ${months[m - 1]} ${y}`;
}
