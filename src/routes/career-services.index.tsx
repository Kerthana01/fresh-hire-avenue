import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, FileText, MessageSquare, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ServiceCard,
  ServiceFAQs,
  ServicesBreadcrumbs,
  ServiceTrustNote,
} from "@/components/services/ServiceCard";
import { proposedProcess, services } from "@/lib/services/catalogue";
import { servicePreviewHead } from "@/lib/services/seo";

export const Route = createFileRoute("/career-services/")({
  head: () =>
    servicePreviewHead(
      "Professional Career Services — Local Preview",
      "Explore the approved career service catalogue and business policies in a development preview. Commercial activation and production prices remain disabled.",
      "/career-services",
    ),
  component: CareerServicesPage,
});

const faqs = [
  {
    question: "Do I have to buy a service to apply for a job?",
    answer:
      "No. Job applications, job alerts and existing free career tools remain free. Optional professional services are separate from recruitment fees. This preview accepts no orders or payments.",
  },
  {
    question: "Are prices and deliverables approved?",
    answer:
      "The owner has approved six offerings across five service categories. Prices are visible only in development previews. Commercial activation remains disabled. Written scope and quotation must be accepted before payment.",
  },
  {
    question: "Does an enquiry confirm a booking?",
    answer:
      "No. Enquiries are free. The development preview opens your email application with only the selected offering name. It does not send a message, take payment or reserve a session.",
  },
  {
    question: "Can I upload documents or provide account access?",
    answer:
      "No. Website uploads remain disabled. Never share passwords, OTPs, banking or LinkedIn credentials. Information needed later must be limited to the agreed service and handled through an approved secure process.",
  },
  {
    question: "What if I cancel or need a correction?",
    answer:
      "Cancellation before work begins qualifies for a full refund. After work begins, a fair assessment of completed work and applicable refund rights applies. Deficient or incomplete services qualify for correction or an appropriate refund. Read the service policies.",
  },
  {
    question: "Is employment guaranteed?",
    answer:
      "No employment, interview, referral or ATS score is guaranteed. Professional support is optional, and employers make their own hiring decisions.",
  },
] as const;

function CareerServicesPage() {
  return (
    <div className="space-y-12 sm:space-y-16">
      <ServicesBreadcrumbs />
      <section className="grid items-center gap-8 rounded-2xl border border-primary/15 bg-secondary/35 p-6 sm:p-10 lg:grid-cols-[1.45fr_1fr] lg:p-12">
        <div>
          <Badge
            variant="outline"
            className="mb-5 border-primary/25 bg-background/70 px-3 py-1 font-medium"
          >
            Optional professional support · Local preview
          </Badge>
          <h1 className="max-w-3xl text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
            Your experience.
            <br />A clearer next chapter.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 text-muted-foreground">
            Explore owner-approved human-delivered support for your resume, professional profile,
            portfolio and job-search direction. Choose what is relevant to you, without pressure to
            purchase.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild size="lg" className="min-h-12">
              <a href="#services">
                Explore Services <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
            <Button asChild variant="outline" size="lg" className="min-h-12">
              <Link to="/career-services/enquire">Enquiry preview</Link>
            </Button>
          </div>
          <p className="mt-5 text-xs leading-6 text-muted-foreground">
            No account needed. Enquiries are free. Prices are development-only; no order or booking
            is confirmed here.
          </p>
        </div>
        <aside
          className="rounded-2xl border border-border bg-background p-6 sm:p-7"
          aria-labelledby="service-intent"
        >
          <span className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-primary">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 id="service-intent" className="text-xl font-semibold tracking-tight">
            Support with a clear purpose
          </h2>
          <ul className="mt-5 space-y-4">
            {[
              "Make genuine experience easier to understand",
              "Define the scope before making commitments",
              "Keep you in control of your information",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm leading-7">
                <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-6 border-t border-border pt-4 text-xs leading-6 text-muted-foreground">
            Human-delivered scope and business policies are owner-approved. Legal, tax, identity,
            operational and secure information-handling readiness remain pre-launch requirements.
          </p>
        </aside>
      </section>
      <section id="services" aria-labelledby="services-title" className="scroll-mt-32">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Five service categories · Six approved offerings
          </p>
          <h2
            id="services-title"
            className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl"
          >
            Find the support that fits your needs
          </h2>
          <p className="mt-4 text-sm leading-7 text-muted-foreground">
            Review the approved deliverables, delivery conditions, revision limits and policies.
            This is a development preview; commercial services are not activated.
          </p>
        </div>
        <div className="mt-7 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {services.map((service) => (
            <ServiceCard key={service.slug} service={service} />
          ))}
          <aside className="flex flex-col items-start justify-center rounded-2xl border border-primary/15 bg-secondary/30 p-6 sm:p-7">
            <MessageSquare className="h-7 w-7 text-primary" aria-hidden="true" />
            <h3 className="mt-5 text-xl font-semibold">Not sure where to begin?</h3>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              Compare the approved offerings first. The enquiry preview lets you choose one service
              without asking for a resume or personal details.
            </p>
            <Button asChild variant="outline" className="mt-6 min-h-11">
              <Link to="/career-services/enquire">
                Explore the enquiry preview{" "}
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </aside>
        </div>
      </section>
      <section aria-labelledby="process-title">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Clarity before commitments
          </p>
          <h2 id="process-title" className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
            How the agreed process works
          </h2>
          <p className="mt-4 text-sm leading-7 text-muted-foreground">
            Enquiries are free. Accepted scope and quotation, payment confirmation and necessary
            information precede work. This preview confirms no paid work.
          </p>
        </div>
        <ol className="mt-7 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {proposedProcess.map((step, index) => (
            <li key={step.title} className="rounded-xl border border-border p-5 sm:p-6">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-primary">
                {index + 1}
              </span>
              <h3 className="mt-5 text-base font-semibold">{step.title}</h3>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section
        aria-labelledby="free-and-professional"
        className="rounded-2xl border border-border p-5 sm:p-8"
      >
        <h2 id="free-and-professional" className="text-2xl font-semibold tracking-tight">
          Free access stays free. Professional support is optional.
        </h2>
        <div className="mt-7 grid gap-7 md:grid-cols-2">
          <div className="rounded-xl bg-secondary/40 p-5 sm:p-6">
            <h3 className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
              Use the existing free resources
            </h3>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              Job applications, alerts and existing career tools do not require a service purchase.
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              <li>
                <Link
                  to="/jobs"
                  className="inline-flex min-h-10 items-center text-primary underline underline-offset-4"
                >
                  Browse job opportunities
                </Link>
              </li>
              <li>
                <a
                  href="/tools/ats-resume-checker"
                  className="inline-flex min-h-10 items-center text-primary underline underline-offset-4"
                >
                  Free ATS Resume Checker
                </a>
              </li>
              <li>
                <a
                  href="/tools/cover-letter-generator"
                  className="inline-flex min-h-10 items-center text-primary underline underline-offset-4"
                >
                  Free Cover Letter Builder
                </a>
              </li>
              <li>
                <Link
                  to="/interview-preparation"
                  className="inline-flex min-h-10 items-center text-primary underline underline-offset-4"
                >
                  Free Interview Preparation
                </Link>
              </li>
            </ul>
          </div>
          <div className="p-1 sm:p-3">
            <h3 className="font-semibold">Separate, human-delivered support</h3>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              Professional services require an individually accepted written scope and quotation.
              They are not a route to paid job applications, preferential hiring or a guaranteed
              result.
            </p>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              The catalogue and business policies are owner-approved. Delivery timelines start after
              payment confirmation and receipt of necessary information. Commercial activation and
              legal, tax, identity, operational and secure document-handling readiness remain
              pending.
            </p>
            <Link
              to="/career-services/enquire"
              className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
            >
              See the enquiry preview <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
      <section aria-labelledby="services-faq-title" className="mx-auto max-w-4xl">
        <h2 id="services-faq-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">
          A few useful answers first
        </h2>
        <p className="mb-6 mt-3 text-sm leading-7 text-muted-foreground">
          Clear boundaries, without hidden commitments.
        </p>
        <ServiceFAQs items={faqs} />
      </section>
      <ServiceTrustNote />
    </div>
  );
}
