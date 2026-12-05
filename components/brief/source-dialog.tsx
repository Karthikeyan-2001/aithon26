"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DOC_TYPE_LABEL, formatDate } from "@/lib/labels";
import type { DocType, Fact, TranscriptPage } from "@/lib/types";

interface SourceResponse {
  fact: Fact;
  document: { doc_type: DocType | null; doc_date: string | null; provider_text: string | null; mime: string | null; pages: number | null };
  transcript: TranscriptPage | null;
  fileUrl: string | null;
}

/** Original page behind one fact: the photo/PDF plus the transcript with the quote highlighted. */
export function SourceDialog({ token, factId, onClose }: { token: string; factId: number | null; onClose: () => void }) {
  // Results are keyed by fact id, so a stale response never shows for a newly opened source.
  const [loaded, setLoaded] = useState<{ factId: number; data: SourceResponse | null; error: string | null } | null>(null);
  const current = loaded && loaded.factId === factId ? loaded : null;
  const data = current?.data ?? null;
  const error = current?.error ?? null;

  useEffect(() => {
    if (factId === null) return;
    let alive = true;
    fetch(`/api/s/${token}/source/${factId}`)
      .then(async (r) => {
        const body = await r.json();
        if (!alive) return;
        setLoaded(r.ok ? { factId, data: body, error: null } : { factId, data: null, error: body.error ?? "Could not open the source." });
      })
      .catch(() => alive && setLoaded({ factId, data: null, error: "Could not reach the server." }));
    return () => {
      alive = false;
    };
  }, [token, factId]);

  return (
    <Dialog open={factId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Original record</DialogTitle>
          <DialogDescription>
            {data
              ? `${data.document.doc_type ? DOC_TYPE_LABEL[data.document.doc_type] : "Record"} · ${formatDate(data.document.doc_date)} · ${data.document.provider_text ?? ""} · page ${data.fact.page ?? 1}`
              : error ?? "Loading…"}
          </DialogDescription>
        </DialogHeader>
        {data && (
          <div className="space-y-3 text-sm">
            <div className="rounded-md border bg-emerald-50 p-2">
              <p className="text-xs text-muted-foreground">
                {data.fact.verified ? "✓ Found word-for-word on this page" : "⚠ Not matched exactly; check the original"}
                {!data.fact.legible && " · part of it could not be read"}
              </p>
              <p className="font-medium">“{data.fact.quote}”</p>
            </div>
            {data.fileUrl &&
              (data.document.mime?.startsWith("image/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={data.fileUrl} alt="Original record" className="w-full rounded-md border" />
              ) : (
                <div className="space-y-1">
                  <iframe
                    src={`${data.fileUrl}#page=${data.fact.page ?? 1}`}
                    title="Original record"
                    className="h-[55vh] w-full rounded-md border"
                  />
                  <a href={data.fileUrl} target="_blank" rel="noreferrer" className="text-xs text-primary underline">
                    Open the PDF in a new tab
                  </a>
                </div>
              ))}
            {data.transcript && (
              <details>
                <summary className="cursor-pointer text-xs text-muted-foreground">Transcript of page {data.transcript.page}</summary>
                <Highlighted text={data.transcript.transcript} quote={data.fact.quote ?? ""} />
              </details>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Highlighted({ text, quote }: { text: string; quote: string }) {
  const i = quote ? text.toLowerCase().indexOf(quote.toLowerCase()) : -1;
  return (
    <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-2 font-sans text-xs">
      {i < 0 ? (
        text
      ) : (
        <>
          {text.slice(0, i)}
          <mark className="bg-yellow-200">{text.slice(i, i + quote.length)}</mark>
          {text.slice(i + quote.length)}
        </>
      )}
    </pre>
  );
}
