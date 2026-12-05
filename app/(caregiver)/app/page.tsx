import { CaregiverHome } from "@/components/caregiver/home";
import { ResetDemo } from "@/components/caregiver/reset-demo";

// Caregiver home (PLAN.md §3): patient card, upcoming visit, visit timeline with completeness and gaps.
// ResetDemo sits outside the timeline so it stays on screen while the data is being rebuilt.
export default function CaregiverHomePage() {
  return (
    <>
      <CaregiverHome />
      <ResetDemo />
    </>
  );
}
