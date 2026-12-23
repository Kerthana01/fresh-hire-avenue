import type { ArticleBlock, ArticleReference, BlogArticle } from "@/lib/blog/model";

export const p = (text: string): ArticleBlock => ({ type: "paragraph", text });
export const list = (...items: string[]): ArticleBlock => ({ type: "list", items });
export const example = (title: string, text: string): ArticleBlock => ({
  type: "callout",
  tone: "example",
  title: "Fictional example — " + title,
  text,
});
export const note = (title: string, text: string): ArticleBlock => ({
  type: "callout",
  tone: "note",
  title,
  text,
});
export const warning = (title: string, text: string): ArticleBlock => ({
  type: "callout",
  tone: "warning",
  title,
  text,
});
export const table = (caption: string, columns: string[], rows: string[][]): ArticleBlock => ({
  type: "table",
  caption,
  columns,
  rows,
});
export const link = (label: string, href: string, description: string): ArticleBlock => ({
  type: "link",
  label,
  href,
  description,
});
export const ref = (
  id: string,
  title: string,
  organization: string,
  url: string,
  note: string,
): ArticleReference => ({ id, title, organization, url, note, checkedAt: "2026-12-15" });
export function draft(
  input: Omit<
    BlogArticle,
    | "authorId"
    | "publishedAt"
    | "revisedAt"
    | "reviewedAt"
    | "reviewStatus"
    | "publicReleaseApproved"
  >,
): BlogArticle {
  return {
    ...input,
    authorId: null,
    publishedAt: null,
    revisedAt: null,
    reviewedAt: null,
    reviewStatus: "draft",
    publicReleaseApproved: false,
  };
}
