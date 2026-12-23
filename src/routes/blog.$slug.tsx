import { createFileRoute, notFound } from "@tanstack/react-router";
import { BlogArticle } from "@/components/blog/BlogArticle";
import { getBlogArticleFn } from "@/lib/blog/queries";
import { blogHead } from "@/lib/blog/seo";

export const Route = createFileRoute("/blog/$slug")({
  loader: async ({ params }) => {
    // Invalid addresses resolve as genuine not-found pages, not validation errors.
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(params.slug) || params.slug.length > 160)
      throw notFound();
    const data = await getBlogArticleFn({ data: params.slug });
    if (!data) throw notFound();
    return data;
  },
  head: ({ loaderData }) => (loaderData ? blogHead(loaderData.article) : {}),
  component: ArticlePage,
});

function ArticlePage() {
  return <BlogArticle data={Route.useLoaderData()} />;
}
