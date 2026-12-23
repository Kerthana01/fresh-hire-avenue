import { useId, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ENQUIRE_PRICE_LABEL,
  getOffering,
  getService,
  getVariant,
  localEnquiryPreviewAllowed,
  serviceEnquiryHref,
  serviceOfferings,
  servicePriceLabel,
  type ServiceSlug,
  type VariantId,
} from "@/lib/services/catalogue";
import { ServicesBreadcrumbs, ServiceTrustNote } from "./ServiceCard";
import { ServiceContact } from "@/components/services/ServiceContact";
export function ServiceEnquiry({
  initialService,
  initialVariant,
}: {
  initialService?: ServiceSlug;
  initialVariant?: VariantId;
}) {
  const initial = getService(initialService);
  const initialOption = initial && getVariant(initial, initialVariant);
  const [selection, setSelection] = useState(
    initial && initialOption ? initial.slug + ":" + initialOption.id : "",
  );
  const id = useId(),
    offering = getOffering(selection),
    service = offering?.service,
    variant = offering?.variant;
  const previewAllowed = localEnquiryPreviewAllowed(import.meta.env);
  const href =
    previewAllowed && service && variant ? serviceEnquiryHref(service.slug, variant.id) : undefined;
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <ServicesBreadcrumbs current="Enquiry preview" />
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          Free enquiries · No confirmed booking
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          {ENQUIRE_PRICE_LABEL}
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-8 text-muted-foreground">
          Choose the approved offering you want to discuss. This local preview opens your email app
          with only the service name prefilled. It does not send a message or confirm a booking.
        </p>
      </header>
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section
          className="rounded-2xl border border-primary/20 bg-card p-5 sm:p-7"
          aria-label="Choose an offering for an email enquiry"
        >
          <label htmlFor={id + "-service"} className="mb-3 block text-sm font-semibold">
            Which offering would you like to discuss?
          </label>
          <select
            id={id + "-service"}
            value={selection}
            onChange={(event) => setSelection(getOffering(event.target.value)?.key ?? "")}
            className="min-h-12 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <option value="">Select an offering</option>
            {serviceOfferings().map((item) => (
              <option key={item.key} value={item.key}>
                {item.variant.title}
              </option>
            ))}
          </select>
          {service && variant ? (
            <div className="mt-5 rounded-xl bg-secondary/40 p-4">
              <p className="text-sm font-semibold">{variant.title}</p>
              <p className="mt-2 text-xl font-semibold text-primary">
                {servicePriceLabel(service, variant)}
              </p>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">{variant.description}</p>
              <Link
                to="/career-services/$service"
                params={{ service: service.slug }}
                search={{ variant: variant.id }}
                className="mt-3 inline-flex min-h-10 items-center text-sm font-medium text-primary underline"
              >
                Review the approved scope
              </Link>
            </div>
          ) : (
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              Select one of the six offerings to prepare its email subject. No personal information
              is requested here.
            </p>
          )}
          {href ? (
            <Button
              asChild
              variant="outline"
              className="mt-6 h-auto min-h-12 w-full whitespace-normal py-3"
            >
              <a href={href}>
                <Mail className="mr-2 h-4 w-4 shrink-0" aria-hidden="true" />
                Open email app
              </a>
            </Button>
          ) : (
            <Button disabled className="mt-6 h-auto min-h-12 w-full whitespace-normal py-3">
              {previewAllowed
                ? "Select an offering to continue"
                : "Enquiries are not publicly activated"}
            </Button>
          )}
          <p className="mt-4 text-xs leading-6 text-muted-foreground" role="status">
            {previewAllowed
              ? "Email preview is available in local development. You decide whether to send the email from your email application."
              : "This is an unlisted service preview. Production prices, booking, payment and public enquiries remain disabled."}
          </p>
          {previewAllowed && (
            <div className="mt-4 border-t border-border pt-4">
              <ServiceContact />
              <p className="mt-3 text-xs leading-6 text-muted-foreground">
                If no email application opens, copy the address above into your email service
                {variant && (
                  <>
                    {" "}
                    with <span className="font-medium text-foreground">{variant.title}</span> as the
                    subject
                  </>
                )}
                . Do not attach documents or include sensitive details.
              </p>
            </div>
          )}
        </section>
        <aside className="space-y-5 rounded-2xl border border-border bg-secondary/30 p-5 sm:p-7">
          <h2 className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            Keep the first step simple
          </h2>
          <ul className="list-disc space-y-3 pl-5 text-sm leading-7 text-muted-foreground">
            <li>
              No resume files, personal enquiry forms or recordings are collected by this page.
            </li>
            <li>
              Never share passwords, OTPs, session tokens, banking or LinkedIn account credentials.
            </li>
            <li>
              Written scope and quotation must be accepted before payment. This preview accepts no
              payments or orders.
            </li>
            <li>
              Necessary information may be collected later only for the agreed service, through a
              separately approved secure process.
            </li>
          </ul>
          <p className="text-xs leading-6 text-muted-foreground">
            If you choose to send an email, your email provider handles delivery and the information
            you include. That communication is outside this page's browser state.
          </p>
          <p className="text-xs leading-6 text-muted-foreground">
            The existing WhatsApp channel is for broadcast updates, not service bookings.
          </p>
          <Link
            to="/career-services/policies"
            className="inline-flex min-h-11 items-center text-sm text-primary underline"
          >
            Service, cancellation and privacy policies
          </Link>
        </aside>
      </div>
      <ServiceTrustNote />
    </div>
  );
}
