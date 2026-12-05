import { UploadFlow } from "@/components/caregiver/upload-flow";

// Add a record: camera/file → upload to Storage → Claude reads it → caregiver checks the facts.
export default async function UploadPage({ searchParams }: PageProps<"/app/upload">) {
  const { visit } = await searchParams;
  const visitId = typeof visit === "string" && /^\d+$/.test(visit) ? Number(visit) : null;
  return <UploadFlow visitId={visitId} />;
}
