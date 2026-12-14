import { useId, useState } from "react";
import { Search } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { filterQuestions, type Question } from "@/lib/interview/model";
import { sources } from "@/lib/interview/questions";
import { usePractice } from "./PracticeSession";

export function QuestionCollection({
  questions,
  label,
}: {
  questions: readonly Question[];
  label: string;
}) {
  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState("all");
  const [expanded, setExpanded] = useState<string[]>([]);
  const { state, dispatch } = usePractice();
  const id = useId();
  const matches = filterQuestions(questions, query, difficulty);
  return (
    <section aria-label={label} className="space-y-5">
      <div className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_auto_auto] sm:items-end sm:p-5">
        <div>
          <label htmlFor={`${id}-search`} className="mb-2 block text-sm font-medium">
            Search these questions
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={`${id}-search`}
              type="search"
              value={query}
              maxLength={120}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Try joins, feedback or debugging"
              className="pl-9"
            />
          </div>
        </div>
        <div>
          <label htmlFor={`${id}-level`} className="mb-2 block text-sm font-medium">
            Level
          </label>
          <select
            id={`${id}-level`}
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <option value="all">All levels</option>
            <option>Foundation</option>
            <option>Intermediate</option>
          </select>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            setQuery("");
            setDifficulty("all");
          }}
        >
          Clear filters
        </Button>
      </div>
      <p className="text-sm text-muted-foreground" role="status">
        {matches.length} of {questions.length} questions
      </p>
      {matches.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <h2 className="font-semibold">No matching questions</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Try a shorter search or clear the level filter.
          </p>
        </div>
      ) : (
        <Accordion
          type="multiple"
          value={expanded}
          onValueChange={setExpanded}
          className="space-y-3"
        >
          {matches.map((question) => (
            <AccordionItem
              key={question.id}
              value={question.id}
              className="rounded-xl border border-border bg-card px-5 sm:px-6"
            >
              <AccordionTrigger className="gap-4 py-5 text-base font-semibold">
                <span>
                  <span className="mb-2 block text-xs font-normal text-muted-foreground">
                    {question.difficulty} ·{" "}
                    {question.topic === "hr"
                      ? "HR · Example answer"
                      : question.topic === "roles"
                        ? "Role discussion"
                        : question.topic}
                  </span>
                  {question.prompt}
                </span>
              </AccordionTrigger>
              <AccordionContent
                forceMount
                hidden={!expanded.includes(question.id)}
                className="space-y-4 text-sm leading-7 text-muted-foreground"
              >
                {question.answer.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {question.code && (
                  <pre className="overflow-x-auto rounded-lg border border-border bg-muted/50 p-4 text-sm text-foreground">
                    <code>{question.code}</code>
                  </pre>
                )}
                <p className="rounded-lg border border-primary/15 bg-secondary/50 p-4 text-foreground">
                  <strong>Remember: </strong>
                  {question.takeaway}
                </p>
                {question.sourceIds.length > 0 && (
                  <ul aria-label="Technical references" className="space-y-1">
                    {question.sourceIds.map((sourceId) => (
                      <li key={sourceId}>
                        <a
                          href={sources[sourceId].url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary underline underline-offset-4"
                        >
                          {sources[sourceId].title}
                          <span className="sr-only"> (opens a new tab)</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 text-foreground">
                    <input
                      type="checkbox"
                      checked={state.reviewed.includes(question.id)}
                      onChange={(e) =>
                        dispatch({ type: "review", id: question.id, checked: e.target.checked })
                      }
                      className="h-4 w-4 accent-primary"
                    />
                    Mark as reviewed
                  </label>
                  <p className="text-xs">
                    Reviewed <time dateTime={question.reviewed}>{question.reviewed}</time> ·{" "}
                    {question.id}
                  </p>
                </div>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}
    </section>
  );
}
