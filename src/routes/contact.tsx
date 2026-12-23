import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Instagram, Linkedin, MessageCircle, Twitter, Youtube } from "lucide-react";
import { ContactComposer } from "@/components/ContactComposer";
import { ScamWarning } from "@/components/ScamWarning";
import { CONTACT_INTRODUCTION } from "@/lib/contact";
import { SITE_URL } from "@/lib/seo-schema";

const CONTACT_LINKS = [
  {
    label: "LinkedIn",
    description: "Professional updates and connections.",
    href: "https://www.linkedin.com/in/kerthana-s/",
    Icon: Linkedin,
  },
  {
    label: "X (Twitter)",
    description: "Career Alerts announcements and updates.",
    href: "https://x.com/kerthanak528",
    Icon: Twitter,
  },
  {
    label: "Instagram",
    description: "Job updates and career highlights.",
    href: "https://www.instagram.com/career.alerts__/",
    Icon: Instagram,
  },
  {
    label: "YouTube",
    description: "Career guidance and job alert content.",
    href: "https://www.youtube.com/@CareerAlerts-v4l",
    Icon: Youtube,
  },
  {
    label: "WhatsApp Channel",
    description: "Broadcast updates, not a private enquiry inbox.",
    href: "https://whatsapp.com/channel/0029VbCFVJ7BA1euBgf2UV34",
    Icon: MessageCircle,
  },
] as const;

const description =
  "Contact Career Alerts for general enquiries, job listing requests, partnerships, collaborations and content corrections.";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact Us | Career Alerts" },
      { name: "description", content: description },
      { property: "og:title", content: "Contact Us | Career Alerts" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}/contact` },
      { property: "og:image", content: `${SITE_URL}/og-image.jpg` },
      { name: "twitter:title", content: "Contact Us | Career Alerts" },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: `${SITE_URL}/og-image.jpg` },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/contact` }],
  }),
  component: ContactPage,
});

function ContactPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex items-center gap-2 text-xs text-muted-foreground"
      >
        <Link
          to="/"
          className="rounded hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
        >
          Home
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Contact us</span>
      </nav>
      <header className="relative isolate overflow-hidden rounded-3xl border border-primary/15 bg-secondary/40 px-6 py-9 sm:px-10 sm:py-12 lg:px-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 -z-10 h-80 w-80 rounded-full bg-primary/5"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 right-16 -z-10 h-64 w-64 rounded-full border border-primary/10"
        />
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          A conversation with Career Alerts
        </p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Let’s connect.
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-8 text-muted-foreground">
          {CONTACT_INTRODUCTION}
        </p>
        <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-xs font-medium text-foreground">
          <span className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-primary" />
            Founded &amp; managed by Kerthana
          </span>
          <span className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-primary" />
            No account required
          </span>
        </div>
      </header>

      <div className="mt-10 sm:mt-12">
        <ContactComposer />
      </div>

      <section
        aria-labelledby="corrections-note-title"
        className="mt-10 rounded-2xl border border-border bg-card p-6 sm:mt-12 sm:p-8"
      >
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <h2 id="corrections-note-title" className="text-xl font-semibold tracking-tight">
              Help us keep career information useful.
            </h2>
            <p className="mt-2 text-sm leading-7 text-muted-foreground">
              For a correction, include the affected page, the detail that needs attention and an
              official supporting source. Our editorial policy explains how we review information.
            </p>
          </div>
          <Link
            to="/editorial-policy"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            Editorial &amp; corrections policy
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section aria-labelledby="official-channels-title" className="mt-10 sm:mt-12">
        <h2 id="official-channels-title" className="text-2xl font-semibold tracking-tight">
          Follow Career Alerts
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Explore our existing channels for updates. These links are separate from contact-form
          delivery.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CONTACT_LINKS.map(({ label, description: detail, href, Icon }) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open Career Alerts ${label} (opens in a new tab)`}
              className="group flex items-start gap-4 rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-muted text-primary">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground group-hover:text-primary">
                  {label}
                </span>
                <span className="mt-1 block text-xs leading-6 text-muted-foreground">{detail}</span>
              </span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>

      <div className="mt-10 sm:mt-12">
        <ScamWarning />
      </div>
      <p className="mt-6 text-center text-xs leading-6 text-muted-foreground">
        Please read our{" "}
        <Link to="/privacy" className="text-primary underline underline-offset-2">
          privacy policy
        </Link>{" "}
        before sharing information.
      </p>
    </div>
  );
}
