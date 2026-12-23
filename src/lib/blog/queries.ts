import { createServerFn } from "@tanstack/react-start";
import { parseArticleSlug, parseBlogSearch } from "./model";

// Public, read-only first-party calls; no authentication requirement or database access.
export const getBlogHomepageFn = createServerFn({ method: "GET" })
  .inputValidator(() => undefined)
  .handler(async () => {
    const { getRequestUrl, setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    setResponseHeader("X-Robots-Tag", "noindex, nofollow");
    const { getBlogHomepage } = await import("./catalogue.server");
    return getBlogHomepage(
      import.meta.env,
      getRequestUrl({ xForwardedHost: false, xForwardedProto: false }),
    );
  });

export const getBlogCollectionFn = createServerFn({ method: "GET" })
  .inputValidator(parseBlogSearch)
  .handler(async ({ data }) => {
    const { getRequestUrl, setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    setResponseHeader("X-Robots-Tag", "noindex, nofollow");
    const { getBlogCollection } = await import("./catalogue.server");
    return getBlogCollection(
      import.meta.env,
      getRequestUrl({ xForwardedHost: false, xForwardedProto: false }),
      data,
    );
  });
export const getBlogArticleFn = createServerFn({ method: "GET" })
  .inputValidator(parseArticleSlug)
  .handler(async ({ data }) => {
    const { getRequestUrl, setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    setResponseHeader("X-Robots-Tag", "noindex, nofollow");
    const { getBlogArticle } = await import("./catalogue.server");
    return getBlogArticle(
      import.meta.env,
      getRequestUrl({ xForwardedHost: false, xForwardedProto: false }),
      data,
    );
  });
