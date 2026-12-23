import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Clock3 } from "lucide-react";
import type { ArticleSummary } from "@/lib/blog/model";
import { blogCategories } from "@/content/blog/catalogue";
import { EditorialAttribution } from "./EditorialAttribution";
import { ArticleIllustration } from "./ArticleIllustration";

export function ArticleVisual({ category, large = false }: { category: string; large?: boolean }) {
  return <ArticleIllustration category={category} large={large} />;
}
export function ArticleCard({
  article,
  actionLabel = "Read draft",
  freshDocument = false,
}: {
  article: ArticleSummary;
  actionLabel?: "Read draft" | "Read Article";
  freshDocument?: boolean;
}) {
  const category = blogCategories.find((c) => c.id === article.category);
  const linkClass =
    "flex h-full flex-col focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-primary";
  const content = (
    <>
      <ArticleVisual category={article.category} />
      <div className="flex flex-1 flex-col p-6">
        <p className="text-xs font-semibold text-primary">{category?.name ?? "Career resources"}</p>
        <h3 className="mt-3 text-lg font-semibold leading-7 tracking-tight text-foreground">
          {article.title}
        </h3>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">{article.summary}</p>
        <div className="mt-3">
          <EditorialAttribution compact />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
          <span>Editorial preview</span>
          <span className="inline-flex items-center gap-1">
            <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
            About {article.readingMinutes} min
          </span>
        </div>
        <div className="mt-auto flex items-center justify-between border-t border-border pt-4 text-sm font-semibold text-primary">
          {actionLabel === "Read Article" ? (
            <span className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-primary-foreground">
              Read Article <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </span>
          ) : (
            <>
              <span className="pt-4">Read draft</span>
              <ArrowUpRight aria-hidden="true" className="mt-4 h-4 w-4" />
            </>
          )}
        </div>
      </div>
    </>
  );
  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-primary/40">
      {freshDocument ? (
        <a
          href={`/blog/${encodeURIComponent(article.slug)}`}
          className={linkClass}
          aria-label={`${actionLabel}: ${article.title} (editorial preview)`}
        >
          {content}
        </a>
      ) : (
        <Link to="/blog/$slug" params={{ slug: article.slug }} className={linkClass}>
          {content}
        </Link>
      )}
    </article>
  );
}
