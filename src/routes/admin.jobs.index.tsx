import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import {
  adminJobsQuery,
  adminCategoriesQuery,
  initialJobFilters,
  type JobFilters,
} from "@/lib/admin/queries";
import { AdminPageHeading, AdminState, AdminPagination } from "@/components/admin/AdminShared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, Search, RefreshCw, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

export const Route = createFileRoute("/admin/jobs/")({ component: AdminJobsList });
function AdminJobsList() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const owner = user?.id ?? "";
  const [filters, setFilters] = useState(initialJobFilters);
  const [search, setSearch] = useState("");
  const update = (patch: Partial<JobFilters>) =>
    setFilters((current) => ({ ...current, ...patch, page: 1 }));
  const deletionInFlight = useRef(false);
  const jobs = useQuery(adminJobsQuery(owner, filters));
  const categories = useQuery(adminCategoriesQuery(owner));
  const del = useMutation({
    retry: false,
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from("jobs").delete().eq("id", id).select("id");
      if (error || !Array.isArray(data) || data.length !== 1 || data[0]?.id !== id)
        throw new Error("Job deletion was not confirmed.");
    },
    onSuccess: () => {
      toast.success("Job deleted");
      qc.invalidateQueries({ queryKey: ["admin", owner] });
      qc.invalidateQueries({ queryKey: ["jobs"] });
      if (jobs.data?.items.length === 1 && filters.page > 1)
        setFilters((current) => ({ ...current, page: current.page - 1 }));
    },
    onError: () =>
      toast.error("Job deletion could not be confirmed. Refresh the list before trying again."),
    onSettled: () => {
      deletionInFlight.current = false;
    },
  });
  const reset = () => {
    setSearch("");
    setFilters(initialJobFilters);
  };
  const selectClass =
    "h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary";
  return (
    <div>
      <AdminPageHeading
        title="Job Management"
        description="Find the right listing, review its status and make your next update."
        action={
          <Button asChild>
            <Link to="/admin/jobs/new">
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              New job
            </Link>
          </Button>
        }
      />
      <div className="mb-5 rounded-2xl border border-border bg-card p-4">
        <form
          aria-label="Search jobs"
          onSubmit={(event) => {
            event.preventDefault();
            update({ q: search });
          }}
          className="flex gap-2"
        >
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Search job titles or companies"
              maxLength={160}
              placeholder="Search job titles or companies…"
              value={search}
              onChange={(event) => setSearch(event.target.value.replace(/\p{Cc}/gu, ""))}
              className="pl-9"
            />
          </div>
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-[1fr_1fr_1fr_auto_auto]">
          <label className="flex min-w-0 flex-col gap-1.5 text-xs text-muted-foreground">
            Publication status
            <select
              aria-label="Publication status"
              className={selectClass}
              value={filters.status}
              onChange={(event) =>
                update({
                  status:
                    event.target.value === "published"
                      ? "published"
                      : event.target.value === "draft"
                        ? "draft"
                        : "all",
                })
              }
            >
              <option value="all">All statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-xs text-muted-foreground">
            Category
            <select
              aria-label="Job category"
              className={selectClass}
              value={filters.category}
              disabled={categories.isPending || categories.isError}
              onChange={(event) => update({ category: event.target.value })}
            >
              <option value="">All categories</option>
              {categories.data?.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-xs text-muted-foreground">
            Sort by
            <select
              aria-label="Sort jobs"
              className={selectClass}
              value={filters.sort}
              onChange={(event) =>
                update({
                  sort:
                    event.target.value === "oldest"
                      ? "oldest"
                      : event.target.value === "company"
                        ? "company"
                        : event.target.value === "title"
                          ? "title"
                          : "newest",
                })
              }
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="title">Job title A–Z</option>
              <option value="company">Company A–Z</option>
            </select>
          </label>
          <label className="flex min-h-10 cursor-pointer items-center gap-2 self-end text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-emerald-700"
              checked={filters.featured}
              onChange={(event) => update({ featured: event.target.checked })}
            />
            Featured only
          </label>
          <Button
            type="button"
            variant="ghost"
            className="col-span-2 self-end xl:col-span-1"
            onClick={reset}
          >
            Reset
          </Button>
        </div>
        {categories.isError && (
          <p role="status" className="mt-3 text-xs text-muted-foreground">
            Category filtering is unavailable.{" "}
            <button
              type="button"
              onClick={() => void categories.refetch()}
              className="font-medium text-primary underline"
            >
              Retry categories
            </button>
          </p>
        )}
      </div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {jobs.isError
            ? "Listing unavailable"
            : jobs.isPending
              ? "Loading listings…"
              : `${jobs.data.count} matching ${jobs.data.count === 1 ? "job" : "jobs"}`}
        </p>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label="Refresh jobs"
          disabled={jobs.isFetching}
          onClick={() => void jobs.refetch()}
        >
          <RefreshCw
            className={`mr-1.5 h-3.5 w-3.5 ${jobs.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`}
          />
          Refresh
        </Button>
      </div>
      {jobs.isPending ? (
        <AdminState kind="loading" title="Loading your listings…" />
      ) : jobs.isError ? (
        <AdminState
          kind="error"
          title="Jobs could not be loaded"
          description="Check your connection and try again. Your listings have not been changed."
          retry={() => void jobs.refetch()}
        />
      ) : jobs.data.items.length === 0 ? (
        <AdminState
          kind="empty"
          title={filters.page > 1 ? "No listings on this page" : "No matching jobs"}
          description="Try another search, reset the filters or create a new listing."
        />
      ) : (
        <div
          role="region"
          aria-label="Job table. Scroll horizontally to view all columns."
          tabIndex={0}
          className="overflow-x-auto rounded-2xl border border-border bg-card focus-visible:outline-2 focus-visible:outline-primary"
        >
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Job listings and management actions</caption>
            <thead className="border-b border-border bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th scope="col" className="px-5 py-3.5 font-medium">
                  Listing
                </th>
                <th scope="col" className="px-4 py-3.5 font-medium">
                  Status
                </th>
                <th scope="col" className="px-4 py-3.5 font-medium">
                  Created
                </th>
                <th scope="col" className="px-4 py-3.5 text-right font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {jobs.data.items.map((job) => (
                <tr key={job.id} className="transition-colors hover:bg-secondary/25">
                  <td className="max-w-[420px] px-5 py-4">
                    <Link
                      to="/admin/jobs/$id"
                      params={{ id: job.id }}
                      className="font-semibold leading-5 hover:text-primary [overflow-wrap:anywhere]"
                    >
                      {job.job_title}
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                      {job.company_name}
                    </p>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant={job.is_published ? "default" : "outline"}>
                        {job.is_published ? "Published" : "Draft"}
                      </Badge>
                      {job.is_featured && <Badge variant="secondary">Featured</Badge>}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-xs text-muted-foreground">
                    {format(new Date(job.created_at), "dd MMM yyyy")}
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex justify-end gap-1">
                      {job.is_published && (
                        <Button asChild variant="ghost" size="icon" className="h-8 w-8">
                          <a href={`/jobs/${job.slug}`} aria-label={`View ${job.job_title}`}>
                            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                          </a>
                        </Button>
                      )}
                      <Button asChild variant="ghost" size="icon" className="h-8 w-8">
                        <Link
                          to="/admin/jobs/$id"
                          params={{ id: job.id }}
                          aria-label={`Edit ${job.job_title}`}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        aria-label={`Delete ${job.job_title}`}
                        aria-busy={del.isPending}
                        disabled={del.isPending}
                        onClick={() => {
                          if (deletionInFlight.current || del.isPending) return;
                          if (!confirm(`Delete "${job.job_title}"?`)) return;
                          deletionInFlight.current = true;
                          del.mutate(job.id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!jobs.isError && jobs.data && (
        <AdminPagination
          page={filters.page}
          count={jobs.data.count}
          pending={jobs.isFetching}
          onPage={(page) => setFilters((current) => ({ ...current, page }))}
        />
      )}
    </div>
  );
}
