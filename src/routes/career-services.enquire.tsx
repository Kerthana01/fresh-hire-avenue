import { createFileRoute } from "@tanstack/react-router";
import { ServiceEnquiry } from "@/components/services/ServiceEnquiry";
import { validateServiceSearch } from "@/lib/services/catalogue";
import { servicePreviewHead } from "@/lib/services/seo";

export const Route = createFileRoute("/career-services/enquire")({
  validateSearch: validateServiceSearch,
  head: () =>
    servicePreviewHead(
      "Career Services Enquiry Preview",
      "Explore an email enquiry preview for optional career services. No personal form, upload, payment or confirmed booking.",
      "/career-services/enquire",
    ),
  component: EnquirePage,
});
function EnquirePage() {
  const { service, variant } = Route.useSearch();
  return (
    <ServiceEnquiry
      key={(service ?? "all") + ":" + (variant ?? "default")}
      initialService={service}
      initialVariant={variant}
    />
  );
}
