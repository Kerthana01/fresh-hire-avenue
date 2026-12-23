import { createFileRoute, Link, Outlet, notFound } from "@tanstack/react-router";
import { servicePreviewHeaders } from "@/lib/services/seo";
import { careerServicesAvailable } from "@/lib/services/release";

export const Route = createFileRoute("/career-services")({
  beforeLoad: () => {
    if (!careerServicesAvailable()) throw notFound();
  },
  headers: servicePreviewHeaders,
  head: () => ({ meta: [{ name: "robots", content: "noindex, nofollow" }] }),
  component: ServicesLayout,
  errorComponent: ServicesError,
  notFoundComponent: ServicesNotFound,
  pendingComponent: () => (
    <p role="status" className="p-8">
      Opening the service preview…
    </p>
  ),
});
function ServicesLayout() {
  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
      <aside className="rounded-xl border border-primary/20 bg-secondary/50 px-4 py-3 text-sm leading-7">
        <strong>Local service preview.</strong> The catalogue and business policies are
        owner-approved. Prices and enquiries are development-only. Commercial activation remains
        disabled; no orders or payments are accepted.
      </aside>
      <nav
        aria-label="Career services preview"
        className="flex flex-wrap gap-2 border-b border-border pb-4"
      >
        <Link
          to="/career-services"
          activeOptions={{ exact: true }}
          activeProps={{ className: "bg-secondary text-primary" }}
          className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium hover:bg-secondary"
        >
          Service overview
        </Link>
        <Link
          to="/career-services/policies"
          activeOptions={{ exact: true }}
          activeProps={{ className: "bg-secondary text-primary" }}
          className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium hover:bg-secondary"
        >
          Service policies
        </Link>
        <Link
          to="/career-services/enquire"
          activeOptions={{ exact: true }}
          activeProps={{ className: "bg-secondary text-primary" }}
          className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium hover:bg-secondary"
        >
          Enquiry preview
        </Link>
      </nav>
      <Outlet />
    </div>
  );
}
function ServicesError() {
  return (
    <section role="alert" className="rounded-xl border border-border p-8">
      <h1 className="text-xl font-semibold">The service preview could not be opened</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Please refresh or return to the service overview.
      </p>
      <a
        href="/career-services"
        className="mt-5 inline-flex min-h-11 items-center font-semibold text-primary underline"
      >
        Open the service overview
      </a>
    </section>
  );
}
function ServicesNotFound() {
  if (!careerServicesAvailable())
    return (
      <section className="rounded-xl border border-border p-8">
        <h1 className="text-2xl font-semibold">Career Services are temporarily unavailable</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Our job listings and free career tools remain available.
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex min-h-11 items-center font-semibold text-primary underline"
        >
          Return to Career Alerts
        </Link>
      </section>
    );
  return (
    <section className="rounded-xl border border-border p-8">
      <h1 className="text-2xl font-semibold">Service not found</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Choose one of the five available service proposals.
      </p>
      <Link
        to="/career-services"
        className="mt-5 inline-flex min-h-11 items-center font-semibold text-primary underline"
      >
        Browse service proposals
      </Link>
    </section>
  );
}
