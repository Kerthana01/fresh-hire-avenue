import { createFileRoute } from "@tanstack/react-router";
import { ServicesBreadcrumbs } from "@/components/services/ServiceCard";
import { servicePolicies } from "@/lib/services/policies";
import { servicePreviewHead } from "@/lib/services/seo";
export const Route = createFileRoute("/career-services/policies")({
  head: () =>
    servicePreviewHead(
      "Professional Service Policies — Local Preview",
      "Owner-approved scope, revisions, cancellation, refunds, rescheduling and customer privacy policies. Commercial activation remains disabled.",
      "/career-services/policies",
    ),
  component: ServicePoliciesPage,
});
function ServicePoliciesPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <ServicesBreadcrumbs current="Service policies" />
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          Owner-approved policies · Local review
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          Professional service policies
        </h1>
        <p className="mt-4 text-base leading-8 text-muted-foreground">
          These business policies accompany the approved catalogue. They do not activate commercial
          services or confirm an order. Legal, tax, identity, operational capacity and secure
          document-handling readiness remain pre-launch requirements.
        </p>
      </header>
      <nav
        aria-label="Service policy contents"
        className="rounded-xl border border-border bg-secondary/30 p-5"
      >
        <ul className="grid gap-2 sm:grid-cols-2">
          {servicePolicies.map((policy) => (
            <li key={policy.id}>
              <a
                href={"#" + policy.id}
                className="inline-flex min-h-10 items-center text-sm text-primary underline underline-offset-4"
              >
                {policy.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {servicePolicies.map((policy) => (
        <section
          key={policy.id}
          id={policy.id}
          className="scroll-mt-32 border-t border-border pt-7"
        >
          <h2 className="text-xl font-semibold tracking-tight">{policy.title}</h2>
          <div className="mt-4 space-y-4 text-sm leading-8 text-muted-foreground">
            {policy.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
