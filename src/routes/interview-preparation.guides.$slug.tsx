import { createFileRoute, notFound } from "@tanstack/react-router";
import { GuideArticle } from "@/components/interview/GuideArticle";
import { guides } from "@/lib/interview/learning";
import { interviewHead } from "@/lib/interview/seo";
export const Route = createFileRoute("/interview-preparation/guides/$slug")({
  loader: ({ params }) => {
    const guide = guides.find((item) => item.slug === params.slug);
    if (!guide) throw notFound();
    return guide;
  },
  head: ({ loaderData }) =>
    loaderData
      ? interviewHead(
          loaderData.title,
          loaderData.description,
          `/interview-preparation/guides/${loaderData.slug}`,
        )
      : {},
  component: GuidePage,
});
function GuidePage() {
  return <GuideArticle guide={Route.useLoaderData()} />;
}
