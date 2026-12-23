import type { ArticleBlock } from "@/lib/blog/model";
import { safeContentLink } from "@/lib/blog/model";
import { ArrowUpRight } from "lucide-react";

export function ArticleBody({
  blocks,
  sectionId,
}: {
  blocks: readonly ArticleBlock[];
  sectionId: string;
}) {
  return (
    <div className="mt-5 space-y-6 text-base leading-8 text-foreground/85">
      {blocks.map((block, index) => {
        const key = sectionId + "-" + index;
        switch (block.type) {
          case "paragraph":
            return <p key={key}>{block.text}</p>;
          case "list": {
            const items = block.items.map((item, i) => (
              <li key={i} className="pl-1">
                {item}
              </li>
            ));
            return block.ordered ? (
              <ol
                key={key}
                className="list-decimal space-y-3 pl-6 marker:font-semibold marker:text-primary"
              >
                {items}
              </ol>
            ) : (
              <ul key={key} className="list-disc space-y-3 pl-6 marker:text-primary">
                {items}
              </ul>
            );
          }
          case "callout":
            return (
              <aside
                key={key}
                className={`rounded-xl border p-5 ${block.tone === "warning" ? "border-amber-300/60 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100" : "border-primary/15 bg-secondary/40"}`}
              >
                <h3 className="text-base font-semibold leading-7">{block.title}</h3>
                <p className="mt-2 text-sm leading-7">{block.text}</p>
              </aside>
            );
          case "table":
            return (
              <div
                key={key}
                role="region"
                aria-labelledby={key + "-caption"}
                tabIndex={0}
                className="max-w-full overflow-x-auto rounded-xl border border-border focus-visible:outline-2 focus-visible:outline-primary"
              >
                <table className="w-full min-w-[32rem] border-collapse text-left text-sm leading-6">
                  <caption
                    id={key + "-caption"}
                    className="px-4 py-4 text-left font-semibold text-foreground"
                  >
                    {block.caption}
                  </caption>
                  <thead className="bg-secondary/50">
                    <tr>
                      {block.columns.map((column, i) => (
                        <th
                          key={i}
                          scope="col"
                          className="border-y border-border px-4 py-3 font-semibold"
                        >
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, i) => (
                      <tr key={i} className="border-b border-border last:border-0">
                        {row.map((cell, j) => (
                          <td key={j} className="px-4 py-4 align-top">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "code":
            return (
              <figure key={key} className="min-w-0">
                <figcaption className="mb-2 text-sm font-medium">{block.caption}</figcaption>
                <pre className="max-w-full overflow-x-auto rounded-xl border border-border bg-muted p-5 text-sm leading-7">
                  <code>{block.text}</code>
                </pre>
              </figure>
            );
          case "link":
            return safeContentLink(block.href) ? (
              <div key={key} className="rounded-xl border border-border p-5">
                <a
                  href={block.href}
                  {...(block.href.startsWith("https:")
                    ? { target: "_blank", rel: "noopener noreferrer" }
                    : {})}
                  className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {block.label}
                  <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{block.description}</p>
              </div>
            ) : (
              <p key={key}>{block.label}</p>
            );
        }
      })}
    </div>
  );
}
