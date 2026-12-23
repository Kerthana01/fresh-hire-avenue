import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Compass,
  FileSearch,
  FileText,
  LayoutTemplate,
  Linkedin,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { checkoutHref } from "@/lib/services/checkout";
import { localCheckoutPreviewAllowed } from "@/lib/services/release";
import {
  deliveryLabel,
  revisionLabel,
  servicePriceLabel,
  type ServiceDefinition,
  type ServiceIconName,
  type ServiceVariant,
} from "@/lib/services/catalogue";
const icons = {
  resume: FileText,
  review: FileSearch,
  linkedin: Linkedin,
  portfolio: LayoutTemplate,
  guidance: Compass,
};
export function ServiceIcon({
  name,
  className = "h-6 w-6",
}: {
  name: ServiceIconName;
  className?: string;
}) {
  const Icon = icons[name];
  return <Icon className={className} aria-hidden="true" />;
}
export function ServiceCard({
  service,
  variant,
}: {
  service: ServiceDefinition;
  variant?: ServiceVariant;
}) {
  const options = variant ? [variant] : service.variants;
  return (
    <article className="flex h-full flex-col rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/35 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-primary">
          <ServiceIcon name={service.icon} />
        </span>
        <Badge variant="outline" className="border-primary/20 font-normal">
          Optional paid service · Local preview
        </Badge>
      </div>
      <h3 className="mt-6 text-xl font-semibold leading-7 tracking-tight">
        {variant?.title ?? service.shortTitle}
      </h3>
      <p className="mt-3 text-sm leading-7 text-muted-foreground">
        {variant?.description ?? service.summary}
      </p>
      <ul className="mt-5 space-y-2 border-t border-border pt-5">
        {service.benefits.map((benefit) => (
          <li
            key={benefit}
            className="flex items-start gap-2 text-sm leading-6 text-muted-foreground"
          >
            <span
              className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/60"
              aria-hidden="true"
            />
            {benefit}
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-6">
        <div className="space-y-4">
          {options.map((option) => (
            <div key={option.id}>
              {options.length > 1 && <p className="text-sm font-medium">{option.title}</p>}
              <p className="mt-1 text-xl font-semibold text-primary">
                {servicePriceLabel(service, option)}
              </p>
              <p className="mt-2 text-xs leading-6 text-muted-foreground">
                {deliveryLabel(option)} · {revisionLabel(option)}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs leading-6 text-muted-foreground">
          Owner-approved catalogue. Written scope and quotation must be accepted before payment. No
          orders are accepted here.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          {localCheckoutPreviewAllowed(import.meta.env) && (
            <Button asChild className="min-h-11">
              <a href={checkoutHref(service.slug + ":" + (variant ?? service.variants[0]).id)}>
                Book Now <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
          )}
          <Button asChild variant="outline" className="min-h-11">
            <Link
              to="/career-services/$service"
              params={{ service: service.slug }}
              search={variant ? { variant: variant.id } : {}}
            >
              View Details <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}
export function ServicesBreadcrumbs({ current }: { current?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-2">
        <li>
          <Link to="/" className="hover:text-primary">
            Home
          </Link>
        </li>
        <li aria-hidden="true">
          <ChevronRight className="h-3 w-3" />
        </li>
        <li>
          {current ? (
            <Link to="/career-services" className="hover:text-primary">
              Career services
            </Link>
          ) : (
            <span aria-current="page">Career services</span>
          )}
        </li>
        {current && (
          <>
            <li aria-hidden="true">
              <ChevronRight className="h-3 w-3" />
            </li>
            <li aria-current="page" className="text-foreground">
              {current}
            </li>
          </>
        )}
      </ol>
    </nav>
  );
}
export function ServiceFAQs({ items }: { items: readonly { question: string; answer: string }[] }) {
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <details key={item.question} className="group rounded-xl border border-border bg-card">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-xl p-5 text-sm font-semibold leading-6 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
            {item.question}
            <ChevronDown
              className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </summary>
          <p className="px-5 pb-5 text-sm leading-7 text-muted-foreground">{item.answer}</p>
        </details>
      ))}
    </div>
  );
}
export function ServiceTrustNote() {
  return (
    <aside
      className="rounded-xl border border-primary/15 bg-secondary/40 p-5 sm:p-6"
      aria-label="Free access and service safeguards"
    >
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <ShieldCheck className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        Your job search stays free
      </h2>
      <p className="mt-3 text-sm leading-7 text-muted-foreground">
        Job applications, job alerts and existing free career tools remain free. These are separate,
        optional professional services. This preview accepts no orders or payments, and buying a
        service is never a condition of applying for a job.
      </p>
      <p className="mt-3 text-sm leading-7 text-muted-foreground">
        Never pay for a job offer or share bank details, OTPs or account credentials with an
        unverified contact. No interview, ATS score or employment outcome is guaranteed.
      </p>
    </aside>
  );
}
