import { Button } from "@/components/ui/button";
// Prepared for the existing job detail page; no public activation or data calls.
export function SaveJobButton() {
  return (
    <Button type="button" variant="outline" disabled title="Dashboard access is not activated">
      Save job · coming soon
    </Button>
  );
}
