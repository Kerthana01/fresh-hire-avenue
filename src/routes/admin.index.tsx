import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Briefcase,
  FileCheck2,
  FilePenLine,
  FolderTree,
  Mail,
  Plus,
  RefreshCw,
} from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@/lib/auth";
import { adminJobsQuery, adminMetricQuery, initialJobFilters } from "@/lib/admin/queries";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AdminPageHeading, AdminState } from "@/components/admin/AdminShared";

export const Route = createFileRoute("/admin/")({ component: AdminOverview });
const metrics = [
  { key: "jobs", label: "Total jobs", description: "All saved listings", icon: Briefcase },
  { key: "published", label: "Published", description: "Visible on the website", icon: FileCheck2 },
  { key: "drafts", label: "Drafts", description: "Not publicly listed", icon: FilePenLine },
  {
    key: "subscribers",
    label: "Subscribers",
    description: "Current subscription records",
    icon: Mail,
  },
] as const;
function Metric({ owner, item }: { owner: string; item: (typeof metrics)[number] }) {
  const metric = useQuery(adminMetricQuery(owner, item.key));
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
        <span className="rounded-lg bg-secondary p-2 text-primary">
          <item.icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-tight" aria-live="polite">
        {metric.isError ? (
          <span className="text-base text-muted-foreground">Unavailable</span>
        ) : metric.isPending ? (
          "—"
        ) : (
          metric.data.toLocaleString("en-IN")
        )}
      </p>
      <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
        {metric.isError
          ? "This total could not be loaded."
          : metric.isPending
            ? "Loading database total…"
            : item.description}
      </p>
      {metric.isError && (
        <button
          type="button"
          onClick={() => void metric.refetch()}
          className="mt-2 text-xs font-semibold text-primary underline underline-offset-2"
        >
          Retry {item.label.toLowerCase()} count
        </button>
      )}
    </div>
  );
}
function AdminOverview() {
  const { user } = useAuth();
  const owner = user?.id ?? "";
  const queryClient = useQueryClient();
  const recent = useQuery(adminJobsQuery(owner, initialJobFilters, 5));
  const categories = useQuery(adminMetricQuery(owner, "categories"));
  const actions = [
    {
      to: "/admin/jobs/new",
      label: "Create a job",
      description: "Add your next opportunity",
      icon: Plus,
    },
    {
      to: "/admin/jobs",
      label: "Manage listings",
      description: "Find, review and edit jobs",
      icon: Briefcase,
    },
    {
      to: "/admin/categories",
      label: "Organise categories",
      description: categories.isError
        ? "Category total unavailable"
        : categories.data === undefined
          ? "Loading categories…"
          : `${categories.data} categories`,
      icon: FolderTree,
    },
    {
      to: "/admin/subscribers",
      label: "Manage subscribers",
      description: "Search records and export CSV",
      icon: Mail,
    },
  ] as const;
  return (
    <div>
      <AdminPageHeading
        title="Your publishing overview"
        description="A clear view of your content. Keep listings current and your next update moving."
        action={
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Refresh dashboard"
              onClick={() => void queryClient.invalidateQueries({ queryKey: ["admin", owner] })}
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button asChild>
              <Link to="/admin/jobs/new">
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                New job
              </Link>
            </Button>
          </div>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((item) => (
          <Metric key={item.key} owner={owner} item={item} />
        ))}
      </div>
      <div className="mt-6 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <h2 className="font-semibold">Recent listings</h2>
              <p className="mt-1 text-xs text-muted-foreground">Your most recently created jobs</p>
            </div>
            <Link
              to="/admin/jobs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="p-3">
            {recent.isPending ? (
              <AdminState kind="loading" title="Loading recent jobs…" />
            ) : recent.isError ? (
              <AdminState
                kind="error"
                title="Recent listings are unavailable"
                description="Your saved jobs have not been changed."
                retry={() => void recent.refetch()}
              />
            ) : recent.data.items.length === 0 ? (
              <AdminState
                kind="empty"
                title="Your next listing starts here"
                description="Create a job to begin building your content library."
              />
            ) : (
              <ul className="divide-y divide-border">
                {recent.data.items.map((job) => (
                  <li key={job.id}>
                    <Link
                      to="/admin/jobs/$id"
                      params={{ id: job.id }}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-4 transition-colors hover:bg-secondary/60 focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold [overflow-wrap:anywhere]">
                          {job.job_title}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                          {job.company_name} · {format(new Date(job.created_at), "dd MMM yyyy")}
                        </p>
                      </div>
                      <Badge variant={job.is_published ? "default" : "outline"}>
                        {job.is_published ? "Published" : "Draft"}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">Quick actions</h2>
          <p className="mt-1 text-xs text-muted-foreground">Less searching. More publishing.</p>
          <div className="mt-4 space-y-1">
            {actions.map((action) => (
              <Link
                key={action.to}
                to={action.to}
                className="group flex items-start gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-secondary/60 focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="rounded-lg bg-secondary p-2 text-primary">
                  <action.icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-medium group-hover:text-primary">
                    {action.label}
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                    {action.description}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>
      <p className="mt-5 text-xs leading-5 text-muted-foreground">
        Database-backed totals. Refresh this overview to retrieve the latest records; unavailable
        data is never shown as zero.
      </p>
    </div>
  );
}
