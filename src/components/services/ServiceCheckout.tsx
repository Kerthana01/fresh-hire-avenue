import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Check, ClipboardList, LockKeyhole, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  deliveryLabel,
  getOffering,
  revisionLabel,
  serviceEnquiryHref,
  serviceOfferings,
  servicePriceLabel,
} from "@/lib/services/catalogue";
import {
  CHECKOUT_LIMITS,
  ownerConfirmationNote,
  validateCheckoutDraft,
  type CheckoutErrors,
  type CheckoutField,
} from "@/lib/services/checkout";
import { checkoutDocumentAllowed } from "@/lib/services/checkout-document";
import { servicePolicies } from "@/lib/services/policies";
import { ServiceContact } from "@/components/services/ServiceContact";
import { ServiceOrderControls } from "./ServiceOrderControls";

export function ServiceCheckout({ initialOffering }: { initialOffering?: string }) {
  const [selection, setSelection] = useState(getOffering(initialOffering)?.key ?? "");
  const [ready, setReady] = useState(false);
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [message, setMessage] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const requirementsRef = useRef<HTMLTextAreaElement>(null);
  const acceptanceRef = useRef<HTMLInputElement>(null);
  const fictionalRef = useRef<HTMLInputElement>(null);
  const offeringRef = useRef<HTMLSelectElement>(null);
  const id = useId();
  const offering = getOffering(selection);

  function clearPreview() {
    formRef.current?.reset();
    if (formRef.current?.dispatchEvent)
      formRef.current.dispatchEvent(new Event("service-draft-clear"));
    setSelection("");
    setErrors({});
    setMessage("");
  }

  useEffect(() => {
    setReady(checkoutDocumentAllowed(import.meta.env, new URL(window.location.href)));
    const form = formRef.current;
    const clear = () => {
      form?.reset();
      setSelection("");
      setErrors({});
      setMessage("");
    };
    window.addEventListener("pagehide", clear);
    return () => {
      window.removeEventListener("pagehide", clear);
      form?.reset();
    };
  }, []);

  function checkPreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (!ready || !checkoutDocumentAllowed(import.meta.env, new URL(window.location.href))) return;
    try {
      const next = validateCheckoutDraft({
        offering: selection,
        name: nameRef.current?.value ?? "",
        email: emailRef.current?.value ?? "",
        requirements: requirementsRef.current?.value ?? "",
        acceptance: acceptanceRef.current?.checked === true,
        fictional: fictionalRef.current?.checked === true,
      });
      setErrors(next);
      const fields: CheckoutField[] = [
        "offering",
        "name",
        "email",
        "requirements",
        "acceptance",
        "fictional",
      ];
      const first = fields.find((field) => next[field]);
      if (first) {
        setMessage(
          "Please review the highlighted fields above, including the required acknowledgements, then check the preview again. Nothing was submitted.",
        );
        const refs = {
          offering: offeringRef,
          name: nameRef,
          email: emailRef,
          requirements: requirementsRef,
          acceptance: acceptanceRef,
          fictional: fictionalRef,
        };
        refs[first].current?.focus();
        return;
      }
      setMessage(
        "Preview details checked locally. Nothing was sent or saved. No order, appointment or payment link has been created; payments remain unavailable.",
      );
    } catch {
      setMessage(
        "The preview could not be checked. Clear the form and try again with fictional details.",
      );
    }
  }

  const fieldClass =
    "mt-2 min-h-12 w-full rounded-xl border border-input bg-background px-3 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60";
  const errorId = (field: CheckoutField) => id + "-" + field + "-error";
  const error = (field: CheckoutField) =>
    errors[field] ? (
      <p id={errorId(field)} className="mt-2 text-sm font-medium text-destructive">
        {errors[field]}
      </p>
    ) : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <nav aria-label="Breadcrumb" className="mb-7 text-sm text-muted-foreground">
        <a
          href="/career-services"
          className="inline-flex min-h-11 items-center gap-2 font-medium hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Career services
        </a>
        <span className="mx-3" aria-hidden="true">
          /
        </span>
        <span aria-current="page">Checkout preview</span>
      </nav>
      <header className="mb-8 max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          Professional career services · Development only
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          Your next step, clearly scoped.
        </h1>
        <p className="mt-4 text-base leading-7 text-muted-foreground">
          Explore your service and review the details in one place. This is a booking-interface
          preview. Verified development accounts can submit synthetic drafts only when the server
          write gate is approved. Payments remain unavailable.
        </p>
      </header>
      <aside
        id={id + "-privacy"}
        className="mb-7 flex gap-3 rounded-2xl border border-primary/20 bg-secondary/50 p-5 text-sm leading-7"
      >
        <ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <p>
          <strong>Use fictional details only.</strong> Form inputs stay in this document's memory
          until you explicitly submit a synthetic service request, and are cleared when you leave or
          clear the preview. Confirmed synthetic drafts are stored in career-alerts-dev. Do not
          enter real personal information, resumes, passwords or payment credentials. Refreshing
          clears your inputs.
        </p>
      </aside>
      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0 space-y-6">
          <form
            ref={formRef}
            autoComplete="off"
            noValidate
            onSubmit={checkPreview}
            onChange={() => {
              setMessage("");
              setErrors({});
            }}
            aria-describedby={id + "-privacy"}
            className="space-y-7 rounded-2xl border border-border bg-card p-5 sm:p-7"
          >
            <fieldset disabled={!ready} className="min-w-0 space-y-6">
              <legend className="mb-5 text-xl font-semibold tracking-tight">
                1. Choose your service
              </legend>
              <div>
                <label htmlFor={id + "-offering"} className="text-sm font-semibold">
                  Service offering
                </label>
                <select
                  ref={offeringRef}
                  id={id + "-offering"}
                  name="offering"
                  value={selection}
                  onChange={(event) => {
                    setSelection(getOffering(event.target.value)?.key ?? "");
                    if (acceptanceRef.current) acceptanceRef.current.checked = false;
                  }}
                  required
                  aria-invalid={!!errors.offering}
                  aria-describedby={errors.offering ? errorId("offering") : undefined}
                  className={fieldClass}
                >
                  <option value="">Select a service offering</option>
                  {serviceOfferings().map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.variant.title} — {servicePriceLabel(item.service, item.variant)}
                    </option>
                  ))}
                </select>
                {error("offering")}
              </div>
              <div className="border-t border-border pt-6">
                <h2 className="text-xl font-semibold tracking-tight">
                  2. Try the customer details
                </h2>
                <p className="mt-2 text-sm leading-7 text-muted-foreground">
                  Fictional examples only. Checking this form is local; sending a service request
                  below requires an existing verified development account.
                </p>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor={id + "-name"} className="text-sm font-semibold">
                    Name <span className="font-normal text-muted-foreground">(fictional)</span>
                  </label>
                  <input
                    ref={nameRef}
                    id={id + "-name"}
                    name="preview-name"
                    type="text"
                    autoComplete="off"
                    placeholder="Alex Example"
                    spellCheck={false}
                    maxLength={CHECKOUT_LIMITS.name}
                    required
                    aria-invalid={!!errors.name}
                    aria-describedby={errors.name ? errorId("name") : undefined}
                    className={fieldClass}
                  />
                  {error("name")}
                </div>
                <div>
                  <label htmlFor={id + "-email"} className="text-sm font-semibold">
                    Email <span className="font-normal text-muted-foreground">(fictional)</span>
                  </label>
                  <input
                    ref={emailRef}
                    id={id + "-email"}
                    name="preview-email"
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    placeholder="candidate@example.invalid"
                    spellCheck={false}
                    maxLength={CHECKOUT_LIMITS.email}
                    required
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? errorId("email") : undefined}
                    className={fieldClass}
                  />
                  {error("email")}
                </div>
              </div>
              <div>
                <label htmlFor={id + "-requirements"} className="text-sm font-semibold">
                  Service requirements{" "}
                  <span className="font-normal text-muted-foreground">(optional, fictional)</span>
                </label>
                <textarea
                  ref={requirementsRef}
                  id={id + "-requirements"}
                  name="preview-requirements"
                  rows={4}
                  maxLength={CHECKOUT_LIMITS.requirements}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="For example: a fresher resume focused on fictional software projects."
                  aria-invalid={!!errors.requirements}
                  aria-describedby={
                    id +
                    "-requirements-help" +
                    (errors.requirements ? " " + errorId("requirements") : "")
                  }
                  className={fieldClass + " resize-y"}
                />
                <p
                  id={id + "-requirements-help"}
                  className="mt-2 text-xs leading-6 text-muted-foreground"
                >
                  Maximum 1,000 characters. Describe the scope only; no documents, credentials or
                  sensitive details.
                </p>
                {error("requirements")}
              </div>
              <div className="space-y-4 border-t border-border pt-6">
                <h2 className="text-xl font-semibold tracking-tight">
                  3. Review the quotation preview
                </h2>
                <label className="flex cursor-pointer items-start gap-3 text-sm leading-7">
                  <input
                    ref={acceptanceRef}
                    type="checkbox"
                    name="preview-acceptance"
                    className="mt-1.5 h-4 w-4 shrink-0 accent-primary"
                    required
                    aria-invalid={!!errors.acceptance}
                    aria-describedby={errors.acceptance ? errorId("acceptance") : undefined}
                  />
                  <span>
                    I have reviewed the displayed scope, catalogue price and service policies for
                    this preview. A final written quotation, including tax treatment, must be
                    accepted before any future payment.
                  </span>
                </label>
                {error("acceptance")}
                <label className="flex cursor-pointer items-start gap-3 text-sm leading-7">
                  <input
                    ref={fictionalRef}
                    type="checkbox"
                    name="preview-fictional"
                    className="mt-1.5 h-4 w-4 shrink-0 accent-primary"
                    required
                    aria-invalid={!!errors.fictional}
                    aria-describedby={errors.fictional ? errorId("fictional") : undefined}
                  />
                  <span>
                    I am using fictional details only. This preview does not create a booking or
                    record a binding acceptance.
                  </span>
                </label>
                {error("fictional")}
              </div>
            </fieldset>
            <div className="flex flex-wrap gap-3 border-t border-border pt-6">
              <Button type="submit" disabled={!ready} className="min-h-12">
                Check preview details <Check className="ml-2 h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={clearPreview}
                disabled={!ready}
                className="min-h-12"
              >
                Clear preview
              </Button>
            </div>
            <p role="status" aria-live="polite" className="text-sm leading-7 text-muted-foreground">
              {message ||
                (!ready
                  ? "Opening the local-only preview…"
                  : "No information is sent, saved or used to create an order.")}
            </p>
          </form>
          <ServiceOrderControls
            formRef={formRef}
            onErrors={setErrors}
            readDraft={() => ({
              offering: selection,
              name: nameRef.current?.value ?? "",
              email: emailRef.current?.value ?? "",
              requirements: requirementsRef.current?.value ?? "",
              acceptance: acceptanceRef.current?.checked === true,
              fictional: fictionalRef.current?.checked === true,
            })}
          />
          <details className="rounded-2xl border border-border bg-card p-5 sm:p-7">
            <summary className="cursor-pointer rounded text-base font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
              Cancellation, revisions and service policies
            </summary>
            <div className="mt-6 space-y-6">
              {servicePolicies.map((policy) => (
                <section key={policy.id}>
                  <h3 className="text-sm font-semibold">{policy.title}</h3>
                  {policy.paragraphs.map((paragraph) => (
                    <p key={paragraph} className="mt-2 text-sm leading-7 text-muted-foreground">
                      {paragraph}
                    </p>
                  ))}
                </section>
              ))}
            </div>
          </details>
        </div>
        <aside aria-label="Order summary preview" className="space-y-5 lg:sticky lg:top-6">
          <section className="overflow-hidden rounded-2xl border border-primary/25 bg-card">
            <div className="border-b border-primary/15 bg-secondary/50 p-5 sm:p-6">
              <p className="flex items-center gap-2 text-sm font-semibold text-primary">
                <ClipboardList className="h-5 w-5" aria-hidden="true" /> Order summary · Preview
              </p>
              <h2 className="mt-3 text-xl font-semibold leading-7">
                {offering?.variant.title ?? "Choose your next step"}
              </h2>
            </div>
            <div className="space-y-5 p-5 sm:p-6">
              {offering ? (
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm text-muted-foreground">Catalogue price</span>
                    <strong className="text-3xl font-semibold tracking-tight text-primary">
                      {servicePriceLabel(offering.service, offering.variant)}
                    </strong>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold">Included in your scope</h3>
                    <ul className="mt-3 space-y-3">
                      {offering.variant.deliverables.map((item) => (
                        <li key={item} className="flex gap-2 text-sm leading-6">
                          <Check
                            className="mt-1 h-4 w-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <dl className="space-y-4 border-y border-border py-5 text-sm">
                    <div>
                      <dt className="text-muted-foreground">Delivery / session</dt>
                      <dd className="mt-1 font-medium">{deliveryLabel(offering.variant)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Revision allowance</dt>
                      <dd className="mt-1 font-medium">{revisionLabel(offering.variant)}</dd>
                    </div>
                  </dl>
                  <p className="text-xs leading-6 text-muted-foreground">
                    Work and delivery timelines begin after confirmed payment and receipt of
                    necessary information. Revision requests are due within seven calendar days of
                    initial delivery, within the included allowance. Re-delivery does not restart
                    this window or prevent requests for remaining included revisions within the
                    original window. Guidance includes one free reschedule with at least 24 hours'
                    notice.
                  </p>
                  <p className="rounded-xl border border-primary/15 bg-secondary/30 p-4 text-sm leading-7">
                    {ownerConfirmationNote(offering.service.slug)}
                  </p>
                  <details className="text-sm">
                    <summary className="min-h-10 cursor-pointer font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                      Scope exclusions
                    </summary>
                    <ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">
                      {offering.service.exclusions.map((item) => (
                        <li key={item} className="leading-6">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </details>
                </>
              ) : (
                <p className="text-sm leading-7 text-muted-foreground">
                  Choose one of the six approved offerings to see its price, deliverables and
                  service conditions.
                </p>
              )}
              <div className="rounded-xl border border-border p-4 text-sm leading-7">
                <p className="font-semibold">Tax treatment pending</p>
                <p className="mt-1 text-muted-foreground">
                  No GST amount or final payable total is calculated. A final tax-inclusive or
                  tax-exclusive quotation requires separate approval.
                </p>
              </div>
              <Button
                type="button"
                disabled
                className="h-auto min-h-12 w-full whitespace-normal py-3"
              >
                <LockKeyhole className="mr-2 h-4 w-4 shrink-0" aria-hidden="true" />
                Payments unavailable in this preview
              </Button>
              <p className="text-xs leading-6 text-muted-foreground">
                No payment link or appointment is generated. A confirmed synthetic draft receives a
                private request reference. Guest purchasing and final quotation acceptance remain
                disabled; administrator approval never replaces verified customer consent.
              </p>
            </div>
          </section>
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <ServiceContact
              emailHref={
                offering
                  ? serviceEnquiryHref(offering.service.slug, offering.variant.id)
                  : undefined
              }
            />
          </div>
          <p className="px-1 text-xs leading-6 text-muted-foreground">
            Job applications, job alerts and free career tools remain free. Optional services never
            guarantee a job, interview or ATS score.
          </p>
        </aside>
      </div>
    </div>
  );
}
