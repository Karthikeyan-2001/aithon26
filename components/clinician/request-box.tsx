"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import type { BriefContent } from "@/lib/brief";

/** Doctor → caregiver: ask for a missing record or note what is needed. Suggestions come from the brief's gaps. */
export function RequestBox({ token, brief }: { token: string; brief: BriefContent }) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const suggestions = [
    ...brief.coverage
      .filter((c) => !c.upcoming && c.records === 0)
      .map((c) => `Please bring the record from the ${c.date ? formatShort(c.date) : "undated"} visit (${c.provider ?? "provider"}).`),
    "Please bring the medicine strips he is taking now.",
  ];

  async function send(message: string) {
    if (message.trim().length < 3) return;
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/s/${token}/requests`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: message }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(body.error ?? "Could not send.");
    setSent((s) => [message, ...s]);
    setText("");
  }

  const caregiver = brief.patient.caregiver_name ?? "the caregiver";
  return (
    <Card size="sm" className="print:hidden">
      <CardHeader>
        <CardTitle className="text-base">Ask {caregiver} for something missing</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <div className="flex flex-wrap gap-1.5">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              className="rounded-full border px-2.5 py-1 text-left text-xs hover:bg-muted"
              onClick={() => setText(s)}
            >
              {s}
            </button>
          ))}
        </div>
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Please bring the MRI report from June."
          rows={2}
          maxLength={500}
        />
        {error && <p className="text-destructive">{error}</p>}
        <Button disabled={busy || text.trim().length < 3} onClick={() => send(text)}>
          {busy ? "Sending…" : `Send to ${caregiver}`}
        </Button>
        {sent.length > 0 && (
          <ul className="space-y-1 pt-1">
            {sent.map((s, i) => (
              <li key={i} className="rounded-md bg-emerald-50 px-2 py-1 text-xs text-emerald-900">
                ✓ Sent: {s}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function formatShort(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${y}`;
}
