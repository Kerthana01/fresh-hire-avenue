import { AdSlot } from "@/components/advertising/AdSlot";
import { articleAdBreaks, previewArticleBreaks } from "@/lib/advertising/placements";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { activeVacancyFilter, vacancyDeadline, vacancyOpen } from "@/lib/vacancy";
import { format } from "date-fns";
import {
  ArrowLeft,
  Calendar,
  Briefcase,
  ShieldCheck,
  Copy,
  ExternalLink,
  IndianRupee,
  MapPin,
  MessageCircle,
  Share2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { JobCard, type JobCardData } from "@/components/JobCard";
import { CompanyLogo } from "@/components/CompanyLogo";
import { toast } from "sonner";
import {
  jobPostingSchema,
  breadcrumbSchema,
  faqPageSchema,
  SITE_URL,
  safeJsonLd,
  cleanTitle,
  jobHeadline,
  absoluteLogoUrl,
} from "@/lib/seo-schema";
import { JobArticleSections } from "@/components/JobArticleSections";
import { jobArticleSections, jobHeading } from "@/lib/job-article";
import { ScamWarning } from "@/components/ScamWarning";
import { slugify } from "@/lib/slug";

const vacancyDateLabel = (value: string) =>
  Number.isFinite(vacancyDeadline(value)) ? format(new Date(value), "PPP") : "Not verified";

const jobQuery = (slug: string) => ({
  queryKey: ["job", slug],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("jobs")
      .select("*")
      .eq("slug", slug)
      .eq("is_published", true)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw notFound();
    return data;
  },
});

export const Route = createFileRoute("/jobs/$slug")({
  loader: async ({ params, context }) => {
    return context.queryClient.ensureQueryData(jobQuery(params.slug));
  },
  head: ({ loaderData, params }) => {
    const job = loaderData;
    const open = job ? vacancyOpen(job.last_date) : false;
    const posting = job ? jobPostingSchema(job) : null;
    const headline = job ? jobHeadline(job) : "";
    const title = job ? `${headline} — Career Alerts` : "Job — Career Alerts";
    const desc = job
      ? (job.meta_description ?? job.job_description.replace(/\s+/g, " ").slice(0, 160))
      : "";
    const location = cleanTitle(job?.location);
    const ogTitle = job
      ? `${headline}${location && !headline.includes(location) ? ` – ${location}` : ""} | Career Alerts`
      : title;
    const ogImage = absoluteLogoUrl(job?.company_logo);
    const faqItems = job
      ? [
          {
            q: `What is the role offered by ${job.company_name}?`,
            a: `${job.company_name} is hiring for the role of ${job.job_title}${job.location ? ` in ${job.location}` : ""}.`,
          },
          {
            q: "Who can apply for this job?",
            a:
              job.eligibility ||
              `Candidates meeting the qualification${job.qualification ? ` (${job.qualification})` : ""}${job.experience ? ` and experience requirement (${job.experience})` : ""} are eligible to apply.`,
          },
          {
            q: "What is the last date to apply?",
            a: job.last_date
              ? `The last date to apply is ${vacancyDateLabel(job.last_date)}.`
              : "Apply as soon as possible — the role may close once positions are filled.",
          },
          {
            q: "How do I apply for this job?",
            a: `Click the "Apply for this Job" button on this page to be redirected to the official application link of ${job.company_name}.`,
          },
        ]
      : [];
    return {
      meta: [
        { title: cleanTitle(job?.meta_title) || title },
        ...(!open ? [{ name: "robots", content: "noindex, follow" }] : []),
        { name: "description", content: desc },
        { property: "og:title", content: ogTitle },
        { property: "og:description", content: desc },
        { property: "og:type", content: "article" },
        { property: "og:url", content: `https://careeralerts.co.in/jobs/${params.slug}` },
        { property: "og:image", content: ogImage },
        { name: "twitter:title", content: ogTitle },
        { name: "twitter:description", content: desc },
        { name: "twitter:image", content: ogImage },
      ],
      links: [{ rel: "canonical", href: `https://careeralerts.co.in/jobs/${params.slug}` }],
      scripts: job
        ? [
            ...(posting
              ? [
                  {
                    type: "application/ld+json",
                    children: safeJsonLd(posting),
                  },
                ]
              : []),
            {
              type: "application/ld+json",
              children: safeJsonLd(
                breadcrumbSchema([
                  { name: "Home", url: `${SITE_URL}/` },
                  { name: "Jobs", url: `${SITE_URL}/jobs` },
                  {
                    name: cleanTitle(job.job_title) || headline,
                    url: `${SITE_URL}/jobs/${params.slug}`,
                  },
                ]),
              ),
            },
            ...(open
              ? [
                  {
                    type: "application/ld+json",
                    children: safeJsonLd(faqPageSchema(faqItems)),
                  },
                ]
              : []),
          ]
        : [],
    };
  },
  notFoundComponent: () => (
    <div className="container mx-auto px-4 py-20 text-center">
      <h1 className="text-2xl font-bold">Job not found</h1>
      <p className="mt-2 text-muted-foreground">This listing may have been removed or expired.</p>
      <Button asChild className="mt-6">
        <Link to="/jobs">Browse all jobs</Link>
      </Button>
    </div>
  ),
  errorComponent: () => (
    <div className="container mx-auto px-4 py-20 text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <Button asChild className="mt-6">
        <Link to="/jobs">Back to jobs</Link>
      </Button>
    </div>
  ),
  component: JobDetailPage,
});

function JobDetailPage() {
  const { slug } = Route.useParams();
  const { data: job } = useSuspenseQuery(jobQuery(slug));
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const deadline = vacancyDeadline(job?.last_date);
    const delay =
      deadline !== null && Number.isFinite(deadline)
        ? Math.min(2_147_483_647, Math.max(1, deadline - Date.now() + 1))
        : 2_147_483_647;
    const timer =
      deadline !== null && deadline >= Date.now() ? setTimeout(refresh, delay) : undefined;
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [job?.last_date, now]);

  const related = useQuery({
    queryKey: ["related", job?.category_id, job?.id],
    enabled: !!job,
    queryFn: async () => {
      const base = () =>
        supabase
          .from("jobs")
          .select(
            "slug,company_name,company_logo,job_title,location,experience,qualification,salary,created_at,is_featured",
          )
          .eq("is_published", true)
          .or(activeVacancyFilter())
          .neq("id", job!.id);

      const results: JobCardData[] = [];
      const seen = new Set<string>();
      const push = (rows: JobCardData[] | null | undefined) => {
        for (const r of rows ?? []) {
          if (seen.has(r.slug)) continue;
          seen.add(r.slug);
          results.push(r);
          if (results.length >= 6) break;
        }
      };

      if (job?.category_id) {
        const { data } = await base().eq("category_id", job.category_id).limit(6);
        push(data as JobCardData[] | null);
      }
      if (results.length < 6) {
        const { data } = await base().eq("company_name", job!.company_name).limit(6);
        push(data as JobCardData[] | null);
      }
      if (results.length < 6) {
        const { data } = await base().order("created_at", { ascending: false }).limit(6);
        push(data as JobCardData[] | null);
      }
      return results.slice(0, 6);
    },
  });

  if (!job) return null;
  const open = vacancyOpen(job.last_date, now);

  const displayTitle = cleanTitle(job.job_title) || jobHeadline(job);

  const articleSections = jobArticleSections(job);
  const adBreaks = articleAdBreaks(articleSections.map((section) => section.body));
  const previewBreaks = previewArticleBreaks(articleSections.map((section) => section.body));
  const applicationHeading = jobHeading(job.custom_sections, "application_process");

  const shareUrl = typeof window !== "undefined" ? window.location.href : "";
  const share = (target: "whatsapp" | "linkedin" | "telegram") => {
    const text = encodeURIComponent(`${job.job_title} at ${job.company_name}`);
    const url = encodeURIComponent(shareUrl);
    const map = {
      whatsapp: `https://api.whatsapp.com/send?text=${text}%20${url}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
      telegram: `https://t.me/share/url?url=${url}&text=${text}`,
    };
    window.open(map[target], "_blank", "noopener,noreferrer");
  };

  const companySlug = slugify(job.company_name);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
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
        <span aria-current="page" className="min-w-0 break-words text-foreground">
          {displayTitle}
        </span>
      </nav>
      {!open && (
        <div
          role="status"
          className="mb-6 rounded-xl border border-border bg-muted p-5 text-sm leading-6"
        >
          <strong>Applications closed.</strong> This listing is retained for reference. Its deadline
          has passed or could not be verified. Please browse current opportunities instead.
        </div>
      )}

      <header
        id="job-header"
        className="scroll-mt-36 rounded-2xl border border-border bg-secondary/40 p-5 sm:p-8"
      >
        <div className="flex items-start gap-4 sm:gap-5">
          <CompanyLogo name={job.company_name} logo={job.company_logo} size="lg" priority />
          <div className="min-w-0 flex-1">
            <p className="mb-2 break-words text-sm font-medium text-primary">{job.company_name}</p>
            <h1 className="break-words text-2xl font-semibold leading-tight tracking-tight sm:text-4xl">
              {displayTitle}
            </h1>
            <div className="mt-4 flex flex-wrap gap-2">
              {job.location && (
                <Badge
                  variant="secondary"
                  className="max-w-full whitespace-normal break-words text-left"
                >
                  <MapPin className="mr-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {job.location}
                </Badge>
              )}
              {job.experience && (
                <Badge
                  variant="secondary"
                  className="max-w-full whitespace-normal break-words text-left"
                >
                  <Briefcase className="mr-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {job.experience}
                </Badge>
              )}
              {job.salary && (
                <Badge
                  variant="secondary"
                  className="max-w-full whitespace-normal break-words text-left"
                >
                  <IndianRupee className="mr-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {job.salary}
                </Badge>
              )}
            </div>
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Calendar className="h-4 w-4" aria-hidden="true" />
            Published {format(new Date(job.created_at), "PPP")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(shareUrl);
                  toast.success("Link copied");
                } catch {
                  toast.error("Could not copy the link. Please copy the page address instead.");
                }
              }}
            >
              <Copy aria-hidden="true" />
              Copy link
            </Button>
            <ApplyButton href={job.apply_link} lastDate={job.last_date} open={open} />
          </div>
        </div>
      </header>

      <div className="mt-7 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]">
        <article className="min-w-0 space-y-6">
          <TableOfContents
            items={[
              { id: "overview", label: "Job overview" },
              { id: "about-company", label: "About the company" },
              ...articleSections.map((section) => ({
                id: section.id,
                label: section.title,
              })),
              ...(open ? [{ id: "faq", label: "Questions & answers" }] : []),
              { id: "apply", label: applicationHeading },
            ]}
          />

          <Section id="overview" title="Job overview">
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <Row label="Company">{job.company_name}</Row>
              <Row label="Role">{job.job_title}</Row>
              <Row label="Qualification">{job.qualification || "Not specified"}</Row>
              <Row label="Experience">{job.experience || "Not specified"}</Row>
              <Row label="Salary">{job.salary || "Not disclosed"}</Row>
              <Row label="Location">{job.location || "Not specified"}</Row>
              <Row label="Last date">
                {job.last_date ? vacancyDateLabel(job.last_date) : "Not specified"}
              </Row>
              <Row label="Published">{format(new Date(job.created_at), "PPP")}</Row>
            </dl>
          </Section>

          <Section id="about-company" title={"About " + job.company_name}>
            <p>
              This listing is for the role of {job.job_title} at {job.company_name}. Review the job
              information and the employer’s application page before applying.
            </p>
            {companySlug && (
              <Link
                to="/company/$slug"
                params={{ slug: companySlug }}
                className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-primary hover:underline"
              >
                Explore this company’s published jobs{" "}
                <ArrowLeft className="h-4 w-4 rotate-180" aria-hidden="true" />
              </Link>
            )}
          </Section>

          <JobArticleSections
            sections={articleSections}
            afterSection={(_section, index) => {
              const planned = previewBreaks.find((entry) => entry.afterSection === index);
              return planned ? (
                <AdSlot
                  placement="job-description"
                  position={planned.position}
                  content={{
                    status: "ready",
                    published: job.is_published === true,
                    substantive: open && Boolean(job.job_description?.trim()),
                    articleBreakCount: adBreaks.length,
                    previewPlacementCount: previewBreaks.length,
                  }}
                />
              ) : null;
            }}
          />

          {open && (
            <Section id="faq" title="Frequently asked questions">
              <FAQ
                items={[
                  {
                    q: `What is the role offered by ${job.company_name}?`,
                    a: `${job.company_name} is hiring for the role of ${job.job_title}${job.location ? ` in ${job.location}` : ""}.`,
                  },
                  {
                    q: "Who can apply for this job?",
                    a:
                      job.eligibility ||
                      `Candidates meeting the qualification${job.qualification ? ` (${job.qualification})` : ""}${job.experience ? ` and experience requirement (${job.experience})` : ""} are eligible to apply.`,
                  },
                  {
                    q: "What is the last date to apply?",
                    a: job.last_date
                      ? `The last date to apply is ${vacancyDateLabel(job.last_date)}.`
                      : "Apply as soon as possible — the role may close once positions are filled.",
                  },
                  {
                    q: "How do I apply for this job?",
                    a: `Click the "Apply for this Job" button on this page to be redirected to the official application link of ${job.company_name}.`,
                  },
                ]}
              />
            </Section>
          )}
          <Section id="apply" title={applicationHeading}>
            {open ? (
              <p>
                Continue through the application link supplied with this listing. Check the
                employer’s requirements and any deadline on its application page.
              </p>
            ) : (
              <p>
                Applications are closed for this archived listing. No application link is available.
              </p>
            )}
            <p className="mt-2 text-sm text-muted-foreground">
              {job.last_date
                ? "Last date: " + vacancyDateLabel(job.last_date)
                : "No application deadline was provided in this listing."}
            </p>
            <div className="mt-4 lg:hidden">
              <ApplyButton
                href={job.apply_link}
                lastDate={job.last_date}
                open={open}
                label="Apply for this Job"
              />
            </div>
            {open && (
              <p className="mt-3 hidden text-sm text-muted-foreground lg:block">
                Use Apply Now in the application sidebar, or{" "}
                <a href="#job-header" className="text-primary underline underline-offset-2">
                  return to the job header
                </a>
                .
              </p>
            )}
          </Section>

          <ScamWarning />
          <section
            aria-labelledby="share-job-title"
            className="rounded-xl border border-border bg-card p-5 sm:p-6"
          >
            <h2 id="share-job-title" className="mb-4 flex items-center gap-2 text-lg font-semibold">
              <Share2 className="h-4 w-4 text-primary" aria-hidden="true" />
              Share this opportunity
            </h2>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                className="min-h-10"
                onClick={() => share("whatsapp")}
              >
                WhatsApp
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="min-h-10"
                onClick={() => share("linkedin")}
              >
                LinkedIn
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="min-h-10"
                onClick={() => share("telegram")}
              >
                Telegram
              </Button>
            </div>
          </section>

          <section className="rounded-xl border border-border bg-secondary/40 p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Stay connected on WhatsApp</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Follow Career Alerts for job updates, internships and off-campus opportunities.
            </p>
            <Button asChild variant="outline" className="mt-4 min-h-11">
              <a
                href="https://whatsapp.com/channel/0029VbCFVJ7BA1euBgf2UV34"
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle aria-hidden="true" />
                Join WhatsApp Channel<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </Button>
          </section>
        </article>

        <aside
          aria-label="Application details"
          className="hidden min-w-0 self-start lg:sticky lg:top-36 lg:block"
        >
          <div className="space-y-4 lg:max-h-[calc(100dvh-15rem)] lg:overflow-y-auto lg:pr-1 lg:pb-1">
            <section className="rounded-xl border border-primary/20 bg-secondary p-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                Your next step
              </p>
              <h2 className="text-xl font-semibold tracking-tight">
                {open ? "Apply at " : "Archived listing at "}
                {job.company_name}
              </h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {open
                  ? "The application opens in a new tab using the link provided for this role."
                  : "This vacancy no longer accepts applications through this listing."}
              </p>
              <div className="mt-5">
                <ApplyButton
                  href={job.apply_link}
                  lastDate={job.last_date}
                  open={open}
                  className="w-full"
                />
              </div>
              <p className="mt-3 break-words text-xs leading-5 text-muted-foreground">
                {job.last_date
                  ? "Last date: " + vacancyDateLabel(job.last_date)
                  : "Deadline not specified"}
              </p>
            </section>
            <section className="rounded-xl border border-border bg-card p-5">
              <ShieldCheck className="mb-3 h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Before you apply</h2>
              <p className="mt-2 text-xs leading-6 text-muted-foreground">
                Verify the employer and application details. Career Alerts is not the employer and
                does not guarantee an offer.
              </p>
              <Link
                to="/editorial-policy"
                className="mt-3 inline-block min-h-9 text-xs font-medium text-primary hover:underline"
              >
                Our editorial policy
              </Link>
            </section>
          </div>
        </aside>
      </div>
      {related.data && related.data.length > 0 && (
        <section aria-labelledby="related-jobs-title" className="mt-10 border-t border-border pt-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                Keep exploring
              </p>
              <h2 id="related-jobs-title" className="text-2xl font-semibold tracking-tight">
                Related opportunities
              </h2>
            </div>
            <Button asChild variant="outline">
              <Link to="/jobs">
                Browse all jobs <ArrowLeft className="h-4 w-4 rotate-180" aria-hidden="true" />
              </Link>
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {related.data.map((relatedJob) => (
              <JobCard key={relatedJob.slug} job={relatedJob} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ApplyButton({
  href,
  label = "Apply Now",
  className = "",
  lastDate,
  open = true,
}: {
  href: string;
  label?: string;
  className?: string;
  lastDate?: string | null;
  open?: boolean;
}) {
  if (!open || !vacancyOpen(lastDate))
    return (
      <Button size="lg" className={className} disabled>
        Applications closed
      </Button>
    );
  return (
    <Button asChild size="lg" className={"min-h-12 whitespace-normal text-center " + className}>
      <a
        href={href}
        data-google-vignette="false"
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => {
          if (!vacancyOpen(lastDate)) event.preventDefault();
        }}
      >
        {label}
        <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </Button>
  );
}

function Section({
  id,
  title,
  body,
  children,
}: {
  id?: string;
  title: string;
  body?: string;
  children?: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-36 rounded-xl border border-border bg-card p-5 sm:p-6">
      <h2 className="mb-4 text-xl font-semibold tracking-tight">{title}</h2>
      <div className="break-words text-sm leading-7 text-foreground">
        {body !== undefined ? <div className="whitespace-pre-wrap">{body}</div> : children}
      </div>
    </section>
  );
}

function TableOfContents({ items }: { items: { id: string; label: string }[] }) {
  return (
    <nav
      aria-labelledby="job-contents-title"
      className="rounded-xl border border-border bg-muted/40 p-5 sm:p-6"
    >
      <h2 id="job-contents-title" className="mb-4 text-sm font-semibold">
        On this page
      </h2>
      <ol className="grid gap-x-5 gap-y-1 text-sm sm:grid-cols-2">
        {items.map((item, index) => (
          <li key={item.id}>
            <a
              href={"#" + item.id}
              className="flex min-h-10 items-center gap-2 rounded px-1 py-1 text-muted-foreground hover:text-primary"
            >
              <span className="text-xs text-primary" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span>{item.label}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function FAQ({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="divide-y divide-border">
      {items.map((item) => (
        <details key={item.q} className="group py-3 first:pt-0 last:pb-0">
          <summary className="cursor-pointer rounded py-1 font-medium text-foreground">
            {item.q}
          </summary>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
            {item.a}
          </p>
        </details>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium leading-6">{children}</dd>
    </div>
  );
}
