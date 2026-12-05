"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CATEGORY_LABEL, CATEGORY_ORDER, DOC_TYPE_LABEL, formatDate } from "@/lib/labels";
import type { DocType, Fact } from "@/lib/types";
import { cn } from "@/lib/utils";

// Building blocks for showing one record: used by the upload result, the caregiver's record page
// and the doctor's record viewer.

export interface RecordMeta {
  doc_type: DocType | null;
  doc_date: string | null;
  provider_text: string | null;
  cached?: boolean;
}

export function RecordSummaryCard({ document, facts, duplicate }: { document: RecordMeta; facts: Fact[]; duplicate?: boolean }) {
  const verified = facts.filter((f) => f.verified).length;
  const unclear = facts.filter((f) => !f.legible).length;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {document.doc_type ? DOC_TYPE_LABEL[document.doc_type] : "Record"} · {formatDate(document.doc_date)}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{document.provider_text ?? "Provider not found on the page"}</p>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-1.5">
        {duplicate && <Badge variant="secondary">Already uploaded</Badge>}
        <Badge variant="secondary">{facts.length} items</Badge>
        <Badge variant="secondary">✓ {verified} matched to the page</Badge>
        {unclear > 0 && <Badge className="bg-amber-100 text-amber-900">{unclear} unclear</Badge>}
        {document.cached && <Badge variant="outline">Saved reading (offline)</Badge>}
      </CardContent>
    </Card>
  );
}

/** The original photo or PDF, through a short-lived signed URL. */
export function OriginalFile({ fileUrl, mime, page }: { fileUrl: string | null; mime: string | null; page?: number | null }) {
  if (!fileUrl) return <p className="text-sm text-muted-foreground">The original file is not available.</p>;
  if (mime?.startsWith("image/")) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={fileUrl} alt="Original record" className="w-full rounded-md border" />;
  }
  return (
    <div className="space-y-1">
      <iframe src={`${fileUrl}#page=${page ?? 1}`} title="Original record" className="h-[60vh] w-full rounded-md border" />
      <a href={fileUrl} target="_blank" rel="noreferrer" className="text-xs text-primary underline">
        Open the PDF in a new tab
      </a>
    </div>
  );
}

/** Caregiver ✓/✗ checks, saved as she taps. */
export function useFactChecks(initial: Fact[]) {
  const [facts, setFacts] = useState(initial);
  async function check(fact: Fact, value: "ok" | "wrong") {
    const next = fact.caregiver_check === value ? null : value;
    setFacts((fs) => fs.map((f) => (f.id === fact.id ? { ...f, caregiver_check: next } : f)));
    await fetch(`/api/facts/${fact.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ caregiver_check: next }),
    });
  }
  return { facts, check };
}

/** Items read from a record, grouped by category. With `onCheck`, shows the caregiver's ✓/✗ buttons. */
export function FactList({ facts, onCheck }: { facts: Fact[]; onCheck?: (fact: Fact, value: "ok" | "wrong") => void }) {
  const groups = CATEGORY_ORDER.map((c) => ({ category: c, items: facts.filter((f) => f.category === c) })).filter(
    (g) => g.items.length,
  );
  if (!groups.length) return <p className="text-sm text-muted-foreground">No items were read from this record.</p>;
  return (
    <>
      {groups.map((g) => (
        <section key={g.category} className="space-y-2">
          <h2 className="text-sm font-semibold">{CATEGORY_LABEL[g.category]}</h2>
          <ul className="space-y-2">
            {g.items.map((f) => (
              <li
                key={f.id}
                className={cn(
                  "rounded-lg border p-3 text-sm",
                  !f.legible && "border-amber-300 bg-amber-50",
                  f.caregiver_check === "wrong" && "opacity-50 line-through",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {f.name}
                      {f.dose ? ` ${f.dose}` : ""}
                      {f.value && !f.name.toLowerCase().includes(f.value.toLowerCase())
                        ? `: ${f.value}${f.unit ? ` ${f.unit}` : ""}`
                        : ""}
                      {f.lab_flag ? ` (${f.lab_flag})` : ""}
                    </p>
                    {f.frequency && <p className="text-muted-foreground">{f.frequency}</p>}
                    {f.category === "medication" && f.status && f.status !== "continued" && (
                      <p className="text-xs font-medium uppercase text-primary">{f.status}</p>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {f.verified ? "✓" : "⚠ check original:"} “{f.quote}” · page {f.page}
                    </p>
                  </div>
                  {onCheck && (
                    <div className="flex shrink-0 gap-1">
                      <Button
                        size="icon-sm"
                        variant={f.caregiver_check === "ok" ? "default" : "outline"}
                        aria-label="Correct"
                        onClick={() => onCheck(f, "ok")}
                      >
                        ✓
                      </Button>
                      <Button
                        size="icon-sm"
                        variant={f.caregiver_check === "wrong" ? "destructive" : "outline"}
                        aria-label="Wrong"
                        onClick={() => onCheck(f, "wrong")}
                      >
                        ✗
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
