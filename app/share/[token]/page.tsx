import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// Clinician view (PLAN.md §3). The token is validated server-side by GET /api/s/:token.
// Placeholder until that route exists.
export default async function ClinicianView({ params }: PageProps<"/share/[token]">) {
  await params; // token will be used once /api/s/:token exists

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-6">
      <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
        Shared by the caregiver · patient-held records · not medical advice
      </p>
      <Card>
        <CardHeader>
          <CardTitle>Visit handover</CardTitle>
          <CardDescription>Coming next: the sourced handover brief.</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Every line will link to the original page and quote.
        </CardContent>
      </Card>
    </main>
  );
}
