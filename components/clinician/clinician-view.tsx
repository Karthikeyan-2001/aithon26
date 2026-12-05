"use client";

import { useEffect, useState } from "react";
import { BriefView } from "@/components/brief/brief-view";
import { PrintHeader } from "@/components/brief/print-header";
import { RecordDialog } from "@/components/brief/record-dialog";
import { SourceDialog } from "@/components/brief/source-dialog";
import { Button } from "@/components/ui/button";
import type { BriefContent } from "@/lib/brief";
import { formatDate } from "@/lib/labels";
import { RequestBox } from "./request-box";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; brief: BriefContent; expiresAt: string };

export function ClinicianView({ token }: { token: string }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [factId, setFactId] = useState<number | null>(null);
  const [docId, setDocId] = useState<number | null>(null);

  useEffect(() => {
    fetch(`/api/s/${token}`, { cache: "no-store" })
      .then(async (r) => {
        const body = await r.json();
        setState(
          r.ok
            ? { status: "ready", brief: body.brief, expiresAt: body.share.expires_at }
            : { status: "error", message: body.error ?? "This link is not available." },
        );
      })
      .catch(() => setState({ status: "error", message: "Could not reach the server." }));
  }, [token]);

  if (state.status === "loading") return <p className="p-6 text-sm text-muted-foreground">Opening handover…</p>;
  if (state.status === "error")
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-10 text-center">
        <p className="text-lg font-medium">{state.message}</p>
        <p className="mt-2 text-sm text-muted-foreground">Shared records are only available while the caregiver allows it.</p>
      </main>
    );

  const expires = new Date(state.expiresAt);
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-3 py-4 print:max-w-none print:p-0">
      <div className="mb-3 flex items-start gap-2 print:hidden">
        <p className="flex-1 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
          Shared by the caregiver with consent · read-only · this link expires {formatDate(state.expiresAt)}{" "}
          {expires.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} · your views are logged for the
          caregiver
        </p>
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          Print
        </Button>
      </div>
      <PrintHeader url={typeof window === "undefined" ? "" : window.location.href} expiresAt={state.expiresAt} />
      <BriefView brief={state.brief} onSource={setFactId} onOpenRecord={setDocId} />
      <RequestBox token={token} brief={state.brief} />
      <SourceDialog token={token} factId={factId} onClose={() => setFactId(null)} />
      <RecordDialog token={token} docId={docId} onClose={() => setDocId(null)} />
    </main>
  );
}
