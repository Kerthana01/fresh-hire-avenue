import { createFileRoute } from "@tanstack/react-router";
import { DashboardPage } from "@/components/dashboard/DashboardWorkspace";
export const Route = createFileRoute("/dashboard/tools")({
  ssr: false,
  component: () => <DashboardPage page="tools" />,
});
