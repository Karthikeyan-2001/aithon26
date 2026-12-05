"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

/**
 * Printed only (hidden on screen): QR to the live handover so a doctor holding the paper copy
 * can still open the original records while the link is valid.
 */
export function PrintHeader({ url, expiresAt }: { url: string; expiresAt: string }) {
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 0, width: 220 }).then(setQr).catch(() => setQr(null));
  }, [url]);

  return (
    <div className="mb-3 hidden items-center gap-4 border-b pb-3 print:flex">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {qr && <img src={qr} alt="QR code to the online handover" className="size-24" />}
      <div className="text-xs">
        <p className="font-semibold">Scan to see the original records behind every line</p>
        <p>
          Link valid until {new Date(expiresAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.
          After that, ask the caregiver for a new one.
        </p>
        <p className="mt-1 break-all text-[10px] text-muted-foreground">{url}</p>
      </div>
    </div>
  );
}
