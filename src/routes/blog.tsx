import { createFileRoute, Outlet, Link } from "@tanstack/react-router";
import { blogPreviewHeaders } from "@/lib/blog/seo";

export const Route = createFileRoute("/blog")({
  headers: blogPreviewHeaders,
  head: () => ({ meta: [{ name: "robots", content: "noindex, nofollow" }] }),
  component: () => <Outlet />,
  pendingComponent: () => (
    <p role="status" className="mx-auto max-w-7xl px-4 py-16">
      Opening career resources…
    </p>
  ),
  errorComponent: () => (
    <div role="alert" className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-3xl font-semibold">Career resources are temporarily unavailable</h1>
      <p className="mt-3 text-muted-foreground">
        Please refresh or return to the homepage. Your search is not saved.
      </p>
      <a href="/" className="mt-6 inline-flex min-h-11 items-center text-primary underline">
        Back to Career Alerts
      </a>
    </div>
  ),
  notFoundComponent: () => (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <p className="text-sm font-semibold text-primary">404 · Career resources</p>
      <h1 className="mt-3 text-3xl font-semibold">This article is not available</h1>
      <p className="mt-3 text-muted-foreground">
        It may not exist or may not be approved for public access.
      </p>
      <Link
        to="/blog"
        search={{ page: 1 }}
        className="mt-6 inline-flex min-h-11 items-center text-primary underline"
      >
        Back to the editorial preview
      </Link>
    </div>
  ),
});
