import type { ReactNode } from "react";
import type { JobArticleSection } from "@/lib/job-article";
import { sanitizeHtml } from "@/lib/sanitize-html";

/** Both the public article and the unsaved editor preview use this renderer. */
export function JobArticleSections({
  sections,
  idPrefix = "",
  afterDescription,
  afterSection,
}: {
  sections: JobArticleSection[];
  idPrefix?: string;
  afterDescription?: ReactNode;
  afterSection?: (section: JobArticleSection, index: number) => ReactNode;
}) {
  return sections.map((section, index) => (
    <div key={section.id} className="space-y-6">
      <section
        id={idPrefix + section.id}
        className="scroll-mt-36 rounded-xl border border-border bg-card p-5 sm:p-6"
      >
        <h2 className="mb-4 break-words text-xl font-semibold tracking-tight">{section.title}</h2>
        {section.richText ? (
          <div
            className="overflow-x-auto break-words text-sm leading-7 [&_a]:text-primary [&_a]:underline [&_h3]:mt-4 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_ul]:list-disc [&_ul]:pl-5"
            dangerouslySetInnerHTML={{
              // Section titles are H2; nested editor headings are H3 in the article.
              __html: sanitizeHtml(section.body).replace(/<(\/?)h[2-4]>/gi, "<$1h3>"),
            }}
          />
        ) : (
          <div className="whitespace-pre-wrap break-words text-sm leading-7 text-foreground">
            {section.body}
          </div>
        )}
      </section>
      {section.id === "job-description" && afterDescription}
      {afterSection?.(section, index)}
    </div>
  ));
}
