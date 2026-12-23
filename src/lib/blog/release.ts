import type { BlogArticle, BlogAuthor } from "./model";
import { validDate } from "./model";

export type BlogMode = { DEV?: boolean; PROD?: boolean; MODE?: string };
export const BLOG_RELEASE = Object.freeze({
  publicContentEnabled: false,
  navigationEnabled: false,
  indexingEnabled: false,
});
// Local previews are separate from the frozen production publication/navigation gates.
export function blogNavigationPreviewAllowed(mode: BlogMode = {}) {
  return mode.DEV === true && mode.PROD === false && mode.MODE === "development";
}
export function blogPreviewAllowed(mode: BlogMode, url: URL) {
  return (
    blogNavigationPreviewAllowed(mode) &&
    url.protocol === "http:" &&
    url.hostname === "127.0.0.1" &&
    url.port === "8080"
  );
}
export function articlePublicationReady(article: BlogArticle, authors: readonly BlogAuthor[]) {
  return (
    article.reviewStatus === "approved" &&
    article.publicReleaseApproved === true &&
    Boolean(
      article.reviewedAt &&
      validDate(article.reviewedAt) &&
      article.publishedAt &&
      validDate(article.publishedAt),
    ) &&
    authors.some(
      (author) => author.id === article.authorId && author.confirmed && Boolean(author.name.trim()),
    )
  );
}
export function blogIndexable(
  article: BlogArticle,
  authors: readonly BlogAuthor[],
  mode: BlogMode,
) {
  return (
    BLOG_RELEASE.publicContentEnabled &&
    BLOG_RELEASE.indexingEnabled &&
    mode.PROD === true &&
    mode.MODE === "production" &&
    articlePublicationReady(article, authors)
  );
}
