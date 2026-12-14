import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { mockPrompts, roles } from "@/lib/interview/learning";
import type { SelfRating } from "@/lib/interview/model";
import { usePractice } from "./PracticeSession";

const ratings: { value: SelfRating; label: string }[] = [
  { value: "revisit", label: "I need to revisit this" },
  { value: "developing", label: "I have a starting point" },
  { value: "comfortable", label: "I can explain this clearly" },
];
export function MockInterview() {
  const [roleSlug, setRoleSlug] = useState(roles[0].slug);
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [finished, setFinished] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const { state, dispatch } = usePractice();
  const id = useId();
  const role = roles.find((r) => r.slug === roleSlug) ?? roles[0];
  const prompts = role.mockIds.flatMap((promptId) =>
    mockPrompts.filter((prompt) => prompt.id === promptId),
  );
  const prompt = prompts[index];
  useEffect(() => {
    if (started && !finished) heading.current?.focus();
  }, [started, finished, prompt.id]);
  const rated = prompts.filter((p) => Object.hasOwn(state.ratings, p.id));
  function move(nextIndex: number) {
    setIndex(nextIndex);
    setRevealed(false);
  }
  return (
    <section
      className="max-w-4xl rounded-xl border border-border bg-card p-5 sm:p-8"
      aria-label="Self-guided mock session"
    >
      <label htmlFor={`${id}-role`} className="mb-2 block text-sm font-medium">
        Choose your role path
      </label>
      <select
        id={`${id}-role`}
        value={roleSlug}
        onChange={(e) => {
          const selected = roles.find((r) => r.slug === e.target.value);
          if (selected) {
            setRoleSlug(selected.slug);
            setIndex(0);
            setStarted(false);
            setFinished(false);
            setRevealed(false);
          }
        }}
        className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-auto"
      >
        {roles.map((r) => (
          <option key={r.slug} value={r.slug}>
            {r.name}
          </option>
        ))}
      </select>
      {!started ? (
        <div className="mt-7 space-y-5">
          <h2 className="text-xl font-semibold">
            A thoughtful rehearsal, not an automated assessment
          </h2>
          <p className="max-w-2xl text-sm leading-7 text-muted-foreground">
            Work through {prompts.length} prompts. Think through an answer privately, or speak aloud
            without recording. Reveal a checklist, then choose your own reflection. There is no
            timer, microphone access or answer submission.
          </p>
          <Button
            onClick={() => {
              setStarted(true);
              setRevealed(false);
            }}
          >
            Start {role.name} session
          </Button>
        </div>
      ) : finished ? (
        <div className="mt-7 space-y-5" role="status">
          <h2 className="text-2xl font-semibold">Make the next attempt more focused</h2>
          <p className="text-sm leading-7 text-muted-foreground">
            You self-rated {rated.length} of {prompts.length} prompts in this role path. These are
            your reflections, not measured skill levels. Shared prompts retain their ratings across
            role paths during this visit.
          </p>
          <ul className="space-y-3">
            {prompts.map((p) => (
              <li key={p.id} className="rounded-lg border border-border p-4">
                <p className="text-sm font-medium">{p.prompt}</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {ratings.find((r) => r.value === state.ratings[p.id])?.label ??
                    "Not self-rated yet"}
                </p>
              </li>
            ))}
          </ul>
          <Button
            variant="outline"
            onClick={() => {
              setFinished(false);
              move(0);
            }}
          >
            Review prompts again
          </Button>
          <p className="text-xs text-muted-foreground">
            Use Reset all practice above to clear every reflection and start fresh.
          </p>
        </div>
      ) : (
        <div className="mt-7 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium uppercase tracking-wide text-primary">
              Prompt {index + 1} of {prompts.length}
            </p>
            <Progress
              aria-label={`Prompt ${index + 1} of ${prompts.length}`}
              value={((index + 1) / prompts.length) * 100}
            />
            <h2
              ref={heading}
              tabIndex={-1}
              className="text-xl font-semibold leading-8 focus:outline-none"
            >
              {prompt.prompt}
            </h2>
          </div>
          <p className="text-sm leading-7 text-muted-foreground">
            Pause and explain your approach before revealing the checklist. Use genuine examples and
            keep sensitive information private.
          </p>
          <Button
            variant="outline"
            aria-expanded={revealed}
            aria-controls={`${id}-checklist`}
            onClick={() => setRevealed((value) => !value)}
          >
            {revealed ? "Hide the checklist" : "Reveal the reflection checklist"}
          </Button>
          {revealed && (
            <div
              id={`${id}-checklist`}
              className="space-y-5 rounded-lg border border-primary/15 bg-secondary/40 p-5"
            >
              <ul className="list-disc space-y-2 pl-5 text-sm leading-6">
                {prompt.checklist.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <fieldset>
                <legend className="mb-3 text-sm font-semibold">
                  How do you feel about your explanation?
                </legend>
                <div className="space-y-3">
                  {ratings.map((rating) => (
                    <label
                      key={rating.value}
                      className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
                    >
                      <input
                        type="radio"
                        name={`${id}-${prompt.id}`}
                        checked={state.ratings[prompt.id] === rating.value}
                        onChange={() =>
                          dispatch({ type: "rate", id: prompt.id, rating: rating.value })
                        }
                        className="h-4 w-4 accent-primary"
                      />
                      {rating.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          )}
          <div className="flex flex-wrap justify-between gap-3 border-t border-border pt-5">
            <Button variant="outline" disabled={index === 0} onClick={() => move(index - 1)}>
              Previous prompt
            </Button>
            {index < prompts.length - 1 ? (
              <Button onClick={() => move(index + 1)}>Next prompt</Button>
            ) : (
              <Button onClick={() => setFinished(true)}>View my reflections</Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
