import { useEffect, useId, useRef, useState } from "react";
import { CheckCircle2, CircleHelp, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { quizQuestions } from "@/lib/interview/learning";
import { quizSummary } from "@/lib/interview/model";
import { usePractice } from "./PracticeSession";

export function QuizPractice() {
  const { state, dispatch } = usePractice();
  const [topic, setTopic] = useState("all");
  const [index, setIndex] = useState(0);
  const [choices, setChoices] = useState<Record<string, number>>({});
  const id = useId();
  const questions = quizQuestions.filter((q) => topic === "all" || q.topic === topic);
  const question = questions[index];
  const legend = useRef<HTMLLegendElement>(null);
  const previousQuestion = useRef(question.id);
  useEffect(() => {
    if (previousQuestion.current !== question.id) legend.current?.focus();
    previousQuestion.current = question.id;
  }, [question.id]);
  const summary = quizSummary(questions, state.answers);
  const submitted = Object.hasOwn(state.answers, question.id);
  const selected = submitted ? state.answers[question.id] : choices[question.id];
  function reset() {
    dispatch({ type: "reset-quiz" });
    setChoices({});
    setIndex(0);
  }
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <section
        aria-label="Practice quiz"
        className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-7"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <label htmlFor={`${id}-topic`} className="mb-2 block text-sm font-medium">
              Practice topic
            </label>
            <select
              id={`${id}-topic`}
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                setIndex(0);
              }}
              className="min-h-11 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="all">All questions</option>
              <option>Numerical</option>
              <option>Logical</option>
            </select>
          </div>
          <p className="text-sm text-muted-foreground">
            Question {index + 1} of {questions.length}
          </p>
        </div>
        <fieldset key={question.id} className="mt-7">
          <legend
            ref={legend}
            tabIndex={-1}
            className="w-full text-lg font-semibold leading-8 focus:outline-none"
          >
            {question.prompt}
          </legend>
          <p className="mb-4 mt-3 text-xs text-muted-foreground">
            {question.topic} · Choose one answer, then check it.
          </p>
          <div className="space-y-3">
            {question.options.map((option, optionIndex) => (
              <label
                key={option}
                className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border p-4 text-sm leading-6 ${selected === optionIndex ? "border-primary bg-secondary/50" : "border-border"} ${submitted ? "cursor-default" : "hover:border-primary/40"}`}
              >
                <input
                  type="radio"
                  name={`${id}-${question.id}`}
                  value={optionIndex}
                  checked={selected === optionIndex}
                  disabled={submitted}
                  onChange={() =>
                    setChoices((current) => ({ ...current, [question.id]: optionIndex }))
                  }
                  className="mt-1 h-4 w-4 shrink-0 accent-primary"
                />
                <span>{option}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Button
          className="mt-5"
          disabled={selected === undefined || submitted}
          onClick={() => {
            if (selected !== undefined)
              dispatch({ type: "answer", id: question.id, option: selected });
          }}
        >
          {submitted ? "Answer checked" : "Check answer"}
        </Button>
        {submitted && (
          <div
            role="status"
            className="mt-5 rounded-lg border border-primary/20 bg-secondary/40 p-5"
          >
            <p className="flex items-center gap-2 font-semibold">
              {selected === question.correct ? (
                <CheckCircle2 className="h-5 w-5 text-primary" aria-hidden="true" />
              ) : (
                <CircleHelp className="h-5 w-5 text-primary" aria-hidden="true" />
              )}
              {selected === question.correct ? "Correct" : "Not quite — review the reasoning"}
            </p>
            <p className="mt-3 text-sm font-medium">
              Correct answer: {question.options[question.correct]}
            </p>
            <p className="mt-2 text-sm leading-7 text-muted-foreground">{question.explanation}</p>
          </div>
        )}
        <div className="mt-7 flex flex-wrap justify-between gap-3 border-t border-border pt-5">
          <Button
            variant="outline"
            disabled={index === 0}
            onClick={() => setIndex((value) => value - 1)}
          >
            Previous question
          </Button>
          <Button
            variant="outline"
            disabled={index === questions.length - 1}
            onClick={() => setIndex((value) => value + 1)}
          >
            Next question
          </Button>
        </div>
        <p className="mt-5 text-xs text-muted-foreground">
          Reviewed <time dateTime={question.reviewed}>{question.reviewed}</time> · {question.id}
        </p>
      </section>
      <aside
        aria-label="Quiz progress"
        className="space-y-5 rounded-xl border border-border bg-card p-5 sm:p-6 lg:sticky lg:top-6"
      >
        <h2 className="font-semibold">Your practice, explained</h2>
        <p className="text-3xl font-bold tracking-tight">
          {summary.correct}
          <span className="text-base font-normal text-muted-foreground">
            {" "}
            / {summary.attempted} checked
          </span>
        </p>
        <p className="text-sm leading-6 text-muted-foreground">
          {summary.percentage === null
            ? "Check an answer to see your accuracy."
            : `${summary.percentage}% accuracy on checked answers. ${summary.total - summary.attempted} unanswered.`}
        </p>
        <Progress
          aria-label={`${summary.attempted} of ${summary.total} answers checked`}
          value={summary.total ? (summary.attempted / summary.total) * 100 : 0}
        />
        {summary.complete && (
          <p role="status" className="rounded-lg bg-secondary p-3 text-sm font-medium">
            Practice set complete. Review the explanations, then reset when you want another
            attempt.
          </p>
        )}
        <div aria-label="Jump to a question" className="flex flex-wrap gap-2">
          {questions.map((q, i) => (
            <button
              key={q.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-current={i === index ? "step" : undefined}
              aria-label={`Question ${i + 1}${Object.hasOwn(state.answers, q.id) ? ", checked" : ", unanswered"}`}
              className={`flex h-10 w-10 items-center justify-center rounded-md border text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${i === index ? "border-primary bg-primary text-primary-foreground" : Object.hasOwn(state.answers, q.id) ? "border-primary/30 bg-secondary" : "border-border"}`}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <Button variant="outline" className="w-full" onClick={reset}>
          <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />
          Reset all quiz answers
        </Button>
        <p className="text-xs leading-5 text-muted-foreground">
          No negative marking. One point per correct answer; wrong or skipped questions earn no
          points. Accuracy uses checked answers only. This is a learning score, not an employer
          assessment.
        </p>
      </aside>
    </div>
  );
}
