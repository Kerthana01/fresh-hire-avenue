import { createFileRoute, notFound } from "@tanstack/react-router";
import { ServiceDetail } from "@/components/services/ServiceDetail";
import { getService, validateVariantSearch } from "@/lib/services/catalogue";
import { servicePreviewHead } from "@/lib/services/seo";

export const Route = createFileRoute("/career-services/$service")({
  validateSearch: validateVariantSearch,
  loader: ({ params }) => {
    const service = getService(params.service);
    if (!service) throw notFound();
    return service;
  },
  head: ({ loaderData }) =>
    loaderData
      ? servicePreviewHead(
          `${loaderData.shortTitle} — Service Preview`,
          `Explore the owner-approved ${loaderData.shortTitle.toLowerCase()} scope in a development-only service preview. Commercial activation remains disabled.`,
          `/career-services/${loaderData.slug}`,
          loaderData,
        )
      : {},
  component: ServicePage,
});
function ServicePage() {
  const service = Route.useLoaderData();
  const { variant } = Route.useSearch();
  return (
    <ServiceDetail
      key={service.slug + ":" + (variant ?? "default")}
      service={service}
      initialVariant={variant}
    />
  );
}
