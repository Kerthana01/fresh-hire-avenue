import { AdSlot } from "@/components/advertising/AdSlot";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Search, X, Briefcase, ArrowRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { JobCard } from "@/components/JobCard";
import { JobFilters } from "@/components/JobFilters";
import { collectionPageSchema, safeJsonLd } from "@/lib/seo-schema";
import { categoriesQuery, jobsListQuery, PAGE_SIZE } from "@/lib/job-queries";
import {
  changeJobSearch,
  jobSearchSchema,
  JOB_SORT_OPTIONS,
  MAX_JOB_SEARCH_LENGTH,
  type JobSearch,
  type JobSort,
} from "@/lib/job-search";

export const Route = createFileRoute("/jobs/")({
  validateSearch: jobSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(categoriesQuery),
      context.queryClient.ensureQueryData(jobsListQuery(deps)),
    ]);
  },
  errorComponent: ({ error }) => (
    <div className="container mx-auto px-4 py-20 text-center" role="alert">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted-foreground">Check your search values and try again.</p>
      <Button asChild variant="outline" className="mt-5">
        <Link to="/jobs" search={{ page: 1, sort: "newest" }}>
          Reset search
        </Link>
      </Button>
    </div>
  ),
  notFoundComponent: () => (
    <div className="container mx-auto px-4 py-20 text-center">
      <h1 className="text-2xl font-bold">No jobs found</h1>
    </div>
  ),
  head: () => ({
    meta: [
      { title: "Browse all jobs — Career Alerts" },
      {
        name: "description",
        content:
          "Browse the latest job openings across freshers, internships, off-campus drives and experienced hiring.",
      },
      { property: "og:title", content: "Browse all jobs — Career Alerts" },
      {
        property: "og:description",
        content:
          "Browse verified job openings across freshers, internships, off-campus drives and experienced hiring on Career Alerts.",
      },
      { property: "og:url", content: "https://careeralerts.co.in/jobs" },
      { property: "og:image", content: "https://careeralerts.co.in/og-image.jpg" },
      { name: "twitter:title", content: "Browse all jobs — Career Alerts" },
      {
        name: "twitter:description",
        content:
          "Browse verified job openings across freshers, internships, off-campus drives and experienced hiring on Career Alerts.",
      },
      { name: "twitter:image", content: "https://careeralerts.co.in/og-image.jpg" },
    ],
    links: [{ rel: "canonical", href: "https://careeralerts.co.in/jobs" }],
    scripts: [
      {
        type: "application/ld+json",
        children: safeJsonLd(
          collectionPageSchema({
            name: "All Jobs — Career Alerts",
            description:
              "Browse verified job openings across freshers, internships, off-campus drives and experienced hiring on Career Alerts.",
            url: "https://careeralerts.co.in/jobs",
          }),
        ),
      },
    ],
  }),
  component: JobsPage,
});

function JobsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [qInput, setQInput] = useState(search.q ?? "");
  useEffect(() => {
    setQInput(search.q ?? "");
  }, [search.q]);

  const categories = useQuery(categoriesQuery);
  const jobs = useSuspenseQuery(jobsListQuery(search));
  const { page, sort } = search;
  const { items, count, invalidCategory } = jobs.data;
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const update = (changes: Partial<JobSearch>) =>
    navigate({ search: changeJobSearch(search, changes) });
  const reset = () => {
    setQInput("");
    navigate({ search: { page: 1, sort: "newest" } });
  };
  const applied = [
    { key: "q", label: "Keyword", value: search.q },
    {
      key: "category",
      label: "Category",
      value: categories.data?.find((c) => c.slug === search.category)?.name ?? search.category,
    },
    { key: "location", label: "Location", value: search.location },
    { key: "experience", label: "Experience text", value: search.experience },
  ] as const;

  return (
    <div>
      <section className="border-b border-border bg-secondary/40">
        <div className="mx-auto max-w-7xl px-4 py-9 sm:px-6 lg:px-8">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            Your next career move
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Find work that moves you forward.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
            Explore published jobs and internships. Search by role or company, then refine by
            category and the details that matter to you.
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              update({ q: qInput });
            }}
            role="search"
            aria-label="Search jobs"
            className="mt-6 flex max-w-3xl flex-col gap-2 rounded-xl border border-input bg-card p-2 shadow-[var(--shadow-soft)] sm:flex-row"
          >
            <div className="relative min-w-0 flex-1">
              <label htmlFor="jobs-keyword" className="sr-only">
                Role, company or location
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="jobs-keyword"
                value={qInput}
                onChange={(event) => setQInput(event.target.value)}
                maxLength={MAX_JOB_SEARCH_LENGTH}
                placeholder="Role, company or location"
                className="h-12 border-0 bg-transparent pl-10 pr-12 shadow-none"
              />
              {qInput && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Clear keyword search"
                  className="absolute right-1 top-1/2 -translate-y-1/2"
                  onClick={() => {
                    setQInput("");
                    update({ q: undefined });
                  }}
                >
                  <X aria-hidden="true" />
                </Button>
              )}
            </div>
            <Button type="submit" className="h-12 rounded-lg px-6">
              Search jobs <ArrowRight aria-hidden="true" />
            </Button>
          </form>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-8 lg:px-8">
        <JobFilters
          values={{
            category: search.category,
            location: search.location,
            experience: search.experience,
          }}
          categories={categories.data ?? []}
          onApply={(values) => update(values)}
          onClear={() =>
            update({ category: undefined, location: undefined, experience: undefined })
          }
        />

        <section aria-label="Job search results" className="min-w-0">
          <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div aria-live="polite" aria-atomic="true">
              <h2 className="text-lg font-semibold">
                {count.toLocaleString("en-IN")} {count === 1 ? "job" : "jobs"} found
              </h2>
              {items.length > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Showing {(page - 1) * PAGE_SIZE + 1}–{(page - 1) * PAGE_SIZE + items.length} of{" "}
                  {count.toLocaleString("en-IN")} published listings
                </p>
              )}
            </div>
            <div className="flex items-center gap-3">
              <label htmlFor="jobs-sort" className="shrink-0 text-sm text-muted-foreground">
                Sort by
              </label>
              <select
                id="jobs-sort"
                value={sort}
                onChange={(event) => update({ sort: event.target.value as JobSort })}
                className="h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm sm:w-40"
              >
                {JOB_SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(applied.some((filter) => filter.value) || sort !== "newest" || page > 1) && (
            <div
              className="mb-6 flex flex-wrap items-center gap-2"
              aria-label="Applied search filters"
            >
              {applied
                .filter((filter) => filter.value)
                .map((filter) => (
                  <Button
                    key={filter.key}
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-auto min-h-9 max-w-full whitespace-normal text-left"
                    aria-label={"Remove " + filter.label.toLowerCase() + " filter"}
                    onClick={() => {
                      if (filter.key === "q") setQInput("");
                      update({ [filter.key]: undefined });
                    }}
                  >
                    <span className="min-w-0 break-words">
                      {filter.label}: {filter.value}
                    </span>
                    <X className="shrink-0" aria-hidden="true" />
                  </Button>
                ))}
              <Button type="button" variant="ghost" size="sm" onClick={reset}>
                Reset all
              </Button>
            </div>
          )}

          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-input bg-card px-6 py-12 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-secondary text-primary">
                <Briefcase className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-semibold">
                {invalidCategory
                  ? "This category could not be found"
                  : page > totalPages
                    ? "This page has no results"
                    : "No matching opportunities right now"}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                {invalidCategory
                  ? "Choose an existing category or clear the category filter to continue."
                  : page > totalPages
                    ? "Return to the first page while keeping your current search."
                    : "Try fewer filters or a different keyword. Experience and location filters look for your words within listing text, ignoring letter case."}
              </p>
              <Button
                variant="outline"
                className="mt-5"
                onClick={() => {
                  if (page > totalPages && !invalidCategory)
                    navigate({ search: { ...search, page: 1 } });
                  else reset();
                }}
              >
                {page > totalPages && !invalidCategory
                  ? "Go to first page"
                  : "Clear search and filters"}
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {items.map((job) => (
                <JobCard key={job.slug} job={job} />
              ))}
            </div>
          )}

          <AdSlot
            placement="job-results"
            content={{
              status: items.length > 0 ? "ready" : "empty",
              substantive: items.length > 0,
            }}
          />

          {totalPages > 1 && items.length > 0 && (
            <nav
              aria-label="Job result pages"
              className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6"
            >
              <Button
                variant="outline"
                className="h-11"
                disabled={page <= 1}
                onClick={() => navigate({ search: { ...search, page: page - 1 } })}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground" aria-current="page">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                className="h-11"
                disabled={page >= totalPages}
                onClick={() => navigate({ search: { ...search, page: page + 1 } })}
              >
                Next
              </Button>
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
