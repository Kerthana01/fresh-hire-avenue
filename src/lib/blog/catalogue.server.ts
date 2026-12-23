// Imported only inside server-function handlers. Full draft bodies never enter client modules.
import resume from "@/content/blog/articles/ats-friendly-resume-for-freshers";
import search from "@/content/blog/articles/genuine-off-campus-jobs-weekly-strategy";
import assignment from "@/content/blog/articles/handle-take-home-interview-assignments";
import linkedin from "@/content/blog/articles/linkedin-headline-and-about-section";
import firstRole from "@/content/blog/articles/internship-trainee-or-full-time-job";
import scams from "@/content/blog/articles/identify-fake-job-offers-verify-recruiters";
import salary from "@/content/blog/articles/ctc-gross-in-hand-salary-guide";
import { blogCategories } from "@/content/blog/catalogue";
import { summarizeArticle, validateArticle } from "./model";
import type { BlogSearch } from "./model";
import { blogPreviewAllowed } from "./release";
import type { BlogMode } from "./release";

const articles = [resume, search, assignment, linkedin, firstRole, scams, salary];
const homepageArticleIds = ["blog-resume-freshers", "blog-weekly-search", "blog-fake-offers"];
function assertCatalogue() {
  if (
    new Set(articles.map((a) => a.id)).size !== articles.length ||
    new Set(articles.map((a) => a.slug)).size !== articles.length ||
    articles.some(
      (a) =>
        validateArticle(a, blogCategories).length > 0 ||
        a.relatedIds.some((id) => id === a.id || !articles.some((other) => other.id === id)),
    )
  )
    throw Error("Career resources are temporarily unavailable.");
}
export function getBlogCollection(mode: BlogMode, url: URL, search: BlogSearch) {
  if (!blogPreviewAllowed(mode, url)) return null;
  assertCatalogue();
  // Collection requests receive metadata only. Search stays in browser memory.
  return {
    articles: articles.map(summarizeArticle),
    categories: blogCategories,
    initialSearch: search,
    invalidCategory: Boolean(
      search.category && !blogCategories.some((c) => c.id === search.category),
    ),
  };
}
export function getBlogHomepage(mode: BlogMode, url: URL) {
  if (!blogPreviewAllowed(mode, url)) return [];
  assertCatalogue();
  // Fixed editorial selection; only these summaries reach the homepage loader.
  return homepageArticleIds.flatMap((id) => {
    const article = articles.find((item) => item.id === id);
    return article ? [summarizeArticle(article)] : [];
  });
}
export function getBlogArticle(mode: BlogMode, url: URL, slug: string) {
  if (!blogPreviewAllowed(mode, url)) return null;
  assertCatalogue();
  const article = articles.find((a) => a.slug === slug);
  if (!article) return null;
  return {
    article,
    readingMinutes: summarizeArticle(article).readingMinutes,
    category: blogCategories.find((c) => c.id === article.category) ?? null,
    related: article.relatedIds.flatMap((id) => {
      const item = articles.find((a) => a.id === id);
      return item ? [summarizeArticle(item)] : [];
    }),
  };
}
