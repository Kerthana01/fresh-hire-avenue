import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { slugify } from "@/lib/slug";
import { interviewSitemapPages } from "@/lib/interview/release";
import { activeVacancyFilter } from "@/lib/vacancy";

const BASE_URL = "https://careeralerts.co.in";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { sitemapReadClient } = await import("@/lib/sitemap-client.server");
          const client = sitemapReadClient();
          const [jobs, cats] = await Promise.all([
            client
              .from("jobs")
              .select("slug,updated_at,company_name,category_id", { count: "exact" })
              .eq("is_published", true)
              .or(activeVacancyFilter()),
            client.from("categories").select("id,slug", { count: "exact" }),
          ]);
          if (
            jobs.error ||
            cats.error ||
            !Array.isArray(jobs.data) ||
            !Array.isArray(cats.data) ||
            jobs.count !== jobs.data.length ||
            cats.count !== cats.data.length
          )
            throw new Error("Sitemap data unavailable.");

          const companySlugs = Array.from(
            new Set((jobs.data ?? []).map((j) => slugify(j.company_name)).filter(Boolean)),
          );

          const activeCategoryIds = new Set(
            (jobs.data ?? []).map((j) => j.category_id).filter(Boolean) as string[],
          );

          const staticPaths = [
            { path: "/", priority: "1.0", changefreq: "daily" },
            { path: "/jobs", priority: "0.9", changefreq: "daily" },
            { path: "/tools/ats-resume-checker", priority: "0.8", changefreq: "monthly" },
            { path: "/tools/cover-letter-generator", priority: "0.8", changefreq: "monthly" },
            { path: "/about", priority: "0.5", changefreq: "monthly" },
            { path: "/contact", priority: "0.5", changefreq: "monthly" },
            { path: "/editorial-policy", priority: "0.4", changefreq: "yearly" },
            { path: "/privacy", priority: "0.3", changefreq: "yearly" },
            { path: "/terms", priority: "0.3", changefreq: "yearly" },
            { path: "/disclaimer", priority: "0.3", changefreq: "yearly" },
          ];

          const entries = [
            ...staticPaths.map((s) => ({
              loc: `${BASE_URL}${s.path}`,
              changefreq: s.changefreq,
              priority: s.priority,
            })),
            ...interviewSitemapPages(import.meta.env).map((page) => ({
              loc: `${BASE_URL}${page.path}`,
              lastmod: page.reviewed,
              changefreq: "monthly",
              priority: "0.7",
            })),
            // Categories with no published jobs are noindexed, so keep them out of the sitemap.
            ...(cats.data ?? [])
              .filter((c) => activeCategoryIds.has(c.id))
              .map((c) => ({
                loc: `${BASE_URL}/categories/${c.slug}`,
                changefreq: "weekly",
                priority: "0.7",
              })),
            ...companySlugs.map((s) => ({
              loc: `${BASE_URL}/company/${s}`,
              changefreq: "weekly",
              priority: "0.7",
            })),
            ...(jobs.data ?? []).map((j) => ({
              loc: `${BASE_URL}/jobs/${j.slug}`,
              lastmod: j.updated_at,
              changefreq: "weekly",
              priority: "0.8",
            })),
          ];

          const xml = [
            `<?xml version="1.0" encoding="UTF-8"?>`,
            `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
            ...entries.map((e) =>
              [
                "  <url>",
                `    <loc>${xmlEscape(e.loc)}</loc>`,
                "lastmod" in e && e.lastmod
                  ? `    <lastmod>${xmlEscape(String(e.lastmod))}</lastmod>`
                  : null,
                `    <changefreq>${e.changefreq}</changefreq>`,
                `    <priority>${e.priority}</priority>`,
                "  </url>",
              ]
                .filter(Boolean)
                .join("\n"),
            ),
            `</urlset>`,
          ].join("\n");

          return new Response(xml, {
            headers: {
              "Content-Type": "application/xml",
              "Cache-Control": "public, max-age=3600",
            },
          });
        } catch {
          return new Response("Sitemap temporarily unavailable.", {
            status: 503,
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "no-store",
              "X-Robots-Tag": "noindex, nofollow",
              "Retry-After": "60",
            },
          });
        }
      },
    },
  },
});

function xmlEscape(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
