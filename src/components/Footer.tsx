import { Link } from "@tanstack/react-router";
import { localServiceNavigationAllowed } from "@/lib/services/release";
import { useQuery } from "@tanstack/react-query";
import { categoryCountsQuery } from "@/lib/job-queries";
import { Briefcase, Instagram, Linkedin, MessageCircle, Twitter, Youtube } from "lucide-react";

const SOCIAL_LINKS = [
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/kerthana-s/",
    Icon: Linkedin,
  },
  {
    label: "X (Twitter)",
    href: "https://x.com/kerthanak528",
    Icon: Twitter,
  },
  {
    label: "Instagram",
    href: "https://www.instagram.com/career.alerts__/",
    Icon: Instagram,
  },
  {
    label: "YouTube",
    href: "http://www.youtube.com/@CareerAlerts-v4l",
    Icon: Youtube,
  },
  {
    label: "WhatsApp Channel",
    href: "https://whatsapp.com/channel/0029VbCFVJ7BA1euBgf2UV34",
    Icon: MessageCircle,
  },
] as const;

export function Footer() {
  // Only link categories that actually have open jobs; empty ones are
  // hidden from navigation until they get their first listing.
  const { data: categories } = useQuery(categoryCountsQuery);
  const activeCategories = (categories ?? []).filter((c) => c.jobCount > 0).slice(0, 5);

  return (
    <footer className="border-t border-border bg-muted/50">
      <div className="mx-auto grid max-w-7xl gap-9 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-8 lg:py-12">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight"
          >
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Briefcase className="h-5 w-5" aria-hidden="true" />
            </span>
            Career Alerts
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-6 text-muted-foreground">
            Opportunities for today. Direction for what comes next. Helping students, freshers and
            professionals take their next career step.
          </p>
          <nav aria-label="Social media" className="mt-5 flex flex-wrap gap-2">
            {SOCIAL_LINKS.map(({ label, href, Icon }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                className="grid h-10 w-10 place-items-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </a>
            ))}
          </nav>
        </div>

        <nav aria-label="Explore careers">
          <h2 className="mb-4 text-sm font-semibold">Find your opportunity</h2>
          <ul className="space-y-3 text-sm text-muted-foreground">
            <li>
              <Link to="/jobs" className="hover:text-primary">
                Find jobs
              </Link>
            </li>
            <li>
              <Link to="/" hash="companies" className="hover:text-primary">
                Hiring companies
              </Link>
            </li>
            {activeCategories.map((c) => (
              <li key={c.slug}>
                <Link
                  to="/categories/$slug"
                  params={{ slug: c.slug }}
                  className="hover:text-primary"
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Career resources">
          <h2 className="mb-4 text-sm font-semibold">Build your career</h2>
          <ul className="space-y-3 text-sm text-muted-foreground">
            <li>
              <a href="/tools/ats-resume-checker" className="hover:text-primary">
                ATS Resume Checker
              </a>
            </li>
            <li>
              <a href="/tools/cover-letter-generator" className="hover:text-primary">
                Free Cover Letter Builder
              </a>
            </li>
            {[
              { hash: "career-tools", label: "Career tools" },
              ...(!localServiceNavigationAllowed(import.meta.env)
                ? [{ hash: "resume-services", label: "Resume services" }]
                : []),
            ].map((item) => (
              <li key={item.hash}>
                <Link
                  to="/"
                  hash={item.hash}
                  className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 hover:text-primary"
                >
                  {item.label}
                  {item.hash !== "career-tools" && <span className="text-[10px]">Coming soon</span>}
                </Link>
              </li>
            ))}
            {localServiceNavigationAllowed(import.meta.env) && (
              <li>
                <Link to="/career-services" className="hover:text-primary">
                  Professional Career Services
                </Link>
              </li>
            )}
            <li>
              <Link to="/interview-preparation" className="hover:text-primary">
                Interview Preparation
              </Link>
            </li>
            <li>
              <Link to="/editorial-policy" className="hover:text-primary">
                Editorial policy
              </Link>
            </li>
          </ul>
        </nav>

        <div>
          <nav aria-label="About Career Alerts">
            <h2 className="mb-4 text-sm font-semibold">Connect with us</h2>
            <ul className="space-y-3 text-sm text-muted-foreground">
              <li>
                <Link to="/about" className="hover:text-primary">
                  About Career Alerts
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-primary">
                  Contact us
                </Link>
              </li>
            </ul>
          </nav>
          <div className="mt-6 border-t border-border pt-4">
            <h3 className="text-sm font-medium">For recruiters</h3>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Want to share a job opportunity?{" "}
              <Link to="/contact" className="font-medium text-primary underline underline-offset-2">
                Get in touch
              </Link>{" "}
              through our contact page.
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 text-xs text-muted-foreground sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div>
            <p>© {new Date().getFullYear()} Career Alerts. All rights reserved.</p>
            <p className="mt-1 leading-5">
              Created by Kerthana for students, freshers, interns and professionals.
            </p>
          </div>
          <nav aria-label="Legal policies" className="flex flex-wrap gap-x-5 gap-y-3">
            <Link to="/privacy" className="hover:text-primary">
              Privacy policy
            </Link>
            <Link to="/terms" className="hover:text-primary">
              Terms &amp; conditions
            </Link>
            <Link to="/disclaimer" className="hover:text-primary">
              Disclaimer
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
