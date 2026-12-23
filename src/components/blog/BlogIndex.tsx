import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Search, ArrowRight, BookOpen, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArticleCard, ArticleVisual } from "./ArticleCard";
import { EditorialAttribution } from "./EditorialAttribution";
import { BLOG_PAGE_SIZE, MAX_BLOG_SEARCH, filterArticles } from "@/lib/blog/model";
import type { BlogCollectionData, BlogSearch } from "@/lib/blog/model";

export function BlogIndex({ data, search }: { data: BlogCollectionData; search: BlogSearch }) {
  const [keyword, setKeyword] = useState("");
  const navigate = useNavigate({ from: "/blog/" });
  const filtered = filterArticles(data.articles, keyword, search.category);
  const feature =
    !keyword.trim() && !search.category ? filtered.find((a) => a.featured) : undefined;
  const list = feature ? filtered.filter((a) => a.id !== feature.id) : filtered;
  const pages = Math.max(1, Math.ceil(list.length / BLOG_PAGE_SIZE));
  const visible = list.slice((search.page - 1) * BLOG_PAGE_SIZE, search.page * BLOG_PAGE_SIZE);
  const reset = () => {
    setKeyword("");
    void navigate({ search: { page: 1 } });
  };
  return (
    <div>
      <section className="border-b border-border bg-secondary/35">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <nav aria-label="Breadcrumb" className="mb-7 text-sm text-muted-foreground">
            <Link to="/" className="hover:text-primary">
              Home
            </Link>
            <span aria-hidden="true" className="mx-2">
              /
            </span>
            <span aria-current="page">Career resources</span>
          </nav>
          <div className="grid gap-8 lg:grid-cols-[1fr_25rem] lg:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                Learn. Prepare. Make informed choices.
              </p>
              <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
                Practical guidance for your next career move.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground">
                Clear explanations, honest examples and useful checklists for Indian job seekers.
                Start with the question that matters to you.
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5">
              <label htmlFor="blog-search" className="text-sm font-semibold">
                What would you like to learn?
              </label>
              <div className="relative mt-3">
                <Search
                  className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="blog-search"
                  type="search"
                  value={keyword}
                  maxLength={MAX_BLOG_SEARCH}
                  placeholder="Search resumes, job offers, LinkedIn…"
                  className="h-12 pl-10 pr-10"
                  onChange={(e) => {
                    setKeyword(e.target.value);
                    if (search.page !== 1) void navigate({ search: { ...search, page: 1 } });
                  }}
                />
                {keyword && (
                  <button
                    type="button"
                    aria-label="Clear article search"
                    className="absolute right-1 top-1 grid h-10 w-9 place-items-center rounded focus-visible:outline-2 focus-visible:outline-primary"
                    onClick={() => {
                      setKeyword("");
                      void navigate({ search: { ...search, page: 1 } });
                    }}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                Topic searches stay in browser memory and clear on refresh.
              </p>
            </div>
          </div>
        </div>
      </section>
      <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 lg:px-8">
        <aside className="rounded-xl border border-amber-300/60 bg-amber-50 px-5 py-4 text-sm leading-6 text-amber-950 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-100">
          <strong>Editorial preview · Not published.</strong> These AI-assisted drafts are awaiting
          Kerthana’s personal content review and approval. The editorial attribution format is
          approved separately from authorship or article approval. No publication, revision or
          completed-review dates or expert-review claims have been assigned.
        </aside>
        <section aria-labelledby="blog-topics">
          <h2 id="blog-topics" className="text-lg font-semibold">
            Explore by topic
          </h2>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant={!search.category ? "default" : "outline"}
              aria-pressed={!search.category}
              onClick={() => void navigate({ search: { page: 1 } })}
            >
              All topics <span className="ml-1 text-xs">{data.articles.length}</span>
            </Button>
            {data.categories.map((category) => (
              <Button
                key={category.id}
                variant={search.category === category.id ? "default" : "outline"}
                className="h-auto min-h-11 whitespace-normal text-left"
                aria-pressed={search.category === category.id}
                onClick={() => void navigate({ search: { category: category.id, page: 1 } })}
              >
                {category.name}
                <span className="ml-1 text-xs">
                  {data.articles.filter((a) => a.category === category.id).length}
                </span>
              </Button>
            ))}
          </div>
        </section>
        {feature && search.page === 1 && (
          <section
            aria-labelledby="featured-article"
            className="overflow-hidden rounded-2xl border border-border bg-card"
          >
            <div className="grid md:grid-cols-[0.9fr_1.1fr]">
              <ArticleVisual category={feature.category} large />
              <div className="flex flex-col justify-center p-6 sm:p-8">
                <p
                  id="featured-article"
                  className="text-xs font-semibold uppercase tracking-widest text-primary"
                >
                  Featured editorial draft
                </p>
                <h2 className="mt-4 text-2xl font-semibold leading-9 tracking-tight sm:text-3xl">
                  {feature.title}
                </h2>
                <p className="mt-4 text-sm leading-7 text-muted-foreground">{feature.summary}</p>
                <p className="mt-4 text-xs text-muted-foreground">
                  Author attribution pending · About {feature.readingMinutes} min read
                </p>
                <div className="mt-3">
                  <EditorialAttribution compact />
                </div>
                <Link
                  to="/blog/$slug"
                  params={{ slug: feature.slug }}
                  className="mt-6 inline-flex min-h-11 w-fit items-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  Read the draft <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        )}
        <section aria-labelledby="article-results">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="article-results" className="text-2xl font-semibold tracking-tight">
                {keyword || search.category ? "Matching resources" : "Browse the editorial drafts"}
              </h2>
              <p role="status" aria-live="polite" className="mt-2 text-sm text-muted-foreground">
                {filtered.length} matching {filtered.length === 1 ? "draft" : "drafts"}
                {feature ? ", including the featured draft" : ""}
              </p>
            </div>
            {(keyword || search.category) && (
              <Button variant="outline" onClick={reset}>
                Reset filters
              </Button>
            )}
          </div>
          {visible.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((article) => (
                <ArticleCard key={article.id} article={article} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-input bg-card p-8 text-center">
              <BookOpen className="mx-auto h-9 w-9 text-primary" aria-hidden="true" />
              <h3 className="mt-4 text-xl font-semibold">
                {data.invalidCategory
                  ? "This topic is not available"
                  : search.page > pages
                    ? "This page has no drafts"
                    : "No drafts match your search"}
              </h3>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                Try another topic or clear your search. We do not fill gaps with invented articles.
              </p>
              <Button className="mt-5" variant="outline" onClick={reset}>
                View all drafts
              </Button>
            </div>
          )}
          {pages > 1 && (
            <nav
              aria-label="Article pages"
              className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6"
            >
              <Button
                variant="outline"
                disabled={search.page <= 1}
                onClick={() => void navigate({ search: { ...search, page: search.page - 1 } })}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {search.page} of {pages}
              </span>
              <Button
                variant="outline"
                disabled={search.page >= pages}
                onClick={() => void navigate({ search: { ...search, page: search.page + 1 } })}
              >
                Next
              </Button>
            </nav>
          )}
        </section>
        <p className="border-t border-border py-5 text-sm leading-6 text-muted-foreground">
          Educational guidance, not a promise of employment. Examples are labelled where fictional.
          Sources are identified in each article; the drafts still require editorial approval.
        </p>
      </div>
    </div>
  );
}
