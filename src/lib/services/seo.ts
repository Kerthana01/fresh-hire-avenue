import { SITE_URL, SITE_NAME, breadcrumbSchema, safeJsonLd } from "@/lib/seo-schema";
import type { ServiceDefinition } from "./catalogue";

export const servicePreviewHeaders = () => ({ "X-Robots-Tag": "noindex, nofollow" });
export function servicePreviewHead(
  title: string,
  description: string,
  path: string,
  service?: ServiceDefinition,
) {
  return {
    meta: [
      { title: `${title} | Career Alerts` },
      { name: "description", content: description },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: `${title} | Career Alerts` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}${path}` },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}${path}` }],
    scripts: [
      {
        type: "application/ld+json",
        children: safeJsonLd(
          breadcrumbSchema([
            { name: "Home", url: SITE_URL },
            { name: "Career services", url: `${SITE_URL}/career-services` },
            ...(path === "/career-services" ? [] : [{ name: title, url: `${SITE_URL}${path}` }]),
          ]),
        ),
      },
      ...(service
        ? [
            {
              type: "application/ld+json",
              children: safeJsonLd({
                "@context": "https://schema.org",
                "@type": "Service",
                name: service.title,
                description: `Owner-approved service catalogue for local preview: ${service.summary}`,
                url: `${SITE_URL}${path}`,
                provider: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
              }),
            },
          ]
        : []),
    ],
  };
}
