"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Alert, BriefContent, ListItem, MedRow, SourceRef } from "@/lib/brief";
import { DOC_TYPE_LABEL, formatDate } from "@/lib/labels";
import { cn } from "@/lib/utils";

// The handover brief, shared by the caregiver preview (no source viewer) and the clinician view.

type OnSource = ((factId: number) => void) | undefined;

function shortDate(iso: string | null): string {
  if (!iso) return "no date";
  const full = formatDate(iso);
  return full.replace(/ \d{4}$/, "");
}

export function SourceChip({ source, onSource, label }: { source: SourceRef; onSource: OnSource; label?: string }) {
  const text = label ?? `${source.docType ? DOC_TYPE_LABEL[source.docType] : "Record"} · ${shortDate(source.date)}`;
  const cls = cn(
    "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] leading-tight",
    source.verified ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-300 bg-amber-50 text-amber-900",
    !source.legible && "border-amber-400",
    onSource && "cursor-pointer hover:bg-emerald-100",
  );
  const body = (
    <>
      {source.verified ? "✓" : "⚠"} {text}
      {!source.legible && " · unclear"}
    </>
  );
  return onSource ? (
    <button type="button" className={cls} onClick={() => onSource(source.factId)} title="Open the original page">
      {body}
    </button>
  ) : (
    <span className={cls}>{body}</span>
  );
}

function Sources({ sources, onSource }: { sources: SourceRef[]; onSource: OnSource }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {sources.map((s) => (
        <SourceChip key={s.factId} source={s} onSource={onSource} />
      ))}
    </span>
  );
}

function Section({ title, children, count }: { title: string; children: React.ReactNode; count?: number }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {title}
          {count !== undefined && <span className="text-xs font-normal text-muted-foreground">{count}</span>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">{children}</CardContent>
    </Card>
  );
}

const ALERT_STYLE: Record<Alert["kind"], string> = {
  allergy: "border-red-300 bg-red-50 text-red-900",
  disagreement: "border-amber-300 bg-amber-50 text-amber-950",
  gap: "border-slate-300 bg-slate-50 text-slate-800",
  unclear: "border-amber-200 bg-amber-50/60 text-amber-900",
};
const ALERT_LABEL: Record<Alert["kind"], string> = {
  allergy: "Allergy",
  disagreement: "Records disagree",
  gap: "Missing record",
  unclear: "Unclear handwriting",
};

export function BriefView({
  brief,
  onSource,
  onOpenRecord,
}: {
  brief: BriefContent;
  onSource?: (factId: number) => void;
  /** When set, each shared record in "Records available" opens the whole original. */
  onOpenRecord?: (documentId: number) => void;
}) {
  const { patient, stats } = brief;
  const sourceCount = (sources: SourceRef[]) => sources.length;

  return (
    <div className="space-y-3">
      <Card>
        <CardContent className="space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Visit handover · {brief.careMoment}
            {brief.specialty ? ` · ${brief.specialty}` : ""}
          </p>
          <h1 className="text-xl font-semibold">
            {patient.name}
            {patient.age ? `, ${patient.age}` : ""}
            {patient.sex ? ` ${patient.sex.charAt(0)}` : ""}
          </h1>
          <p className="text-sm text-muted-foreground">
            Shared by {patient.caregiver_name} ({patient.caregiver_relation}) · compiled {formatDate(brief.generatedAt)} from{" "}
            {stats.documents} patient-held records across {stats.providers} providers
          </p>
          <p className="text-xs text-muted-foreground">
            {stats.verified} of {stats.facts} items matched word-for-word to the original page
            {stats.unclear ? ` · ${stats.unclear} unclear` : ""}. Tap any source to see the original.
          </p>
        </CardContent>
      </Card>

      {brief.overview && brief.overview.length > 0 && (
        <Section title="Overview">
          <p className="text-[11px] text-muted-foreground">Written by AI only from the records below. Not medical advice.</p>
          <ul className="space-y-1.5">
            {brief.overview.map((s, i) => (
              <li key={i}>
                {s.text}{" "}
                <span className="text-[11px] text-muted-foreground">[{s.factIds.length} source{s.factIds.length > 1 ? "s" : ""}]</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {brief.alerts.length > 0 && (
        <div className="space-y-2">
          {brief.alerts.map((a, i) => (
            <div key={i} className={cn("rounded-lg border px-3 py-2 text-sm", ALERT_STYLE[a.kind])}>
              <p>
                <span className="font-semibold">{ALERT_LABEL[a.kind]}: </span>
                {a.text}
              </p>
              {sourceCount(a.sources) > 0 && (
                <div className="mt-1">
                  <Sources sources={a.sources} onSource={onSource} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {(brief.medications.current.length > 0 || brief.medications.stopped.length > 0) && (
        <Section title="Medicines (as last documented)" count={brief.medications.current.length}>
          <ul className="divide-y">
            {brief.medications.current.map((m) => (
              <MedItem key={m.key} med={m} onSource={onSource} />
            ))}
          </ul>
          {brief.medications.stopped.length > 0 && (
            <>
              <p className="pt-2 text-xs font-semibold uppercase text-muted-foreground">Stopped</p>
              <ul className="divide-y">
                {brief.medications.stopped.map((m) => (
                  <MedItem key={m.key} med={m} onSource={onSource} />
                ))}
              </ul>
            </>
          )}
        </Section>
      )}

      {brief.conditions.length > 0 && (
        <Section title="Conditions (as documented)" count={brief.conditions.length}>
          <Items items={brief.conditions} onSource={onSource} datePrefix="first documented" />
        </Section>
      )}

      {brief.measurements.length > 0 && (
        <Section title="Lab results & vitals over time">
          <ul className="space-y-2">
            {brief.measurements.map((m) => (
              <li key={m.key}>
                <p className="font-medium">{m.name}</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  {m.values.map((v, i) => (
                    <span key={i} className="inline-flex items-center gap-1">
                      {i > 0 && <span className="text-muted-foreground">→</span>}
                      <SourceChip
                        source={v.source}
                        onSource={onSource}
                        label={`${v.value ?? "?"}${v.unit && !/^[%]$/.test(v.unit) ? ` ${v.unit}` : v.unit ?? ""}${v.flag ? ` ${v.flag}` : ""} · ${shortDate(v.date)}`}
                      />
                    </span>
                  ))}
                </div>
                {m.values.find((v) => v.range)?.range && (
                  <p className="text-[11px] text-muted-foreground">Reference (as printed): {m.values.find((v) => v.range)?.range}</p>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {brief.events.length > 0 && (
        <Section title="Hospital events, scans & procedures" count={brief.events.length}>
          <Items items={brief.events} onSource={onSource} />
        </Section>
      )}

      {(brief.followUps.length > 0 || brief.careAdvice.length > 0) && (
        <Section title="Follow-up & care advice (as written)">
          <Items items={[...brief.followUps, ...brief.careAdvice]} onSource={onSource} />
        </Section>
      )}

      <Section title="Records available">
        {onOpenRecord && <p className="text-xs text-muted-foreground print:hidden">Tap a record to see the original.</p>}
        <ul className="space-y-1.5">
          {brief.coverage.map((c, i) => {
            const docs = c.documents ?? [];
            const hidden = c.records - docs.length;
            return (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {formatDate(c.date)} · {c.provider}
                </span>
                {c.upcoming ? (
                  <Badge variant="outline">this visit</Badge>
                ) : c.records === 0 ? (
                  <Badge className="bg-slate-200 text-slate-800">no record</Badge>
                ) : onOpenRecord && docs.length ? (
                  <span className="flex flex-wrap justify-end gap-1">
                    {docs.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onOpenRecord(d.id)}
                        className="rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[11px] text-sky-900 hover:bg-sky-100"
                      >
                        {d.docType ? DOC_TYPE_LABEL[d.docType] : "Record"} ›
                      </button>
                    ))}
                    {hidden > 0 && <span className="text-[11px] text-muted-foreground">+{hidden} not shared</span>}
                  </span>
                ) : (
                  <Badge variant="secondary">
                    {c.records} record{c.records > 1 ? "s" : ""}
                    {onOpenRecord && c.documents ? " · not shared" : ""}
                  </Badge>
                )}
              </li>
            );
          })}
        </ul>
      </Section>

      <p className="pb-4 text-center text-[11px] text-muted-foreground">
        Compiled from records held by the family. Shows only what the records say: no diagnosis or treatment advice.
        Check originals before acting.
      </p>
    </div>
  );
}

function MedItem({ med, onSource }: { med: MedRow; onSource: OnSource }) {
  const [open, setOpen] = useState(false);
  const l = med.latest;
  return (
    <li className="py-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-medium">
            {med.name}
            {l.dose ? ` ${l.dose}` : ""}
            {med.flagged && <Badge className="ml-2 bg-amber-200 text-amber-950">records disagree</Badge>}
          </p>
          <p className="text-muted-foreground">
            {l.frequency ?? "frequency not written"} · {l.status === "stopped" ? "stopped" : "listed"} {shortDate(l.date)} by{" "}
            {l.provider ?? "unknown"}
          </p>
          {!l.dose && med.lastDose && (
            <p className="text-xs text-muted-foreground">
              Dose not written on latest record; last written dose {med.lastDose.dose} ({shortDate(med.lastDose.date)},{" "}
              {med.lastDose.provider}{med.lastDose.stopped ? ", where it was recorded as stopped" : ""})
            </p>
          )}
          {med.doseChanges.length > 0 && (
            <p className="text-xs text-muted-foreground">Dose changes documented: {med.doseChanges.join(", ")}</p>
          )}
        </div>
        <SourceChip source={l.source} onSource={onSource} />
      </div>
      {med.history.length > 1 && (
        <button type="button" className="mt-1 text-xs text-primary underline-offset-2 hover:underline print:hidden" onClick={() => setOpen(!open)}>
          {open ? "Hide" : "Show"} history ({med.history.length} records)
        </button>
      )}
      {open && (
        <ul className="mt-1 space-y-1 border-l-2 pl-3">
          {med.history.map((h, i) => (
            <li key={i} className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-medium">{shortDate(h.date)}</span>
              <span>{h.provider}</span>
              <span className="text-muted-foreground">
                {[h.name, h.dose, h.frequency].filter(Boolean).join(" ")} · {h.status}
              </span>
              <SourceChip source={h.source} onSource={onSource} label="source" />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Items({ items, onSource, datePrefix }: { items: ListItem[]; onSource: OnSource; datePrefix?: string }) {
  return (
    <ul className="space-y-1.5">
      {items.map((it) => (
        <li key={it.key} className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
          <span>
            {it.text}
            <span className="text-xs text-muted-foreground">
              {" "}
              · {datePrefix ? `${datePrefix} ` : ""}
              {shortDate(it.date)}
            </span>
          </span>
          <Sources sources={it.sources.slice(0, 3)} onSource={onSource} />
        </li>
      ))}
    </ul>
  );
}
