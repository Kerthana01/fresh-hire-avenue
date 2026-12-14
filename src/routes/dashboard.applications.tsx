import { createFileRoute } from "@tanstack/react-router";
import { DashboardPage } from "@/components/dashboard/DashboardWorkspace";
export const Route = createFileRoute("/dashboard/applications")({
  ssr: false,
  component: () => <DashboardPage page="applications" />,
});
