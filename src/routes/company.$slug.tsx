import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Briefcase, Search, ArrowRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AdvertisingJobGrid } from "@/components/advertising/AdvertisingJobGrid";
import { JobFilters } from "@/components/JobFilters";
import { CompanyLogo } from "@/components/CompanyLogo";
import {
  collectionPageSchema,
  breadcrumbSchema,
  SITE_URL,
  SITE_NAME,
  safeJsonLd,
} from "@/lib/seo-schema";
import {
  companyDirectoryQuery,
  companyJobsPage,
  categoriesQuery,
  PAGE_SIZE,
} from "@/lib/job-queries";
import {
  jobSearchSchema,
  changeJobSearch,
  JOB_SORT_OPTIONS,
  MAX_JOB_SEARCH_LENGTH,
  type JobSearch,
  type JobSort,
} from "@/lib/job-search";

export const Route = createFileRoute("/company/$slug")({
  validateSearch: jobSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, params, deps }) => {
    const [directory, categories] = await Promise.all([
      context.queryClient.fetchQuery(companyDirectoryQuery),
      context.queryClient.fetchQuery(categoriesQuery),
    ]);
    const page = companyJobsPage(directory, params.slug, deps, categories);
    if (!page.company) throw notFound();
    return { ...page, company: page.company, categories };
  },
  pendingComponent: () => (
    <div role="status" className="mx-auto max-w-7xl px-4 py-12 text-sm text-muted-foreground">
      Loading company opportunities…
    </div>
  ),
  notFoundComponent: () => (
    <div className="container mx-auto px-4 py-20 text-center">
      <h1 className="text-2xl font-bold">Company not found</h1>
      <Link to="/jobs" className="mt-4 inline-block text-primary hover:underline">
        Browse all jobs
      </Link>
    </div>
  ),
  errorComponent: () => (
    <div className="container mx-auto px-4 py-20 text-center" role="alert">
      <h1 className="text-2xl font-bold">Company jobs could not be loaded</h1>
      <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-muted-foreground">
        The data may be unavailable or incomplete. We do not display partial company totals. Please
        check your search or try again later.
      </p>
      <Link to="/jobs" className="mt-5 inline-block text-sm text-primary hover:underline">
        Browse all jobs
      </Link>
    </div>
  ),
  head: ({ params, loaderData }) => {
    const name = params.slug
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
    const title = `${name} Jobs & Careers | Career Alerts`;
    const description = `Browse the latest verified job openings, internships and off-campus drives at ${name}. Updated daily on Career Alerts.`;
    const image = "https://careeralerts.co.in/og-image.jpg";
    return {
      meta: [
        { title },
        ...(loaderData && loaderData.total === 0
          ? [{ name: "robots", content: "noindex, follow" }]
          : []),
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: `https://careeralerts.co.in/company/${params.slug}` },
        { property: "og:image", content: image },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: image },
      ],
      links: [{ rel: "canonical", href: `https://careeralerts.co.in/company/${params.slug}` }],
      scripts: [
        {
          type: "application/ld+json",
          children: safeJsonLd(
            collectionPageSchema({
              name: title,
              description,
              url: `${SITE_URL}/company/${params.slug}`,
            }),
          ),
        },
        {
          type: "application/ld+json",
          children: safeJsonLd({
            "@context": "https://schema.org",
            "@type": "Organization",
            name,
            url: `${SITE_URL}/company/${params.slug}`,
            sameAs: `${SITE_URL}/company/${params.slug}`,
            mainEntityOfPage: {
              "@type": "WebPage",
              "@id": `${SITE_URL}/company/${params.slug}`,
            },
            publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
          }),
        },
        {
          type: "application/ld+json",
          children: safeJsonLd(
            breadcrumbSchema([
              { name: "Home", url: `${SITE_URL}/` },
              { name: "Jobs", url: `${SITE_URL}/jobs` },
              { name, url: `${SITE_URL}/company/${params.slug}` },
            ]),
          ),
        },
      ],
    };
  },
  component: CompanyPage,
});

function CompanyPage() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [q, setQ] = useState(search.q ?? "");
  useEffect(() => {
    setQ(search.q ?? "");
  }, [search.q]);
  const totalPages = Math.max(1, Math.ceil(data.count / PAGE_SIZE));
  const update = (changes: Partial<JobSearch>) =>
    navigate({ search: changeJobSearch(search, changes) });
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
            <span aria-current="page">{data.company.name}</span>
          </nav>
          <div className="flex items-start gap-4">
            <CompanyLogo name={data.company.name} logo={data.company.logo} size="lg" priority />
            <div className="min-w-0">
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                Explore company opportunities
              </p>
              <h1 className="break-words text-3xl font-semibold tracking-tight sm:text-4xl">
                {data.company.name} Careers &amp; Jobs
              </h1>
              <p className="mt-3 text-sm text-muted-foreground">
                {data.total.toLocaleString("en-IN")} published{" "}
                {data.total === 1 ? "listing" : "listings"} on Career Alerts
              </p>
            </div>
          </div>
          <p className="mt-5 max-w-3xl text-sm leading-7 text-muted-foreground">
            Explore the published roles listed for {data.company.name}. These counts describe
            opportunities on Career Alerts, not the employer’s total vacancies.
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-8 lg:px-8">
        <JobFilters
          categories={data.categories}
          values={{
            category: search.category,
            location: search.location,
            experience: search.experience,
          }}
          onApply={update}
          onClear={() =>
            update({ category: undefined, location: undefined, experience: undefined })
          }
        />
        <section aria-label="Company job results" className="min-w-0">
          <form
            role="search"
            aria-label="Search this company's jobs"
            className="mb-5 flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              update({ q });
            }}
          >
            <div className="relative min-w-0 flex-1">
              <label htmlFor="company-job-search" className="sr-only">
                Role, location or experience
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="company-job-search"
                value={q}
                onChange={(event) => setQ(event.target.value)}
                maxLength={MAX_JOB_SEARCH_LENGTH}
                placeholder="Role, location or experience"
                className="h-11 pl-10"
              />
            </div>
            <Button type="submit" className="h-11">
              Search jobs <ArrowRight aria-hidden="true" />
            </Button>
          </form>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 aria-live="polite" className="text-lg font-semibold">
              {data.count.toLocaleString("en-IN")}{" "}
              {data.count === 1 ? "matching opportunity" : "matching opportunities"}
            </h2>
            <div className="flex items-center gap-3">
              <label htmlFor="company-job-sort" className="text-sm text-muted-foreground">
                Sort by
              </label>
              <select
                id="company-job-sort"
                value={search.sort}
                onChange={(event) => update({ sort: event.target.value as JobSort })}
                className="h-11 rounded-md border border-input bg-background px-3 text-sm"
              >
                {JOB_SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {(search.q ||
            search.category ||
            search.location ||
            search.experience ||
            search.sort !== "newest" ||
            search.page > 1) && (
            <div className="mb-5 rounded-lg border border-border bg-muted/40 p-3 text-sm">
              <p className="break-words text-muted-foreground">
                {[
                  search.q && "Keyword: " + search.q,
                  search.category &&
                    "Category: " +
                      (data.categories.find((category) => category.slug === search.category)
                        ?.name ?? search.category),
                  search.location && "Location: " + search.location,
                  search.experience && "Experience text: " + search.experience,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Sorting or pagination applied"}
              </p>
              <Button variant="ghost" size="sm" className="mt-2" onClick={reset}>
                Clear search and filters
              </Button>
            </div>
          )}
          {data.items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-input bg-card px-6 py-12 text-center">
              <Briefcase className="mx-auto h-7 w-7 text-primary" aria-hidden="true" />
              <h3 className="mt-4 text-lg font-semibold">
                {data.invalidCategory
                  ? "This category could not be found"
                  : search.page > totalPages
                    ? "This page has no results"
                    : "No company jobs match these filters"}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                Try a different keyword or clear the filters to explore this company’s published
                listings.
              </p>
              <Button variant="outline" className="mt-5" onClick={reset}>
                Reset company search
              </Button>
            </div>
          ) : (
            <AdvertisingJobGrid jobs={data.items} placement="company-content" />
          )}
          {totalPages > 1 && data.items.length > 0 && (
            <nav
              aria-label="Company job pages"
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

      {data.related.length > 0 && (
        <section className="border-t border-border bg-muted/40">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <h2 className="text-2xl font-semibold tracking-tight">Related companies</h2>
            <p className="mb-6 mt-2 text-sm text-muted-foreground">
              Explore other companies with published jobs on Career Alerts.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.related.map((company) => (
                <Link
                  key={company.slug}
                  to="/company/$slug"
                  params={{ slug: company.slug }}
                  className="group flex items-center gap-3 rounded-xl border border-border bg-card p-4 hover:border-primary/40"
                >
                  <CompanyLogo name={company.name} logo={company.logo} size="sm" />
                  <div className="min-w-0">
                    <h3 className="break-words text-sm font-semibold group-hover:text-primary">
                      {company.name}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {company.count} published {company.count === 1 ? "listing" : "listings"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
