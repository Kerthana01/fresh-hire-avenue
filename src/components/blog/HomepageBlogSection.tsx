import type { ArticleSummary } from "@/lib/blog/model";
import { blogNavigationPreviewAllowed } from "@/lib/blog/release";
import { ArticleCard } from "./ArticleCard";

export function HomepageBlogSection({ articles }: { articles: readonly ArticleSummary[] }) {
  if (!blogNavigationPreviewAllowed(import.meta.env)) return null;
  return (
    <section
      id="career-resources-blog"
      aria-labelledby="homepage-blog-heading"
      className="border-y border-border bg-secondary/25"
    >
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Practical guidance for your next step
            </p>
            <h2
              id="homepage-blog-heading"
              className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl"
            >
              Career Resources &amp; Blog
            </h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              Build a clearer resume, organise your job search and learn how to verify an offer.
            </p>
          </div>
          <a
            href="/blog"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-primary/25 bg-card px-5 py-3 text-sm font-semibold text-primary hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            View All Articles
          </a>
        </div>
        <aside className="mb-6 rounded-xl border border-primary/20 bg-card px-5 py-4 text-sm leading-7 text-muted-foreground">
          <strong className="text-foreground">Editorial previews · Unpublished.</strong> These
          AI-assisted drafts are awaiting Kerthana’s personal content review and approval. Editorial
          responsibility is separate from sole authorship.
        </aside>
        {articles.length > 0 ? (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {articles.map((article) => (
              <ArticleCard
                key={article.id}
                article={article}
                actionLabel="Read Article"
                freshDocument
              />
            ))}
          </div>
        ) : (
          <p
            role="status"
            className="rounded-xl border border-dashed border-border bg-card p-6 text-sm leading-7 text-muted-foreground"
          >
            Article previews could not be loaded. Refresh the page or use View All Articles to
            explore the local drafts.
          </p>
        )}
      </div>
    </section>
  );
}
