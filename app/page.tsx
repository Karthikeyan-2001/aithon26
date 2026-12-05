import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-5 py-10">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">CareHandover</h1>
        <p className="text-muted-foreground">
          Turn a bag of hospital papers into a one-page, sourced history the next doctor can trust.
        </p>
      </div>
      <Link href="/app" className={buttonVariants({ size: "lg" })}>
        Open caregiver app
      </Link>
      <p className="text-xs text-muted-foreground">
        Doctors open a shared handover from the QR code or link the caregiver gives them.
      </p>
    </main>
  );
}
