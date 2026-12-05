"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CATEGORY_LABEL, CATEGORY_ORDER, DOC_TYPE_LABEL, formatDate } from "@/lib/labels";
import type { DocumentRow, Fact } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAX_EDGE = 2000;

type Step =
  | { kind: "pick" }
  | { kind: "uploading" }
  | { kind: "reading"; startedAt: number }
  | { kind: "done"; document: DocumentRow; facts: Fact[]; duplicate?: boolean }
  | { kind: "error"; message: string };

/** Downscale photos in the browser (faster upload, fewer tokens). PDFs pass through. */
async function prepareFile(file: File): Promise<{ blob: Blob; mime: string }> {
  if (file.type === "application/pdf") return { blob: file, mime: file.type };
  if (!file.type.startsWith("image/")) throw new Error("Please choose a photo or a PDF.");
  const bitmap = await createImageBitmap(file); // applies EXIF orientation
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("Could not process this photo.");
  return { blob, mime: "image/jpeg" };
}

async function sha256Hex(blob: Blob): Promise<string> {
  // crypto.subtle needs HTTPS (or localhost). On plain-HTTP phone testing, fall back to a random id;
  // the server recomputes the real hash before reading the file.
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function UploadFlow({ visitId }: { visitId: number | null }) {
  const [step, setStep] = useState<Step>({ kind: "pick" });
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    try {
      setStep({ kind: "uploading" });
      const { blob, mime } = await prepareFile(file);
      const sha256 = await sha256Hex(blob);

      const createRes = await fetch("/api/documents", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mime, size: blob.size, sha256, visitId }),
      });
      const created = await createRes.json();
      if (!createRes.ok) throw new Error(created.error ?? "Could not start the upload.");
      if (created.duplicate) {
        const res = await fetch(`/api/documents/${created.document.id}`);
        const body = await res.json();
        setStep({ kind: "done", document: body.document, facts: body.facts, duplicate: true });
        return;
      }

      const put = await fetch(created.upload.url, {
        method: "PUT",
        headers: { "content-type": mime, "x-upsert": "true" },
        body: blob,
      });
      if (!put.ok) throw new Error("Upload failed. Check the connection and try again.");

      setStep({ kind: "reading", startedAt: Date.now() });
      const exRes = await fetch(`/api/documents/${created.document.id}/extract`, { method: "POST" });
      const ex = await exRes.json();
      if (!exRes.ok) throw new Error(ex.error ?? "Could not read this record.");
      setStep({ kind: "done", document: ex.document, facts: ex.facts });
    } catch (err) {
      setStep({ kind: "error", message: err instanceof Error ? err.message : "Something went wrong." });
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Add a record</h1>
        <Link href="/app" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          ← Back
        </Link>
      </div>

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {step.kind === "pick" && (
        <Card>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Photograph a prescription, discharge summary, lab report or bill, or choose a PDF the hospital sent you.
              We read it and file it under the right visit.
            </p>
            <Button size="lg" className="w-full" onClick={() => cameraRef.current?.click()}>
              Take a photo
            </Button>
            <Button size="lg" variant="outline" className="w-full" onClick={() => fileRef.current?.click()}>
              Choose photo or PDF
            </Button>
            <p className="text-xs text-muted-foreground">
              Tip: lay the page flat in good light, whole page in the frame.
            </p>
          </CardContent>
        </Card>
      )}

      {step.kind === "uploading" && <Status text="Uploading…" />}
      {step.kind === "reading" && <Reading startedAt={step.startedAt} />}

      {step.kind === "error" && (
        <Card>
          <CardContent className="space-y-3">
            <p className="text-sm text-destructive">{step.message}</p>
            <Button onClick={() => setStep({ kind: "pick" })}>Try again</Button>
          </CardContent>
        </Card>
      )}

      {step.kind === "done" && (
        <Result
          document={step.document}
          facts={step.facts}
          duplicate={step.duplicate}
          onAnother={() => setStep({ kind: "pick" })}
        />
      )}
    </main>
  );
}

function Status({ text }: { text: string }) {
  return (
    <Card>
      <CardContent className="py-6 text-center text-sm">{text}</CardContent>
    </Card>
  );
}

function Reading({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const secs = Math.max(0, Math.round((now - startedAt) / 1000));
  return (
    <Card>
      <CardContent className="space-y-1 py-6 text-center">
        <p className="font-medium">Reading your record… {secs}s</p>
        <p className="text-sm text-muted-foreground">Usually 20–40 seconds. Every item will link back to this page.</p>
      </CardContent>
    </Card>
  );
}

function Result({
  document,
  facts: initialFacts,
  duplicate,
  onAnother,
}: {
  document: DocumentRow;
  facts: Fact[];
  duplicate?: boolean;
  onAnother: () => void;
}) {
  const [facts, setFacts] = useState(initialFacts);
  const verified = facts.filter((f) => f.verified).length;
  const unclear = facts.filter((f) => !f.legible).length;

  async function check(fact: Fact, value: "ok" | "wrong") {
    const next = fact.caregiver_check === value ? null : value;
    setFacts((fs) => fs.map((f) => (f.id === fact.id ? { ...f, caregiver_check: next } : f)));
    await fetch(`/api/facts/${fact.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ caregiver_check: next }),
    });
  }

  const groups = CATEGORY_ORDER.map((c) => ({ category: c, items: facts.filter((f) => f.category === c) })).filter(
    (g) => g.items.length,
  );

  return (
    <>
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

      <p className="text-sm text-muted-foreground">
        Check what we read. Tap ✓ if right, ✗ if wrong. Wrong items are not shown to the doctor.
      </p>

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
                  <div className="flex shrink-0 gap-1">
                    <Button
                      size="icon-sm"
                      variant={f.caregiver_check === "ok" ? "default" : "outline"}
                      aria-label="Correct"
                      onClick={() => check(f, "ok")}
                    >
                      ✓
                    </Button>
                    <Button
                      size="icon-sm"
                      variant={f.caregiver_check === "wrong" ? "destructive" : "outline"}
                      aria-label="Wrong"
                      onClick={() => check(f, "wrong")}
                    >
                      ✗
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="flex gap-2 pb-6">
        <Link href="/app" className={cn(buttonVariants({ size: "lg" }), "flex-1")}>
          Done
        </Link>
        <Button size="lg" variant="outline" className="flex-1" onClick={onAnother}>
          Add another
        </Button>
      </div>
    </>
  );
}
