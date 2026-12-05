"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

/** Demo-only: restore the starting state with a PIN. Hidden unless the server has RESET_PIN set. */
export function ResetDemo() {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/reset", { cache: "no-store" })
      .then((r) => r.json())
      .then((body) => setEnabled(Boolean(body.enabled)))
      .catch(() => setEnabled(false));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reset", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error ?? "Reset failed.");
        setBusy(false);
        return;
      }
      window.location.reload();
    } catch {
      setError("Could not reach the server.");
      setBusy(false);
    }
  }

  if (!enabled) return null;

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-6 print:hidden">
      {!open ? (
        <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setOpen(true)}>
          Reset demo
        </button>
      ) : (
        <Card size="sm">
          <CardContent>
            <form onSubmit={submit} className="space-y-2 text-sm">
              <p className="font-medium">Reset the demo?</p>
              <p className="text-muted-foreground">
                Removes the live upload, share links, access logs and doctor requests, and restores the starting records.
              </p>
              <Input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                aria-label="Reset PIN"
                placeholder="PIN"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
              />
              {error && <p className="text-destructive">{error}</p>}
              <div className="flex gap-2">
                <Button type="submit" variant="destructive" disabled={busy || !pin}>
                  {busy ? "Resetting… about 15 s" : "Reset now"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setOpen(false);
                    setPin("");
                    setError(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
