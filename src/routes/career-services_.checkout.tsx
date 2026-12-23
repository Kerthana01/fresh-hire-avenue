import { createFileRoute, notFound } from "@tanstack/react-router";
import { ServiceCheckout } from "@/components/services/ServiceCheckout";
import { validateCheckoutSearch } from "@/lib/services/checkout";
import { checkoutPreviewHeaders } from "@/lib/services/checkout-document";
import { careerServicesAvailable, localCheckoutPreviewAllowed } from "@/lib/services/release";
import { servicePreviewHead } from "@/lib/services/seo";

// A non-nested route keeps the public service shell out of this isolated document.
export const Route = createFileRoute("/career-services_/checkout")({
  validateSearch: validateCheckoutSearch,
  beforeLoad: () => {
    if (!careerServicesAvailable() || !localCheckoutPreviewAllowed(import.meta.env))
      throw notFound();
  },
  headers: checkoutPreviewHeaders,
  head: () =>
    servicePreviewHead(
      "Career Services Checkout Preview",
      "Review a private development checkout with fictional details. Final quotations and payments remain unavailable.",
      "/career-services/checkout",
    ),
  component: CheckoutPage,
  errorComponent: () => (
    <section role="alert" className="mx-auto max-w-xl p-8">
      <h1 className="text-xl font-semibold">The checkout preview could not be opened</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        The request outcome is not confirmed. Check My Orders before retrying. No payment was taken.
      </p>
      <a
        href="/career-services"
        className="mt-4 inline-flex min-h-11 items-center text-primary underline"
      >
        Back to career services
      </a>
    </section>
  ),
});

function CheckoutPage() {
  const { offering } = Route.useSearch();
  return <ServiceCheckout initialOffering={offering} />;
}
