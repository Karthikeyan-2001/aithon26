import { notFound } from "next/navigation";
import { RecordView } from "@/components/caregiver/record-view";

// One record: the original photo/PDF plus what was read from it.
export default async function RecordPage({ params }: PageProps<"/app/records/[id]">) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  return <RecordView id={Number(id)} />;
}
