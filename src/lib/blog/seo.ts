import { SITE_NAME, SITE_URL, breadcrumbSchema, safeJsonLd } from "@/lib/seo-schema";
import { articlePublicationReady, blogIndexable } from "./release";
import type { BlogMode } from "./release";
import type { BlogArticle, BlogAuthor } from "./model";

export const blogPreviewHeaders = () => ({
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "no-store",
});
export function approvedArticleSchema(article: BlogArticle, authors: readonly BlogAuthor[]) {
  if (!articlePublicationReady(article, authors)) return null;
  const author = authors.find((a) => a.id === article.authorId && a.confirmed);
  if (!author) return null;
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: article.title,
    description: article.summary,
    url: `${SITE_URL}/blog/${article.slug}`,
    mainEntityOfPage: `${SITE_URL}/blog/${article.slug}`,
    datePublished: article.publishedAt,
    ...(article.revisedAt ? { dateModified: article.revisedAt } : {}),
    author: { "@type": "Person", name: author.name, url: author.url },
    publisher: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
  };
}
export function blogHead(
  article?: BlogArticle,
  authors: readonly BlogAuthor[] = [],
  mode: BlogMode = {},
) {
  const path = article ? `/blog/${article.slug}` : "/blog";
  const title = article
    ? `${article.title} — Editorial Preview`
    : "Career Resources & Blog — Editorial Preview";
  const description =
    article?.summary ??
    "Practical career guidance for Indian job seekers. Explore original drafts on resumes, job search, interviews, professional profiles and salary basics.";
  const schema =
    article && blogIndexable(article, authors, mode)
      ? approvedArticleSchema(article, authors)
      : null;
  return {
    meta: [
      { title: `${title} | ${SITE_NAME}` },
      { name: "description", content: description },
      // Clear the inherited site-wide author; draft authorship is not confirmed.
      { name: "author", content: "" },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: `${title} | ${SITE_NAME}` },
      { property: "og:description", content: description },
      { property: "og:url", content: `${SITE_URL}${path}` },
      { property: "og:type", content: schema ? "article" : "website" },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}${path}` }],
    scripts: [
      {
        type: "application/ld+json",
        children: safeJsonLd(
          breadcrumbSchema([
            { name: "Home", url: SITE_URL },
            { name: "Career resources", url: `${SITE_URL}/blog` },
            ...(article ? [{ name: article.title, url: `${SITE_URL}${path}` }] : []),
          ]),
        ),
      },
      ...(schema ? [{ type: "application/ld+json", children: safeJsonLd(schema) }] : []),
    ],
  };
}
