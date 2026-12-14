import { SITE_URL, breadcrumbSchema, safeJsonLd } from "@/lib/seo-schema";
import { interviewIndexable } from "./release";

// The response wrapper applies path/status-specific rules in production as well.
export const interviewHeaders = (): Record<string, string> =>
  import.meta.env.PROD && import.meta.env.MODE === "production"
    ? {}
    : { "X-Robots-Tag": "noindex, nofollow" };
export function interviewHead(title: string, description: string, path: string) {
  return {
    meta: [
      { title: `${title} | Career Alerts` },
      { name: "description", content: description },
      {
        name: "robots",
        content: interviewIndexable(path, import.meta.env) ? "index, follow" : "noindex, nofollow",
      },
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
            { name: "Interview preparation", url: `${SITE_URL}/interview-preparation` },
            ...(path === "/interview-preparation"
              ? []
              : [{ name: title, url: `${SITE_URL}${path}` }]),
          ]),
        ),
      },
    ],
  };
}
