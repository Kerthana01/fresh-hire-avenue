import { createFileRoute } from "@tanstack/react-router";
import { DashboardPage } from "@/components/dashboard/DashboardWorkspace";
export const Route = createFileRoute("/dashboard/saved-jobs")({
  ssr: false,
  component: () => <DashboardPage page="saved" />,
});
