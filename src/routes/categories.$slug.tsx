import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Briefcase, Search, ArrowRight } from "lucide-react";
import { JobCard } from "@/components/JobCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { categoryLabel, cleanTitle, collectionPageSchema, safeJsonLd } from "@/lib/seo-schema";
import {
  categoryBySlugQuery,
  categoryPublishedCountQuery,
  jobsListQuery,
  PAGE_SIZE,
} from "@/lib/job-queries";
import {
  jobSearchSchema,
  changeJobSearch,
  JOB_SORT_OPTIONS,
  MAX_JOB_SEARCH_LENGTH,
  type JobSort,
} from "@/lib/job-search";

export const Route = createFileRoute("/categories/$slug")({
  validateSearch: jobSearchSchema.pick({ q: true, sort: true, page: true }),
  loaderDeps: ({ search }) => search,
  loader: async ({ params, context, deps }) => {
    const category = await context.queryClient.fetchQuery(categoryBySlugQuery(params.slug));
    if (!category) throw notFound();
    const [jobCount, result] = await Promise.all([
      context.queryClient.fetchQuery(categoryPublishedCountQuery(category.id)),
      context.queryClient.fetchQuery(jobsListQuery({ ...deps, category: params.slug })),
    ]);
    return { ...category, jobCount, result };
  },
  pendingComponent: () => (
    <div role="status" className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted-foreground">
      Loading category opportunities…
    </div>
  ),
  head: ({ loaderData, params }) => {
    const label = loaderData ? categoryLabel(loaderData.name) : "Category";
    const pageTitle = `${label} — Career Alerts`;
    const desc =
      cleanTitle(loaderData?.description) ||
      `Latest ${label.toLowerCase()}, internships and off-campus drives from top companies, updated daily on Career Alerts.`;
    return {
      meta: [
        { title: pageTitle },
        { name: "description", content: desc },
        { property: "og:title", content: pageTitle },
        { property: "og:description", content: desc },
        { property: "og:url", content: `https://careeralerts.co.in/categories/${params.slug}` },
        { property: "og:image", content: "https://careeralerts.co.in/og-image.jpg" },
        { name: "twitter:title", content: pageTitle },
        { name: "twitter:description", content: desc },
        { name: "twitter:image", content: "https://careeralerts.co.in/og-image.jpg" },
        // Empty categories are not indexable; this lifts automatically once a job is assigned.
        ...(loaderData && loaderData.jobCount === 0
          ? [{ name: "robots", content: "noindex, follow" }]
          : []),
      ],
      links: [{ rel: "canonical", href: `https://careeralerts.co.in/categories/${params.slug}` }],
      scripts: [
        {
          type: "application/ld+json",
          children: safeJsonLd(
            collectionPageSchema({
              name: pageTitle,
              description: desc,
              url: `https://careeralerts.co.in/categories/${params.slug}`,
            }),
          ),
        },
      ],
    };
  },
  notFoundComponent: () => (
    <div className="container mx-auto px-4 py-20 text-center">
      <h1 className="text-2xl font-bold">Category not found</h1>
      <Link to="/jobs" className="mt-4 inline-block text-primary hover:underline">
        Browse all jobs
      </Link>
    </div>
  ),
  errorComponent: () => (
    <div className="container mx-auto px-4 py-20 text-center" role="alert">
      <h1 className="text-2xl font-bold">Category jobs could not be loaded</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Please check your search values or try again later.
      </p>
      <Link to="/jobs" className="mt-5 inline-block text-sm text-primary hover:underline">
        Browse all jobs
      </Link>
    </div>
  ),
  component: CategoryPage,
});

function CategoryPage() {
  const { slug } = Route.useParams();
  const category = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [q, setQ] = useState(search.q ?? "");
  useEffect(() => {
    setQ(search.q ?? "");
  }, [search.q]);
  const { items, count } = category.result;
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const reset = () => {
    setQ("");
    navigate({ search: { page: 1, sort: "newest" } });
  };

  return (
    <div>
      <section className="border-b border-border bg-secondary/40">
        <div className="mx-auto max-w-7xl px-4 py-9 sm:px-6 lg:px-8">
          <nav
            aria-label="Breadcrumb"
            className="mb-6 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
          >
            <Link to="/" className="hover:text-primary">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <Link to="/jobs" className="hover:text-primary">
              Find jobs
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{category.name}</span>
          </nav>
          <div className="flex items-start gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl border border-primary/15 bg-background text-primary">
              <Briefcase className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                Explore your field
              </p>
              <h1 className="break-words text-3xl font-semibold tracking-tight sm:text-4xl">
                {categoryLabel(category.name)}
              </h1>
              <p className="mt-3 text-sm text-muted-foreground">
                {category.jobCount.toLocaleString("en-IN")} published{" "}
                {category.jobCount === 1 ? "listing" : "listings"} in this category
              </p>
            </div>
          </div>
          {category.description && (
            <p className="mt-5 max-w-3xl text-sm leading-7 text-muted-foreground">
              {category.description}
            </p>
          )}
        </div>
      </section>

      <section
        aria-label="Category job results"
        className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"
      >
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <form
            role="search"
            aria-label="Search jobs in this category"
            className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row lg:max-w-xl"
            onSubmit={(event) => {
              event.preventDefault();
              navigate({ search: changeJobSearch(search, { q }) });
            }}
          >
            <div className="relative min-w-0 flex-1">
              <label htmlFor="category-job-search" className="sr-only">
                Role, company or location
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="category-job-search"
                value={q}
                onChange={(event) => setQ(event.target.value)}
                maxLength={MAX_JOB_SEARCH_LENGTH}
                placeholder="Role, company or location"
                className="h-11 pl-10"
              />
            </div>
            <Button type="submit" className="h-11">
              Search jobs <ArrowRight aria-hidden="true" />
            </Button>
          </form>
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="category-job-sort" className="text-sm text-muted-foreground">
              Sort by
            </label>
            <select
              id="category-job-sort"
              value={search.sort}
              onChange={(event) =>
                navigate({
                  search: changeJobSearch(search, { sort: event.target.value as JobSort }),
                })
              }
              className="h-11 rounded-md border border-input bg-background px-3 text-sm"
            >
              {JOB_SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <Button asChild variant="outline" className="h-11">
              <Link to="/jobs" search={{ ...search, category: slug, page: 1 }}>
                More filters
              </Link>
            </Button>
          </div>
        </div>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 aria-live="polite" className="text-lg font-semibold">
            {count.toLocaleString("en-IN")}{" "}
            {count === 1 ? "matching opportunity" : "matching opportunities"}
          </h2>
          {(search.q || search.sort !== "newest" || search.page > 1) && (
            <Button variant="ghost" size="sm" onClick={reset}>
              Clear search and sorting
            </Button>
          )}
        </div>
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-input bg-card px-6 py-12 text-center">
            <Briefcase className="mx-auto h-7 w-7 text-primary" aria-hidden="true" />
            <h3 className="mt-4 text-lg font-semibold">
              {category.jobCount === 0
                ? "No published openings in this category yet"
                : search.page > totalPages
                  ? "This page has no results"
                  : "No jobs match this search"}
            </h3>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted-foreground">
              {category.jobCount === 0
                ? "New opportunities will appear here when they are published. You can explore other categories in the meantime."
                : "Try a different keyword or return to the first page of category results."}
            </p>
            {category.jobCount > 0 ? (
              <Button variant="outline" className="mt-5" onClick={reset}>
                Reset category search
              </Button>
            ) : (
              <Button asChild variant="outline" className="mt-5">
                <Link to="/jobs">Browse all jobs</Link>
              </Button>
            )}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {items.map((job) => (
              <JobCard key={job.slug} job={job} />
            ))}
          </div>
        )}

        {totalPages > 1 && items.length > 0 && (
          <nav
            aria-label="Category job pages"
            className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6"
          >
            <Button
              variant="outline"
              className="h-11"
              disabled={search.page <= 1}
              onClick={() => navigate({ search: { ...search, page: search.page - 1 } })}
            >
              Previous
            </Button>
            <span aria-current="page" className="text-sm text-muted-foreground">
              Page {search.page} of {totalPages}
            </span>
            <Button
              variant="outline"
              className="h-11"
              disabled={search.page >= totalPages}
              onClick={() => navigate({ search: { ...search, page: search.page + 1 } })}
            >
              Next
            </Button>
          </nav>
        )}
      </section>
    </div>
  );
}
