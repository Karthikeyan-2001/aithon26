import Link from "next/link";

// Caregiver area header. Sign-in is simulated for the demo (one fixed caregiver account);
// listed under "simulated" on the real-vs-simulated slide.
export default function CaregiverLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="flex items-center justify-between border-b px-4 py-2 text-xs print:hidden">
        <Link href="/app" className="font-semibold">
          CareHandover
        </Link>
        <span
          className="flex items-center gap-1.5 text-muted-foreground"
          title="Demo sign-in: simulated, one fixed caregiver account"
        >
          <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
            M
          </span>
          Signed in as Meena · demo account
        </span>
      </div>
      {children}
    </>
  );
}
