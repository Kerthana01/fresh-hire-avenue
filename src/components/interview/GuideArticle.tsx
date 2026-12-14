import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import type { Guide } from "@/lib/interview/model";
import { PageHeading } from "./LearningLayout";

export function GuideArticle({ guide }: { guide: Guide }) {
  return (
    <div className="space-y-8">
      <PageHeading
        title={guide.title}
        description={guide.description}
        eyebrow="Practical preparation guide"
      />
      <p className="text-xs text-muted-foreground">
        Reviewed <time dateTime={guide.reviewed}>{guide.reviewed}</time> · Original Career Alerts
        guidance
      </p>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <article className="min-w-0 space-y-9">
          {guide.sections.map((section, i) => (
            <section key={section.title} id={`section-${i}`} className="scroll-mt-8">
              <h2 className="text-xl font-semibold tracking-tight">{section.title}</h2>
              <div className="mt-4 space-y-4 text-base leading-8 text-muted-foreground">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
          <Button asChild variant="outline">
            <Link to="/interview-preparation/mock-interview">Put this into practice</Link>
          </Button>
        </article>
        <nav
          aria-label="On this page"
          className="self-start rounded-xl border border-border bg-card p-5 lg:sticky lg:top-6"
        >
          <p className="text-sm font-semibold">On this page</p>
          <ul className="mt-3 space-y-2">
            {guide.sections.map((section, i) => (
              <li key={section.title}>
                <a
                  href={`#section-${i}`}
                  className="inline-flex min-h-10 items-center text-sm leading-6 text-muted-foreground hover:text-primary"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
