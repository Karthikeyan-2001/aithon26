"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { BriefView } from "@/components/brief/brief-view";
import { PrintHeader } from "@/components/brief/print-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { scopeBrief, type BriefContent } from "@/lib/brief";
import type { AccessLogEntry, ClinicianRequest, Share, ShareScope } from "@/lib/types";
import { cn } from "@/lib/utils";

const SCOPE_GROUPS: Array<{ label: string; scopes: ShareScope[] }> = [
  { label: "Medicines", scopes: ["medication"] },
  { label: "Allergies", scopes: ["allergy"] },
  { label: "Conditions", scopes: ["diagnosis"] },
  { label: "Lab results & vitals", scopes: ["lab_result", "vital"] },
  { label: "Hospital events & scans", scopes: ["event", "procedure"] },
  { label: "Follow-up & care advice", scopes: ["follow_up", "care_advice"] },
];

const EXPIRY = [
  { label: "2 hours", hours: 2 },
  { label: "24 hours", hours: 24 },
  { label: "7 days", hours: 168 },
];

const EVENT_LABEL: Record<AccessLogEntry["event"], string> = {
  viewed: "Opened the handover",
  opened_source: "Checked an original",
  asked: "Asked a question",
  requested: "Requested a record",
};

type BriefState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; id: number; content: BriefContent };

export function Handover() {
  const [brief, setBrief] = useState<BriefState>({ status: "idle" });
  const [groups, setGroups] = useState<Set<string>>(new Set(SCOPE_GROUPS.map((g) => g.label)));
  const [hours, setHours] = useState(24);
  const [share, setShare] = useState<{ share: Share; url: string; qr: string } | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [log, setLog] = useState<{ events: AccessLogEntry[]; requests: ClinicianRequest[]; revoked: boolean } | null>(null);

  async function prepare() {
    setBrief({ status: "loading" });
    setShare(null);
    const res = await fetch("/api/briefs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ careMoment: "New specialist visit", specialty: "Neurology" }),
    });
    const body = await res.json();
    setBrief(res.ok ? { status: "ready", id: body.brief.id, content: body.brief.content } : { status: "error", message: body.error });
  }

  async function createShare() {
    if (brief.status !== "ready") return;
    setShareError(null);
    const scopes = SCOPE_GROUPS.filter((g) => groups.has(g.label)).flatMap((g) => g.scopes);
    const res = await fetch("/api/shares", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ briefId: brief.id, scopes, expiresInHours: hours }),
    });
    const body = await res.json();
    if (!res.ok) return setShareError(body.error ?? "Could not create the link.");
    const qr = await QRCode.toDataURL(body.url, { margin: 1, width: 280 });
    setShare({ share: body.share, url: body.url, qr });
    setLog(null);
  }

  async function revoke() {
    if (!share) return;
    await fetch(`/api/shares/${share.share.id}/revoke`, { method: "POST" });
    setLog((l) => (l ? { ...l, revoked: true } : l));
  }

  // Poll the access log while a link is active.
  useEffect(() => {
    if (!share) return;
    let alive = true;
    const load = async () => {
      const res = await fetch(`/api/shares/${share.share.id}/log`, { cache: "no-store" });
      if (!res.ok || !alive) return;
      const body = await res.json();
      setLog({ events: body.events, requests: body.requests, revoked: Boolean(body.share.revoked_at) });
    };
    load();
    const t = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [share]);

  return (
    <>
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-5 print:hidden">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Prepare handover</h1>
        <Link href="/app" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          ← Back
        </Link>
      </div>

      {brief.status === "idle" && (
        <Card>
          <CardContent className="space-y-3">
            <p className="text-sm">
              For: <span className="font-medium">first visit to a new neurologist</span>
            </p>
            <p className="text-sm text-muted-foreground">
              We put every record together into one page for the doctor: medicines, conditions, lab results over time,
              anything the records disagree on, and what is missing. Every line links to the original paper.
            </p>
            <Button size="lg" className="w-full" onClick={prepare}>
              Prepare handover
            </Button>
          </CardContent>
        </Card>
      )}
      {brief.status === "loading" && (
        <Card>
          <CardContent className="py-6 text-center text-sm">Putting the records together… (about 10 seconds)</CardContent>
        </Card>
      )}
      {brief.status === "error" && (
        <Card>
          <CardContent className="space-y-2">
            <p className="text-sm text-destructive">{brief.message}</p>
            <Button onClick={prepare}>Try again</Button>
          </CardContent>
        </Card>
      )}

      {brief.status === "ready" && (
        <>
          <Card className="ring-primary/30">
            <CardHeader>
              <CardTitle>Share with the doctor</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {!share ? (
                <>
                  <p className="text-muted-foreground">Choose what the doctor can see:</p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {SCOPE_GROUPS.map((g) => (
                      <label key={g.label} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          className="size-4 accent-[var(--primary)]"
                          checked={groups.has(g.label)}
                          onChange={(e) => {
                            const next = new Set(groups);
                            if (e.target.checked) next.add(g.label);
                            else next.delete(g.label);
                            setGroups(next);
                          }}
                        />
                        {g.label}
                      </label>
                    ))}
                  </div>
                  <p className="text-muted-foreground">Link stops working after:</p>
                  <div className="flex gap-1.5">
                    {EXPIRY.map((e) => (
                      <Button key={e.hours} size="sm" variant={hours === e.hours ? "default" : "outline"} onClick={() => setHours(e.hours)}>
                        {e.label}
                      </Button>
                    ))}
                  </div>
                  {shareError && <p className="text-destructive">{shareError}</p>}
                  <Button size="lg" className="w-full" disabled={groups.size === 0} onClick={createShare}>
                    Create QR code & link
                  </Button>
                </>
              ) : (
                <>
                  {log?.revoked ? (
                    <p className="rounded-md bg-slate-100 p-3 text-center">Link withdrawn. The doctor can no longer open it.</p>
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={share.qr} alt="QR code for the doctor" className="size-56 rounded-md border" />
                      <p className="text-center text-xs text-muted-foreground">
                        Ask the doctor to scan this, or send the link. Expires{" "}
                        {new Date(share.share.expires_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.
                      </p>
                      <div className="grid w-full grid-cols-2 gap-1.5">
                        <Button
                          variant="outline"
                          className="flex-1"
                          onClick={() => navigator.clipboard?.writeText(share.url)}
                        >
                          Copy link
                        </Button>
                        <a href={share.url} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "outline" }), "flex-1")}>
                          Open as doctor
                        </a>
                        <Button variant="outline" className="flex-1" onClick={() => window.print()}>
                          Print
                        </Button>
                        <Button variant="destructive" className="flex-1" onClick={revoke}>
                          Withdraw
                        </Button>
                      </div>
                    </div>
                  )}
                  <div>
                    {log && log.requests.length > 0 && (
                      <div className="mb-2 space-y-1 rounded-md bg-sky-50 p-2">
                        <p className="text-xs font-semibold text-sky-900">The doctor asked</p>
                        {log.requests.map((r) => (
                          <p key={r.id} className="text-xs text-sky-950">
                            “{r.text}” ·{" "}
                            {new Date(r.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                          </p>
                        ))}
                      </div>
                    )}
                    <p className="font-medium">Who has looked</p>
                    {!log || log.events.length === 0 ? (
                      <p className="text-muted-foreground">Not opened yet.</p>
                    ) : (
                      <ul className="space-y-0.5">
                        {log.events.slice(0, 8).map((e) => (
                          <li key={e.id} className="text-xs">
                            {new Date(e.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} ·{" "}
                            {EVENT_LABEL[e.event]}
                            {e.detail ? ` (${e.detail})` : ""} · {e.user_agent_short}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <p className="text-sm font-medium">What the doctor will see (everything below, before choosing):</p>
          <BriefView brief={brief.content} />
        </>
      )}
    </main>
    {brief.status === "ready" && share && !log?.revoked && (
      <div className="hidden print:block">
        <PrintHeader url={share.url} expiresAt={share.share.expires_at} />
        <BriefView brief={scopeBrief(brief.content, share.share.scopes)} />
      </div>
    )}
    </>
  );
}
