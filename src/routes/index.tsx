import { AdSlot } from "@/components/advertising/AdSlot";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  GraduationCap,
  Home,
  Building2,
  Cpu,
  Code2,
  LineChart,
  Landmark,
  Sparkles,
  Search,
  Mail,
  CheckCircle2,
  ShieldCheck,
  MessageCircle,
  FileText,
  Calculator,
  PenLine,
  BookOpen,
  Compass,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { JobCard, type JobCardData } from "@/components/JobCard";
import { CompanyLogo } from "@/components/CompanyLogo";
import { toast } from "sonner";
import { ProfessionalServicesSection } from "@/components/services/ProfessionalServicesSection";
import { localServiceNavigationAllowed } from "@/lib/services/release";
import { HomepageBlogSection } from "@/components/blog/HomepageBlogSection";
import { blogNavigationPreviewAllowed } from "@/lib/blog/release";
import { developmentDashboardNavigationAllowed } from "@/lib/dashboard/model";
import { websiteSchema, safeJsonLd } from "@/lib/seo-schema";
import {
  categoryCountsQuery,
  featuredCompaniesQuery,
  latestJobsQuery,
  trendingJobsQuery,
} from "@/lib/job-queries";

export const Route = createFileRoute("/")({
  loader: async ({ context }) => {
    const [, , , , blogArticles] = await Promise.all([
      context.queryClient.ensureQueryData(latestJobsQuery),
      context.queryClient.ensureQueryData(trendingJobsQuery),
      context.queryClient.ensureQueryData(categoryCountsQuery),
      context.queryClient.ensureQueryData(featuredCompaniesQuery),
      blogNavigationPreviewAllowed(import.meta.env)
        ? import("@/lib/blog/queries")
            .then(({ getBlogHomepageFn }) => getBlogHomepageFn())
            .catch(() => [])
        : Promise.resolve([]),
    ]);
    return { blogArticles };
  },
  errorComponent: () => (
    <div className="container mx-auto px-4 py-20 text-center" role="alert">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Something went wrong on our end. You can try refreshing or head back home.
      </p>
    </div>
  ),
  head: () => ({
    meta: [
      { title: "Career Alerts – Freshers Jobs & Internships India" },
      {
        name: "description",
        content:
          "Find verified freshers jobs, internships, off-campus drives and hiring opportunities from top companies across India.",
      },
      { property: "og:title", content: "Career Alerts – Freshers Jobs & Internships India" },
      {
        property: "og:description",
        content:
          "Verified freshers jobs, internships and off-campus drives from top Indian companies, updated daily.",
      },
      { property: "og:url", content: "https://careeralerts.co.in/" },
      { property: "og:image", content: "https://careeralerts.co.in/og-image.jpg" },
      { name: "twitter:title", content: "Career Alerts – Freshers Jobs & Internships India" },
      {
        name: "twitter:description",
        content:
          "Verified freshers jobs, internships and off-campus drives from top Indian companies, updated daily.",
      },
      { name: "twitter:image", content: "https://careeralerts.co.in/og-image.jpg" },
    ],
    links: [{ rel: "canonical", href: "https://careeralerts.co.in/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: safeJsonLd(websiteSchema()),
      },
    ],
  }),
  component: Index,
});

const CATEGORY_ICONS: Record<string, typeof Briefcase> = {
  freshers: GraduationCap,
  internship: Sparkles,
  "off-campus": Briefcase,
  "work-from-home": Home,
  it: Cpu,
  "software-development": Code2,
  "data-science": LineChart,
  product: Building2,
  service: Building2,
  government: Landmark,
};

function Index() {
  const { blogArticles } = Route.useLoaderData();
  const latestJobs = useSuspenseQuery(latestJobsQuery);
  const trendingJobs = useSuspenseQuery(trendingJobsQuery);
  const categories = useSuspenseQuery(categoryCountsQuery);
  const companies = useSuspenseQuery(featuredCompaniesQuery);
  const advertisingContent = {
    status: "ready" as const,
    substantive: true,
    // Existing career tools and guides remain substantive even when the job feed is small.
    previewPlacementCount: 2 + ((companies.data?.length ?? 0) > 0 ? 1 : 0),
    itemCount: new Set(
      [...(latestJobs.data ?? []), ...(trendingJobs.data ?? [])].map((job) => job.slug),
    ).size,
  };

  return (
    <div>
      <HeroSection />
      <CategoriesSection categories={categories.data ?? []} />
      <CareerToolsSection />
      <LatestJobsSection jobs={latestJobs.data ?? []} />
      <TrendingJobsSection jobs={trendingJobs.data ?? []} />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <AdSlot placement="home-content" position={1} content={advertisingContent} />
      </div>
      <FeaturedCompaniesSection companies={companies.data ?? []} />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {(companies.data?.length ?? 0) > 0 && (
          <AdSlot placement="home-content" position={2} content={advertisingContent} />
        )}
      </div>
      <CareerResourcesSection />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <AdSlot
          placement="home-content"
          position={(companies.data?.length ?? 0) > 0 ? 3 : 2}
          content={advertisingContent}
        />
      </div>
      <HomepageBlogSection articles={blogArticles} />
      <ProfessionalServicesSection />
      <NewsletterSection />
      <WhatsAppChannelSection />
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          {eyebrow}
        </p>
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

function HeroSection() {
  const dashboardPreview = developmentDashboardNavigationAllowed(import.meta.env);
  const [q, setQ] = useState("");
  return (
    <section className="border-b border-border">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.5fr_1fr] lg:gap-16 lg:px-8 lg:py-20">
        <div>
          <p className="mb-4 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
            Opportunity meets preparation
          </p>
          <h1 className="max-w-3xl text-4xl font-semibold leading-[1.12] tracking-tight sm:text-5xl lg:text-[3.5rem]">
            Your next opportunity.
            <br />
            <span className="text-primary">A stronger career.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground">
            Discover jobs, internships and off-campus drives across India. Find your next role
            today, with career tools and guidance on the way.
          </p>
          <form
            action="/jobs"
            method="get"
            role="search"
            aria-label="Search job opportunities"
            className="mt-7 flex flex-col gap-2 rounded-xl border border-input bg-card p-2 shadow-[var(--shadow-soft)] sm:flex-row"
          >
            <div className="relative min-w-0 flex-1">
              <label htmlFor="home-job-search" className="sr-only">
                Role, company or location
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="home-job-search"
                name="q"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Role, company or location"
                className="h-12 border-0 bg-transparent pl-10 shadow-none"
              />
            </div>
            <Button type="submit" size="lg" className="h-12 rounded-lg px-5">
              Find jobs <ArrowRight aria-hidden="true" />
            </Button>
          </form>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
            <span>Freshers &amp; experienced professionals</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Direct company application links
            </span>
          </div>
        </div>
        <aside
          className="rounded-2xl border border-primary/15 bg-secondary p-6 sm:p-8"
          aria-label="Career platform overview"
        >
          <div className="mb-6 flex items-center gap-3 border-b border-primary/15 pb-5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-background text-primary">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-medium text-secondary-foreground">
                More than a job search
              </p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight">A clearer path forward.</h2>
            </div>
          </div>
          <ol className="space-y-5">
            {[
              {
                number: "01",
                title: "Find your opportunity",
                text: "Explore current openings in your field.",
                soon: false,
              },
              {
                number: "02",
                title: "Prepare with purpose",
                text: "Resume tools and interview resources.",
                soon: true,
              },
              {
                number: "03",
                title: "Keep moving forward",
                text: "A personal workspace for your career.",
                soon: !dashboardPreview,
                dashboard: dashboardPreview,
              },
            ].map((step) => (
              <li key={step.number} className="flex gap-4">
                <span className="pt-0.5 text-xs font-semibold text-primary" aria-hidden="true">
                  {step.number}
                </span>
                <div>
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    {step.title}
                    {step.soon && (
                      <span className="rounded border border-primary/20 px-1.5 py-0.5 text-[10px] font-medium text-secondary-foreground">
                        Coming soon
                      </span>
                    )}
                    {step.dashboard && (
                      <span className="rounded border border-primary/20 bg-background px-1.5 py-0.5 text-[10px] font-medium text-primary">
                        Available Now
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">{step.text}</p>
                  {step.dashboard && (
                    <div className="mt-3">
                      <Button asChild size="sm">
                        <a href="/dashboard">
                          My Dashboard <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </a>
                      </Button>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Development preview · Sign-in required
                      </p>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </section>
  );
}

function CategoriesSection({
  categories,
}: {
  categories: Array<{ slug: string; name: string; description: string | null; jobCount: number }>;
}) {
  return (
    <section id="categories" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="Find your field"
        title="Explore popular job categories"
        description="From your first internship to your next career move, start with the work that interests you."
      />
      {categories.length === 0 ? (
        <EmptyState
          title="Categories are being prepared"
          subtitle="Browse all jobs while new career categories are added."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {categories.map((c) => {
            const Icon = CATEGORY_ICONS[c.slug] ?? Briefcase;
            return (
              <Link
                key={c.slug}
                to="/categories/$slug"
                params={{ slug: c.slug }}
                className="group rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-secondary/40"
              >
                <Icon className="mb-4 h-5 w-5 text-primary" aria-hidden="true" />
                <h3 className="text-sm font-semibold leading-5 group-hover:text-primary">
                  {c.name}
                </h3>
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                  {c.jobCount === 0
                    ? "No openings right now"
                    : c.jobCount + " open " + (c.jobCount === 1 ? "job" : "jobs")}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

function CareerToolsSection() {
  return (
    <section id="career-tools" className="border-y border-border bg-muted/50">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Built for your next step"
          title="Career tools for your next step"
          description="Check your resume, create a cover letter and prepare for interviews with free career tools."
        />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              Icon: FileText,
              title: "ATS resume checker",
              text: "Compare your resume with a job description for free. PDF and DOCX processing stays in your browser, with no account required.",
              available: true,
            },
            {
              Icon: Calculator,
              title: "In-hand salary calculator",
              text: "Understand your estimated take-home pay with an India-focused salary breakdown.",
              available:
                import.meta.env?.DEV === true &&
                import.meta.env?.PROD === false &&
                import.meta.env?.MODE === "development",
            },
            {
              Icon: PenLine,
              title: "Free Cover Letter Builder",
              text: "Create a personalized professional cover letter for your next job application. Edit, copy, print or download your letter for free.",
              available: true,
            },
            {
              Icon: BookOpen,
              title: "Interview Preparation",
              text: "Prepare for free with HR and technical interview questions, aptitude practice and self-guided mock interviews. No account required.",
              available: true,
            },
          ].map(({ Icon, title, text, available }) => (
            <article
              key={title}
              id={title === "Interview Preparation" ? "interview-preparation" : undefined}
              className={`flex h-full flex-col rounded-xl border p-5 sm:p-6 ${title === "Interview Preparation" ? "border-primary/25 bg-secondary/40" : "border-border bg-card"}`}
            >
              <div className="mb-5 flex items-center justify-between gap-2">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-secondary text-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                {!available && (
                  <Badge variant="outline" className="font-normal text-muted-foreground">
                    Coming soon
                  </Badge>
                )}
              </div>
              <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
              {available && title === "In-hand salary calculator" && (
                <p className="mt-3 text-xs leading-5 text-muted-foreground">
                  Development preview · Verification pending before public release.
                </p>
              )}
              {available && (
                <div className="mt-auto">
                  <Button asChild className="mt-5">
                    {title === "Interview Preparation" ? (
                      <Link to="/interview-preparation">
                        Start Preparing <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    ) : title === "Free Cover Letter Builder" ? (
                      <a href="/tools/cover-letter-generator">
                        Create Cover Letter <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </a>
                    ) : title === "In-hand salary calculator" ? (
                      <a href="/tools/in-hand-salary-calculator">
                        Calculate Your Salary <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </a>
                    ) : (
                      <a href="/tools/ats-resume-checker">
                        Check Your Resume <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </a>
                    )}
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function LatestJobsSection({ jobs }: { jobs: JobCardData[] }) {
  return (
    <section id="latest-jobs" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="Find your next role"
        title="Latest job opportunities"
        description="The most recently published openings on Career Alerts."
      >
        <Button asChild variant="outline">
          <Link to="/jobs">
            View all jobs <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </SectionHeading>
      {jobs.length === 0 ? (
        <EmptyState
          title="Your next opportunity is on its way"
          subtitle="There are no published jobs right now. New openings will appear here as they are added."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {jobs.map((j) => (
            <JobCard key={j.slug} job={j} />
          ))}
        </div>
      )}
    </section>
  );
}

function TrendingJobsSection({
  jobs,
}: {
  jobs: Array<{ slug: string; company_name: string; job_title: string }>;
}) {
  if (jobs.length === 0) return null;
  return (
    <section id="trending-jobs" className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="In the spotlight"
        title="Trending jobs"
        description="Openings marked as trending by the Career Alerts editorial team."
      />
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {jobs.map((job) => (
          <Link
            key={job.slug}
            to="/jobs/$slug"
            params={{ slug: job.slug }}
            className="group flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-5 hover:border-primary/40"
          >
            <div className="min-w-0">
              <p className="truncate text-xs text-muted-foreground">{job.company_name}</p>
              <h3 className="mt-1 text-sm font-semibold group-hover:text-primary">
                {job.job_title}
              </h3>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}

function FeaturedCompaniesSection({
  companies,
}: {
  companies: Array<{ slug: string; name: string; logo: string | null; count: number }>;
}) {
  return (
    <section id="companies" className="border-y border-border bg-muted/50">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Explore employers"
          title="Discover hiring companies"
          description="Companies with published openings on Career Alerts. Counts reflect listings here, not each employer’s total vacancies."
        />
        {companies.length === 0 ? (
          <EmptyState
            title="Company openings will appear here"
            subtitle="When jobs are published, explore the companies behind them. No company hiring activity is currently listed."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {companies.map((c) => (
              <Link
                key={c.slug}
                to="/company/$slug"
                params={{ slug: c.slug }}
                className="group flex items-center gap-3 rounded-xl border border-border bg-card p-5 hover:border-primary/40"
              >
                <CompanyLogo name={c.name} logo={c.logo} size="md" />
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold group-hover:text-primary">
                    {c.name}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {c.count} published {c.count === 1 ? "opening" : "openings"}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function CareerResourcesSection() {
  return (
    <section id="career-resources" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="Beyond the application"
        title="Build your career with confidence"
        description="Explore practical interview guides and learn how we curate useful career information."
      />
      <div className="grid gap-4 md:grid-cols-2">
        <article className="rounded-xl border border-border p-6">
          <BookOpen className="mb-5 h-6 w-6 text-primary" aria-hidden="true" />
          <Badge
            variant="outline"
            className="mb-3 border-primary/30 bg-secondary text-secondary-foreground"
          >
            Free guides
          </Badge>
          <h3 className="text-lg font-semibold tracking-tight">Interview preparation guides</h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Build a focused preparation plan, structure genuine examples and explain your reasoning
            clearly.
          </p>
          <Link
            to="/interview-preparation"
            hash="guides"
            className="mt-4 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            Explore the guides <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </article>
        {localServiceNavigationAllowed(import.meta.env) && (
          <article id="resume-services" className="rounded-xl border border-border p-6">
            <FileText className="mb-5 h-6 w-6 text-primary" aria-hidden="true" />
            <Badge variant="outline" className="mb-3 font-normal text-muted-foreground">
              {localServiceNavigationAllowed(import.meta.env)
                ? "Development preview"
                : "Coming soon"}
            </Badge>
            <h3 className="text-lg font-semibold tracking-tight">Professional Career Services</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Optional human-delivered resume, profile, portfolio and career support. Commercial
              services and orders are not activated.
            </p>
            {localServiceNavigationAllowed(import.meta.env) && (
              <Link
                to="/career-services"
                className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
              >
                Explore Services <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </article>
        )}
        <article className="rounded-xl border border-primary/15 bg-secondary p-6">
          <ShieldCheck className="mb-5 h-6 w-6 text-primary" aria-hidden="true" />
          <p className="mb-3 text-xs font-medium text-secondary-foreground">Our commitment</p>
          <h3 className="text-lg font-semibold tracking-tight">Clarity you can trust</h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Learn how we curate listings and distinguish Career Alerts from recruiters and
            employers.
          </p>
          <Link
            to="/editorial-policy"
            className="mt-4 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            Read our editorial policy <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </article>
      </div>
    </section>
  );
}

function NewsletterSection() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase
      .from("subscribers")
      .insert({ email: email.trim().toLowerCase() });
    setBusy(false);
    if (error) {
      if (error.code === "23505") {
        toast.success("Your email is already saved.");
        setDone(true);
      } else {
        toast.error("Your email could not be saved. Please try again later.");
      }
      return;
    }
    setDone(true);
    toast.success("Your email has been saved. Automated email delivery is not enabled yet.");
  };

  return (
    <section id="newsletter" className="mx-auto max-w-7xl px-4 pb-6 sm:px-6 lg:px-8">
      <div className="grid items-center gap-6 rounded-2xl border border-primary/15 bg-secondary p-6 sm:p-8 lg:grid-cols-2 lg:gap-12">
        <div>
          <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-primary">
            <Mail className="h-4 w-4" aria-hidden="true" /> Stay in the loop
          </p>
          <h2 className="text-2xl font-semibold tracking-tight">
            Make room for your next opportunity.
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Register your interest in future job and career email updates. Automated email delivery
            is not enabled yet.
          </p>
        </div>
        {done ? (
          <div
            role="status"
            className="flex items-center gap-3 rounded-xl border border-primary/20 bg-background p-5"
          >
            <CheckCircle2 className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
            <p className="text-sm font-medium">
              Your email is saved. Automated email delivery is not enabled yet.
            </p>
          </div>
        ) : (
          <div>
            <form
              onSubmit={submit}
              className="flex flex-col gap-2 sm:flex-row"
              aria-label="Subscribe to Career Alerts"
            >
              <label htmlFor="newsletter-email" className="sr-only">
                Email address
              </label>
              <Input
                id="newsletter-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Your email address"
                className="h-12 min-w-0 bg-background"
              />
              <Button type="submit" size="lg" className="h-12 shrink-0" disabled={busy}>
                {busy ? "Subscribing…" : "Subscribe"}
              </Button>
            </form>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              Read how we handle your information in our{" "}
              <Link to="/privacy" className="underline underline-offset-2 hover:text-primary">
                privacy policy
              </Link>
              .
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function WhatsAppChannelSection() {
  return (
    <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
      <div className="flex flex-col items-start justify-between gap-5 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:p-8">
        <div className="flex items-start gap-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Prefer updates on WhatsApp?</h2>
            <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
              Follow our channel for job opportunities, internships and off-campus hiring updates.
            </p>
          </div>
        </div>
        <Button asChild variant="outline" size="lg" className="h-11 shrink-0">
          <a
            href="https://whatsapp.com/channel/0029VbCFVJ7BA1euBgf2UV34"
            target="_blank"
            rel="noopener noreferrer"
          >
            Join WhatsApp Channel <ArrowUpRight aria-hidden="true" />
          </a>
        </Button>
      </div>
    </section>
  );
}

function EmptyState({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-input bg-card px-6 py-10 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-xl bg-secondary text-primary">
        <Briefcase className="h-5 w-5" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-base font-semibold">{title}</h3>
      <p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">{subtitle}</p>
    </div>
  );
}
