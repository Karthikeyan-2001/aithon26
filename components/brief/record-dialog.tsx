"use client";

import { useEffect, useState } from "react";
import { FactList, OriginalFile, RecordSummaryCard, type RecordMeta } from "@/components/records/record-detail";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Fact } from "@/lib/types";

type Loaded = { document: RecordMeta & { mime: string | null }; facts: Fact[]; fileUrl: string | null };

/** Doctor's view of one whole shared record: the original photo/PDF and the shared items read from it. */
export function RecordDialog({ token, docId, onClose }: { token: string; docId: number | null; onClose: () => void }) {
  // Keyed by record id so a stale response never shows for a newly opened record.
  const [loaded, setLoaded] = useState<{ docId: number; data: Loaded | null; error: string | null } | null>(null);
  const current = loaded && loaded.docId === docId ? loaded : null;

  useEffect(() => {
    if (docId === null) return;
    let alive = true;
    fetch(`/api/s/${token}/records/${docId}`)
      .then(async (r) => {
        const body = await r.json();
        if (!alive) return;
        setLoaded(r.ok ? { docId, data: body, error: null } : { docId, data: null, error: body.error ?? "Could not open this record." });
      })
      .catch(() => alive && setLoaded({ docId, data: null, error: "Could not reach the server." }));
    return () => {
      alive = false;
    };
  }, [token, docId]);

  return (
    <Dialog open={docId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Original record</DialogTitle>
          <DialogDescription>{current?.error ?? (current ? "As the caregiver uploaded it" : "Loading…")}</DialogDescription>
        </DialogHeader>
        {current?.data && (
          <div className="space-y-3 text-sm">
            <RecordSummaryCard document={current.data.document} facts={current.data.facts} />
            <OriginalFile fileUrl={current.data.fileUrl} mime={current.data.document.mime} />
            <p className="text-xs text-muted-foreground">Items read from this record (only what the caregiver chose to share):</p>
            <FactList facts={current.data.facts} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
