"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { COMPLETENESS_LABEL, DOC_TYPE_LABEL, formatDate } from "@/lib/labels";
import type { Timeline, TimelineVisit } from "@/lib/records";
import { cn } from "@/lib/utils";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: Timeline };

export function CaregiverHome() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [dismissed, setDismissed] = useState<Set<number>>(new Set());

  async function markSeen(id: number) {
    setDismissed((d) => new Set(d).add(id));
    await fetch(`/api/requests/${id}`, { method: "PATCH" });
  }

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const res = await fetch("/api/timeline", { cache: "no-store" });
        const body = await res.json();
        if (!alive) return;
        setState(res.ok ? { status: "ready", data: body } : { status: "error", message: body.error ?? "Could not load." });
      } catch {
        if (alive) setState({ status: "error", message: "Could not reach the server." });
      }
    }
    load();
    const timer = setInterval(load, 5000); // pick up records still being read
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  if (state.status === "loading") return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  if (state.status === "error") return <p className="p-6 text-sm text-destructive">{state.message}</p>;

  const { patient, visits, gaps } = state.data;
  const requests = state.data.requests.filter((r) => !dismissed.has(r.id));
  const upcoming = visits.find((v) => v.upcoming);
  const past = visits.filter((v) => !v.upcoming).reverse();
  const recordCount = visits.reduce((n, v) => n + v.documents.length, 0);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">
            {patient.name} · {patient.age}
          </h1>
          <p className="text-sm text-muted-foreground">
            Cared for by {patient.caregiver_name} ({patient.caregiver_relation}) · {recordCount} records ·{" "}
            {past.length} visits
          </p>
        </div>
        <Link href="/app/upload" className={buttonVariants({ size: "lg" })}>
          + Add record
        </Link>
      </header>

      {upcoming && (
        <Card className="border-primary/30 bg-primary/5 ring-primary/20">
          <CardContent className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-primary">Next visit</p>
            <p className="font-medium">
              {formatDate(upcoming.date)} · {upcoming.provider?.name}
            </p>
            <p className="text-sm text-muted-foreground">{upcoming.note}</p>
            <Link href="/app/handover" className={cn(buttonVariants({ size: "lg" }), "w-full")}>
              Prepare handover for this visit
            </Link>
          </CardContent>
        </Card>
      )}

      {requests.length > 0 && (
        <Card className="ring-2 ring-sky-300">
          <CardContent className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-sky-800">The doctor asked</p>
            {requests.map((r) => (
              <div key={r.id} className="space-y-1.5 border-t pt-2 first:border-t-0 first:pt-0">
                <p className="text-sm">“{r.text}”</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(r.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                </p>
                <div className="flex gap-1.5">
                  <Link href="/app/upload" className={buttonVariants({ size: "sm" })}>
                    Add the record
                  </Link>
                  <button type="button" className={buttonVariants({ size: "sm", variant: "outline" })} onClick={() => markSeen(r.id)}>
                    Done
                  </button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {gaps.length > 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {gaps.length} past {gaps.length === 1 ? "visit has" : "visits have"} no record yet. Add what you have; the doctor will
          see what is missing.
        </p>
      )}

      <ol className="space-y-3">
        {past.map((v) => (
          <VisitCard key={v.id} visit={v} />
        ))}
      </ol>
    </main>
  );
}

function VisitCard({ visit }: { visit: TimelineVisit }) {
  const isLab = visit.provider?.kind === "lab" || visit.kind === "lab";
  const reading = visit.documents.some((d) => d.status === "reading" || d.status === "uploaded");
  const missing = visit.documents.length === 0;

  return (
    <li>
      <Card size="sm" className={cn(missing && "ring-amber-300")}>
        <CardContent className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-medium">{formatDate(visit.date)}</p>
            <p className="text-xs text-muted-foreground capitalize">{visit.kind}</p>
          </div>
          <p className="text-sm">{visit.provider?.name ?? "Unknown provider"}</p>

          {missing ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-amber-800">No record uploaded</span>
              <Link href={`/app/upload?visit=${visit.id}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
                Add record
              </Link>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {visit.documents.map((d) => (
                  <Link key={d.id} href={`/app/records/${d.id}`} aria-label="Open this record">
                    <Badge
                      variant={d.status === "failed" ? "destructive" : "secondary"}
                      className="cursor-pointer hover:bg-secondary/70"
                    >
                      {d.doc_type ? DOC_TYPE_LABEL[d.doc_type] : "Record"}
                      {d.status === "reading" || d.status === "uploaded" ? " · reading…" : ""}
                      {d.status === "failed" ? " · could not read" : ""}
                      {d.cached ? " · cached" : ""}
                      {d.status === "ready" ? " ›" : ""}
                    </Badge>
                  </Link>
                ))}
              </div>
              {!reading &&
                (isLab ? (
                  <p className="text-xs text-muted-foreground">{visit.factCount} items read from the report</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(COMPLETENESS_LABEL).map(([key, label]) => {
                      const ok = visit.completeness[key as keyof typeof COMPLETENESS_LABEL];
                      return (
                        <span
                          key={key}
                          className={cn(
                            "rounded-full px-2 py-0.5 text-xs",
                            ok ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800",
                          )}
                        >
                          {ok ? "✓" : "–"} {label}
                        </span>
                      );
                    })}
                  </div>
                ))}
              {visit.illegible > 0 && (
                <p className="text-xs text-amber-800">{visit.illegible} item(s) could not be read clearly</p>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </li>
  );
}
