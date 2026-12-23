import { Link } from "@tanstack/react-router";
import { ArrowLeft, Clock3, BookOpen, ExternalLink } from "lucide-react";
import type { BlogArticleData } from "@/lib/blog/model";
import { ArticleBody } from "./ArticleBody";
import { ArticleCard } from "./ArticleCard";
import { EditorialAttribution } from "./EditorialAttribution";
import { AdSlot } from "@/components/advertising/AdSlot";
import { articleAdBreaks, previewArticleBreaks } from "@/lib/advertising/placements";
import { visibleBlockText } from "@/lib/blog/model";

export function BlogArticle({ data }: { data: BlogArticleData }) {
  const { article, category, related } = data;
  const adBreaks = articleAdBreaks(
    article.sections.map((section) => section.blocks.map(visibleBlockText).join(" ")),
  );
  const previewBreaks = previewArticleBreaks(
    article.sections.map((section) => section.blocks.map(visibleBlockText).join(" ")),
  );
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-7 text-sm leading-6 text-muted-foreground">
        <ol className="flex flex-wrap gap-x-2 gap-y-1">
          <li>
            <Link to="/" className="hover:text-primary">
              Home
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link to="/blog" search={{ page: 1 }} className="hover:text-primary">
              Career resources
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-foreground">
            {article.title}
          </li>
        </ol>
      </nav>
      <header className="max-w-4xl">
        <span className="inline-flex rounded-full border border-primary/20 bg-secondary px-3 py-1 text-xs font-semibold text-primary">
          {category?.name ?? "Career resources"}
        </span>
        <h1 className="mt-5 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
          {article.title}
        </h1>
        <p className="mt-5 max-w-3xl text-lg leading-8 text-muted-foreground">{article.summary}</p>
        <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <span>Author attribution pending</span>
          <span>Not published · No publication date</span>
          <span className="inline-flex items-center gap-1.5">
            <Clock3 className="h-4 w-4" aria-hidden="true" />
            About {data.readingMinutes} min read
          </span>
        </div>
      </header>
      <aside className="my-8 rounded-xl border border-amber-300/60 bg-amber-50 px-5 py-4 text-sm leading-7 text-amber-950 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-100">
        <strong>Unpublished editorial preview.</strong> This AI-assisted draft is awaiting
        Kerthana’s personal content review and approval. Authorship, publication, revision and
        completed-review dates remain unassigned. Source checks are not expert review or
        endorsement.
      </aside>
      <EditorialAttribution />
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-14">
        <article className="min-w-0 max-w-3xl space-y-10">
          {article.sections.map((section, index) => (
            <section key={section.id} id={section.id} className="scroll-mt-28">
              <h2 className="text-2xl font-semibold leading-8 tracking-tight">{section.heading}</h2>
              <ArticleBody blocks={section.blocks} sectionId={section.id} />
              {previewBreaks
                .filter((entry) => entry.afterSection === index)
                .map((planned) => (
                  <AdSlot
                    key={planned.position}
                    placement="blog-article"
                    position={planned.position}
                    content={{
                      status: "ready",
                      substantive: true,
                      articleBreakCount: adBreaks.length,
                      previewPlacementCount: previewBreaks.length,
                      editorialPreview: true,
                      published: article.publicReleaseApproved && Boolean(article.publishedAt),
                      reviewed: article.reviewStatus === "approved" && Boolean(article.reviewedAt),
                    }}
                  />
                ))}
            </section>
          ))}
          <section id="references" className="scroll-mt-28 border-t border-border pt-8">
            <h2 className="text-2xl font-semibold tracking-tight">References consulted</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Primary sources support the specific points noted below. They do not endorse Career
              Alerts or the fictional examples. Recheck changing rules before relying on them.
            </p>
            <ol className="mt-5 space-y-5">
              {article.references.map((reference) => (
                <li key={reference.id} className="rounded-xl border border-border p-5">
                  <p className="text-xs font-semibold text-primary">{reference.organization}</p>
                  <a
                    href={reference.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline"
                  >
                    {reference.title}
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </a>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{reference.note}</p>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Source checked <time dateTime={reference.checkedAt}>{reference.checkedAt}</time>{" "}
                    · Not an article publication or review date
                  </p>
                </li>
              ))}
            </ol>
          </section>
          <aside className="rounded-xl border border-primary/15 bg-secondary/40 p-5 text-sm leading-7">
            <h2 className="font-semibold">Help us make the guidance accurate</h2>
            <p className="mt-2">
              Found an unclear statement or outdated source? Use our{" "}
              <Link to="/editorial-policy" className="font-medium text-primary underline">
                editorial and corrections policy
              </Link>
              . Include the article address and relevant source; do not send private documents or
              credentials.
            </p>
          </aside>
          <Link
            to="/blog"
            search={{ page: 1 }}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to career resources
          </Link>
        </article>
        {article.sections.length >= 3 && (
          <nav
            aria-label="On this page"
            className="order-first rounded-2xl border border-border bg-card p-5 lg:sticky lg:top-28 lg:order-last"
          >
            <p className="flex items-center gap-2 text-sm font-semibold">
              <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
              In this guide
            </p>
            <ul className="mt-3 space-y-1">
              {article.sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={"#" + section.id}
                    className="inline-flex min-h-11 items-center rounded px-2 py-2 text-sm leading-6 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    {section.heading}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href="#references"
                  className="inline-flex min-h-11 items-center px-2 text-sm text-muted-foreground hover:text-primary"
                >
                  References consulted
                </a>
              </li>
            </ul>
          </nav>
        )}
      </div>
      {related.length > 0 && (
        <section aria-labelledby="related-articles" className="mt-14 border-t border-border pt-10">
          <h2 id="related-articles" className="text-2xl font-semibold tracking-tight">
            Continue exploring
          </h2>
          <p className="mt-3 text-sm text-muted-foreground">
            Related editorial drafts, selected by topic. Not a popularity ranking.
          </p>
          <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {related.map((item) => (
              <ArticleCard key={item.id} article={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
