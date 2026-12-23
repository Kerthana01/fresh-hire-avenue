import { createFileRoute, notFound } from "@tanstack/react-router";
import { BlogIndex } from "@/components/blog/BlogIndex";
import { parseBlogSearch } from "@/lib/blog/model";
import { getBlogCollectionFn } from "@/lib/blog/queries";
import { blogHead } from "@/lib/blog/seo";

export const Route = createFileRoute("/blog/")({
  validateSearch: parseBlogSearch,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const data = await getBlogCollectionFn({ data: deps });
    if (!data) throw notFound();
    return data;
  },
  head: () => blogHead(),
  component: BlogCollectionPage,
});

function BlogCollectionPage() {
  return <BlogIndex data={Route.useLoaderData()} search={Route.useSearch()} />;
}
