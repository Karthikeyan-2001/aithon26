import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// Caregiver home (PLAN.md §3): patient card, visit timeline, completeness, alerts.
// Placeholder until the timeline API exists.
export default function CaregiverHome() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-6">
      <h1 className="text-xl font-semibold">Rajan K. · 64</h1>
      <Card>
        <CardHeader>
          <CardTitle>Visit timeline</CardTitle>
          <CardDescription>Coming next: visits, records and completeness.</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Caregiver: Meena (daughter)
        </CardContent>
      </Card>
    </main>
  );
}
