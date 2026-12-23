export type ArticleBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: readonly string[]; ordered?: boolean }
  | { type: "callout"; title: string; text: string; tone?: "example" | "note" | "warning" }
  | {
      type: "table";
      caption: string;
      columns: readonly string[];
      rows: readonly (readonly string[])[];
    }
  | { type: "code"; caption: string; text: string }
  | { type: "link"; label: string; href: string; description: string };

export type BlogCategory = { id: string; name: string; description: string; icon: string };
export type BlogAuthor = { id: string; name: string; url: string; confirmed: boolean };
export type ArticleReference = {
  id: string;
  title: string;
  organization: string;
  url: string;
  checkedAt: string;
  note: string;
};
export type BlogArticle = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  tags: readonly string[];
  authorId: string | null;
  publishedAt: string | null;
  revisedAt: string | null;
  reviewedAt: string | null;
  reviewStatus: "draft" | "approved";
  publicReleaseApproved: boolean;
  featured: boolean;
  sections: readonly { id: string; heading: string; blocks: readonly ArticleBlock[] }[];
  references: readonly ArticleReference[];
  relatedIds: readonly string[];
};
export type ArticleSummary = Omit<BlogArticle, "sections" | "references" | "relatedIds"> & {
  readingMinutes: number;
};
export type BlogSearch = { category?: string; page: number };
export type BlogCollectionData = {
  articles: ArticleSummary[];
  categories: readonly BlogCategory[];
  initialSearch: BlogSearch;
  invalidCategory: boolean;
};
export type BlogArticleData = {
  article: BlogArticle;
  readingMinutes: number;
  category: BlogCategory | null;
  related: ArticleSummary[];
};
export const BLOG_PAGE_SIZE = 6;
export const MAX_BLOG_SEARCH = 120;

export function visibleBlockText(block: ArticleBlock): string {
  switch (block.type) {
    case "paragraph":
      return block.text;
    case "list":
      return block.items.join(" ");
    case "callout":
      return block.title + " " + block.text;
    case "table":
      return [block.caption, ...block.columns, ...block.rows.flat()].join(" ");
    case "code":
      return block.caption + " " + block.text;
    case "link":
      return block.label + " " + block.description;
  }
}
export function readingMinutes(article: BlogArticle) {
  const text = [
    article.title,
    article.summary,
    ...article.sections.flatMap((s) => [s.heading, ...s.blocks.map(visibleBlockText)]),
  ].join(" ");
  const words = text.match(/[\p{L}\p{N}]+(?:[’'.+-][\p{L}\p{N}]+)*/gu) ?? [];
  return Math.max(1, Math.ceil(words.length / 200));
}
export function summarizeArticle(article: BlogArticle): ArticleSummary {
  const { sections, references, relatedIds, ...metadata } = article;
  return { ...metadata, readingMinutes: readingMinutes(article) };
}
export function validDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function safeContentLink(value: string) {
  if (value.startsWith("/") && !value.startsWith("//") && !/[\\\s]/.test(value)) {
    const path = value.split(/[?#]/)[0];
    return (
      path === "/jobs" ||
      path === "/about" ||
      path === "/contact" ||
      path === "/editorial-policy" ||
      path === "/interview-preparation" ||
      /^\/interview-preparation\/guides\/[a-z0-9-]+$/.test(path) ||
      path === "/tools/ats-resume-checker" ||
      path === "/tools/cover-letter-generator"
    );
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
export function parseBlogSearch(input: unknown): BlogSearch {
  if (input === null || typeof input !== "object" || Array.isArray(input))
    throw Error("Invalid article filters.");
  const category = "category" in input ? input.category : undefined;
  const rawPage = "page" in input ? input.page : undefined;
  if (
    category !== undefined &&
    (typeof category !== "string" || !/^[a-z][a-z-]{0,63}$/.test(category))
  )
    throw Error("Invalid article category.");
  if (rawPage !== undefined && typeof rawPage !== "string" && typeof rawPage !== "number")
    throw Error("Invalid article page.");
  const page = rawPage === undefined ? 1 : Number(rawPage);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) throw Error("Invalid article page.");
  return { ...(typeof category === "string" ? { category } : {}), page };
}
export function parseArticleSlug(input: unknown): string {
  if (typeof input !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input) || input.length > 160)
    throw Error("Invalid article address.");
  return input;
}
export function filterArticles(
  items: readonly ArticleSummary[],
  keyword: string,
  category?: string,
) {
  const term = keyword
    .normalize("NFKC")
    .trim()
    .slice(0, MAX_BLOG_SEARCH)
    .toLocaleLowerCase("en-IN");
  return items.filter(
    (item) =>
      (!category || item.category === category) &&
      (!term ||
        [item.title, item.summary, ...item.tags]
          .join(" ")
          .normalize("NFKC")
          .toLocaleLowerCase("en-IN")
          .includes(term)),
  );
}

export function validateArticle(article: BlogArticle, categories: readonly BlogCategory[]) {
  const errors: string[] = [];
  const check = (condition: boolean, message: string) => {
    if (!condition) errors.push(message);
  };
  check(/^blog-[a-z0-9-]+$/.test(article.id), "Stable article ID required");
  check(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.slug) && article.slug.length <= 160,
    "Invalid slug",
  );
  check(Boolean(article.title.trim() && article.summary.trim()), "Title and summary required");
  check(
    categories.some((c) => c.id === article.category),
    "Unknown category",
  );
  check(article.sections.length > 0, "Sections required");
  check(
    new Set(article.sections.map((s) => s.id)).size === article.sections.length,
    "Duplicate section ID",
  );
  check(article.references.length > 0, "Primary references required");
  check(
    new Set(article.references.map((r) => r.id)).size === article.references.length,
    "Duplicate reference ID",
  );
  for (const reference of article.references) {
    check(
      Boolean(reference.title.trim() && reference.organization.trim() && reference.note.trim()),
      "Reference description required",
    );
    check(
      reference.url.startsWith("https://") && safeContentLink(reference.url),
      "Unsafe reference URL",
    );
    check(validDate(reference.checkedAt), "Invalid reference verification date");
  }
  for (const section of article.sections) {
    check(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(section.id) && Boolean(section.heading.trim()),
      "Invalid section heading",
    );
    check(section.blocks.length > 0, "Empty section");
    for (const block of section.blocks) {
      check(Boolean(visibleBlockText(block).trim()), "Empty content block");
      if (block.type === "link") check(safeContentLink(block.href), "Unsafe content link");
      if (block.type === "table")
        check(
          block.columns.length > 0 && block.rows.every((r) => r.length === block.columns.length),
          "Invalid table shape",
        );
    }
  }
  for (const value of [article.publishedAt, article.revisedAt, article.reviewedAt])
    if (value !== null) check(validDate(value), "Invalid editorial date");
  if (article.revisedAt)
    check(
      Boolean(article.publishedAt && article.revisedAt >= article.publishedAt),
      "Revision precedes publication",
    );
  if (article.reviewStatus === "draft")
    check(
      !article.publicReleaseApproved &&
        !article.publishedAt &&
        !article.revisedAt &&
        !article.reviewedAt &&
        article.authorId === null,
      "Draft has unconfirmed attribution or editorial dates",
    );
  return errors;
}
