import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { checkoutHref } from "@/lib/services/checkout";
import { localCheckoutPreviewAllowed } from "@/lib/services/release";
import {
  deliveryLabel,
  getVariant,
  launchReadiness,
  proposedProcess,
  revisionLabel,
  servicePriceLabel,
  type ServiceDefinition,
  type VariantId,
} from "@/lib/services/catalogue";
import { ServiceFAQs, ServiceIcon, ServicesBreadcrumbs, ServiceTrustNote } from "./ServiceCard";
export function ServiceDetail({
  service,
  initialVariant,
}: {
  service: ServiceDefinition;
  initialVariant?: VariantId;
}) {
  const [variantId, setVariantId] = useState(
    getVariant(service, initialVariant)?.id ?? service.variants[0].id,
  );
  const variant = getVariant(service, variantId) ?? service.variants[0];
  return (
    <div className="space-y-8 sm:space-y-10">
      <ServicesBreadcrumbs current={service.shortTitle} />
      <header className="max-w-4xl">
        <span className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-primary">
          <ServiceIcon name={service.icon} className="h-7 w-7" />
        </span>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          Human-delivered support · Owner-approved catalogue
        </p>
        <h1 className="mt-3 text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
          {service.title}
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-8 text-muted-foreground">
          {service.introduction}
        </p>
      </header>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-9">
          {service.variants.length > 1 && (
            <fieldset className="rounded-xl border border-border p-5">
              <legend className="px-2 text-sm font-semibold">Choose your resume option</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {service.variants.map((option) => (
                  <label
                    key={option.id}
                    className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-border p-4 text-sm"
                  >
                    <input
                      type="radio"
                      name="resume-variant"
                      checked={variant.id === option.id}
                      onChange={() => setVariantId(option.id)}
                      className="h-4 w-4 accent-primary"
                    />
                    {option.title}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <section
            aria-labelledby="service-deliverables"
            className="rounded-2xl border border-primary/15 bg-secondary/30 p-5 sm:p-7"
          >
            <Badge variant="outline" className="mb-4 border-primary/25">
              Approved scope · Development preview
            </Badge>
            <h2 id="service-deliverables" className="text-2xl font-semibold tracking-tight">
              {variant.title}
            </h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              Your written service scope and quotation must be accepted before payment. Commercial
              activation remains disabled.
            </p>
            <ul className="mt-5 list-disc space-y-3 pl-5 text-sm leading-7">
              {variant.deliverables.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <div className="mt-5 grid gap-3 border-t border-primary/15 pt-5 sm:grid-cols-2">
              <p className="text-sm font-medium">{deliveryLabel(variant)}</p>
              <p className="text-sm font-medium">{revisionLabel(variant)}</p>
            </div>
            <p className="mt-3 text-xs leading-6 text-muted-foreground">
              Work and delivery timelines begin after payment confirmation and receipt of necessary
              information. Revision requests must be made within seven calendar days of initial
              delivery, within the included allowance. Re-delivery does not restart this window or
              prevent requests for remaining included revisions within the original window.
              Correction and applicable refund rights remain preserved.
            </p>
          </section>
          <section>
            <h2 className="text-2xl font-semibold tracking-tight">Who this can support</h2>
            <ul className="mt-5 space-y-3">
              {service.audience.map((item) => (
                <li
                  key={item}
                  className="flex gap-3 rounded-xl border border-border p-4 text-sm leading-7"
                >
                  <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="text-2xl font-semibold tracking-tight">What the service focuses on</h2>
            <ul className="mt-4 space-y-3">
              {service.benefits.map((item) => (
                <li key={item} className="flex gap-3 text-sm leading-7 text-muted-foreground">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="text-2xl font-semibold tracking-tight">Clarity before commitments</h2>
            <ol className="mt-5 space-y-5">
              {proposedProcess.map((step, index) => (
                <li key={step.title} className="flex gap-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold leading-7">{step.title}</h3>
                    <p className="mt-1 text-sm leading-7 text-muted-foreground">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section className="rounded-xl border border-border p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Important boundaries</h2>
            <ul className="mt-4 list-disc space-y-3 pl-5 text-sm leading-7 text-muted-foreground">
              {service.exclusions.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="mb-5 text-2xl font-semibold tracking-tight">
              Questions before you enquire
            </h2>
            <ServiceFAQs items={service.faqs} />
          </section>
        </div>
        <aside
          className="space-y-5 lg:sticky lg:top-32"
          aria-label="Service enquiry and launch status"
        >
          <div className="rounded-2xl border border-primary/25 bg-card p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              Local catalogue preview
            </p>
            <h2 className="mt-3 text-3xl font-semibold text-primary">
              {servicePriceLabel(service, variant)}
            </h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              Enquiries are free. Sending an enquiry does not confirm a booking, appointment or
              order.
            </p>
            {localCheckoutPreviewAllowed(import.meta.env) && (
              <Button asChild className="mt-5 h-auto min-h-12 w-full whitespace-normal py-3">
                <a href={checkoutHref(service.slug + ":" + variant.id)}>
                  Book Now <ArrowRight className="ml-2 h-4 w-4 shrink-0" aria-hidden="true" />
                </a>
              </Button>
            )}
            <Button
              asChild
              variant="outline"
              className="mt-3 h-auto min-h-12 w-full whitespace-normal py-3"
            >
              <Link
                to="/career-services/enquire"
                search={{ service: service.slug, variant: variant.id }}
              >
                Enquire about this service{" "}
                <ArrowRight className="ml-2 h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            </Button>
            <Link
              to="/career-services/policies"
              className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-primary underline"
            >
              Read service policies
            </Link>
            <p className="mt-3 text-xs leading-6 text-muted-foreground">
              Prices are visible only in development. No tax treatment is claimed; tax readiness
              remains a pre-launch requirement.
            </p>
          </div>
          <section className="rounded-xl border border-border p-5 sm:p-6">
            <h2 className="flex gap-2 text-sm font-semibold">
              <CircleHelp className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              Still required before commercial launch
            </h2>
            <ul className="mt-4 space-y-3 text-xs leading-6 text-muted-foreground">
              {launchReadiness.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="mt-4 text-xs leading-6 text-muted-foreground">
              Payments, bookings, uploads, combo packages, subscriptions and discounts remain
              disabled.
            </p>
          </section>
        </aside>
      </div>
      <ServiceTrustNote />
      <Link
        to="/career-services"
        className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4"
      >
        Explore all five service categories
      </Link>
    </div>
  );
}
