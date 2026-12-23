import { createFileRoute, notFound } from "@tanstack/react-router";
import { ServiceOrders } from "@/components/services/ServiceOrders";
import { checkoutPreviewHeaders } from "@/lib/services/checkout-document";
import { careerServicesAvailable, localCheckoutPreviewAllowed } from "@/lib/services/release";
import { servicePreviewHead } from "@/lib/services/seo";
export const Route = createFileRoute("/career-services_/orders")({
  beforeLoad: () => {
    if (!careerServicesAvailable() || !localCheckoutPreviewAllowed(import.meta.env))
      throw notFound();
  },
  headers: checkoutPreviewHeaders,
  head: () =>
    servicePreviewHead(
      "My Service Requests",
      "Private development-only service requests. Payments and bookings remain disabled.",
      "/career-services/orders",
    ),
  component: ServiceOrders,
  errorComponent: () => (
    <section role="alert" className="mx-auto max-w-xl p-8">
      <h1 className="text-xl font-semibold">Private requests could not be opened</h1>
      <p className="mt-3">Reload or sign in again. No payment was taken.</p>
      <a
        href="/career-services/orders"
        className="mt-4 inline-flex min-h-11 items-center text-primary underline"
      >
        Reload My Orders
      </a>
    </section>
  ),
});
