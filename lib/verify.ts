import type { Extraction, ExtractedFact } from "./ai/schemas";

// PLAN.md §8.2: a fact is "verified" only if its quote really appears in the transcript
// of the page it cites (or, failing that, any page). This proves every shown fact is grounded
// in text we can display next to the original image; it does not replace a human looking at it.

export type VerifiedFact = ExtractedFact & { verified: boolean; matched_page: number | null };

/** Lowercase, unify dashes/quotes, keep letters/digits and a few meaningful symbols, collapse spaces. */
export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‐‑‒–—―−]/g, "-")
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[^\p{L}\p{N}.%/<>+\-\[\] ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function verifyFacts(extraction: Extraction): VerifiedFact[] {
  const pages = extraction.pages.map((p) => ({ page: p.page, text: normalizeForMatch(p.transcript) }));

  return extraction.facts.map((fact) => {
    const quote = normalizeForMatch(fact.quote);
    if (quote.length < 2) return { ...fact, verified: false, matched_page: null };

    const cited = pages.find((p) => p.page === fact.page);
    if (cited?.text.includes(quote)) return { ...fact, verified: true, matched_page: cited.page };

    const other = pages.find((p) => p.text.includes(quote));
    if (other) return { ...fact, verified: true, matched_page: other.page };

    return { ...fact, verified: false, matched_page: null };
  });
}

export function verificationStats(facts: VerifiedFact[]) {
  const verified = facts.filter((f) => f.verified).length;
  const illegible = facts.filter((f) => !f.legible).length;
  return { total: facts.length, verified, unverified: facts.length - verified, illegible };
}
