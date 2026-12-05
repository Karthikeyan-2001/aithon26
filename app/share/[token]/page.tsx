import { ClinicianView } from "@/components/clinician/clinician-view";

// Clinician view (PLAN.md §3): opened from the caregiver's QR/link. No login; the token is the key.
export default async function SharePage({ params }: PageProps<"/share/[token]">) {
  const { token } = await params;
  return <ClinicianView token={token} />;
}
