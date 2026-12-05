"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FactList, OriginalFile, RecordSummaryCard, useFactChecks } from "@/components/records/record-detail";
import { buttonVariants } from "@/components/ui/button";
import type { DocumentRow, Fact } from "@/lib/types";

type Loaded = { document: DocumentRow; facts: Fact[]; fileUrl: string | null };

/** Caregiver's view of one record: the original photo/PDF and everything read from it, with ✓/✗ checks. */
export function RecordView({ id }: { id: number }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/documents/${id}`, { cache: "no-store" })
      .then(async (r) => {
        const body = await r.json();
        if (r.ok) setData(body);
        else setError(body.error ?? "Could not open this record.");
      })
      .catch(() => setError("Could not reach the server."));
  }, [id]);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Record</h1>
        <Link href="/app" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          ← Back
        </Link>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!data && !error && <p className="text-sm text-muted-foreground">Opening…</p>}
      {data && <Loaded data={data} />}
    </main>
  );
}

function Loaded({ data }: { data: Loaded }) {
  const { facts, check } = useFactChecks(data.facts);
  return (
    <>
      <RecordSummaryCard document={data.document} facts={facts} />
      <OriginalFile fileUrl={data.fileUrl} mime={data.document.mime} />
      <p className="text-sm text-muted-foreground">
        What we read from it. Tap ✓ if right, ✗ if wrong. Wrong items are not shown to the doctor.
      </p>
      <FactList facts={facts} onCheck={check} />
      <div className="pb-6" />
    </>
  );
}
