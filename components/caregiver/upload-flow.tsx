"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FactList, RecordSummaryCard, useFactChecks } from "@/components/records/record-detail";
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
  const { facts, check } = useFactChecks(initialFacts);
  return (
    <>
      <RecordSummaryCard document={document} facts={facts} duplicate={duplicate} />
      <p className="text-sm text-muted-foreground">
        Check what we read. Tap ✓ if right, ✗ if wrong. Wrong items are not shown to the doctor.
      </p>
      <FactList facts={facts} onCheck={check} />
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
