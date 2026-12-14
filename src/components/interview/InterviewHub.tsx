import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  Braces,
  Code2,
  Database,
  MessagesSquare,
  Brain,
  ChartNoAxesCombined,
  Workflow,
  ClipboardList,
  Check,
} from "lucide-react";
import { hrQuestions, subjects, technicalQuestions } from "@/lib/interview/questions";
import { guides, roles, quizQuestions } from "@/lib/interview/learning";
import { Button } from "@/components/ui/button";

const card =
  "group block h-full rounded-xl border border-border bg-card p-6 transition-colors hover:border-primary/40 hover:bg-secondary/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";
const icons = {
  javascript: Code2,
  sql: Database,
  python: Braces,
  "software-developer": Code2,
  "data-analyst": ChartNoAxesCombined,
  "data-engineer": Workflow,
  "business-analyst": ClipboardList,
};

export function InterviewHub() {
  return (
    <div className="space-y-12 sm:space-y-16">
      <section className="grid gap-8 rounded-2xl border border-primary/15 bg-secondary/40 p-6 sm:p-10 lg:grid-cols-[1.5fr_1fr] lg:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Free interview preparation
          </p>
          <h1 className="mt-4 max-w-2xl text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
            Prepare with purpose.
            <br className="hidden sm:block" /> Explain with confidence.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground">
            Build stronger answers, revisit technical fundamentals and practise at your own pace. No
            login, recordings or AI evaluation.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link to="/interview-preparation/hr">
                Explore questions <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link to="/interview-preparation/mock-interview">Start a mock session</Link>
            </Button>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-background p-6">
          <h2 className="font-semibold">A simple practice rhythm</h2>
          <ol className="mt-5 space-y-5">
            {[
              "Choose a topic or role path",
              "Try an explanation before revealing the answer",
              "Review one improvement and try again",
            ].map((step, i) => (
              <li key={step} className="flex gap-3 text-sm leading-6">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary font-semibold text-foreground">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
          <p className="mt-6 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
            Curated learning material. Examples are not employer question leaks or guarantees of
            interview success.
          </p>
        </div>
      </section>
      <section aria-labelledby="start-title">
        <SectionTitle
          id="start-title"
          title="Start with the essentials"
          text="Useful practice for your next conversation."
        />
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <Link to="/interview-preparation/hr" className={card}>
            <MessagesSquare className="h-6 w-6 text-primary" aria-hidden="true" />
            <h3 className="mt-5 text-lg font-semibold">HR questions & example answers</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {hrQuestions.length} questions to help structure truthful, relevant answers.
            </p>
            <CardAction text="Explore HR questions" />
          </Link>
          <Link to="/interview-preparation/aptitude" className={card}>
            <Brain className="h-6 w-6 text-primary" aria-hidden="true" />
            <h3 className="mt-5 text-lg font-semibold">Aptitude & reasoning</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {quizQuestions.length} fixed-choice problems, with worked explanations.
            </p>
            <CardAction text="Try the practice quiz" />
          </Link>
          <Link to="/interview-preparation/mock-interview" className={card}>
            <BookOpen className="h-6 w-6 text-primary" aria-hidden="true" />
            <h3 className="mt-5 text-lg font-semibold">Self-guided mock interview</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Follow a role-based session and reflect using practical checklists.
            </p>
            <CardAction text="Choose a mock session" />
          </Link>
        </div>
      </section>
      <section id="technical" aria-labelledby="technical-title" className="scroll-mt-8">
        <SectionTitle
          id="technical-title"
          title="Strengthen your technical foundations"
          text="Concise explanations, useful examples and links to authoritative documentation."
        />
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {subjects.map((subject) => {
            const Icon = icons[subject.slug];
            return (
              <Link
                key={subject.slug}
                to="/interview-preparation/technical/$subject"
                params={{ subject: subject.slug }}
                className={card}
              >
                <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
                <h3 className="mt-5 text-lg font-semibold">{subject.name}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {subject.description}
                </p>
                <p className="mt-4 text-xs text-muted-foreground">
                  {technicalQuestions.filter((q) => q.topic === subject.slug).length} questions ·
                  Foundation to intermediate
                </p>
                <CardAction text="Review this subject" />
              </Link>
            );
          })}
        </div>
      </section>
      <section id="roles" aria-labelledby="roles-title" className="scroll-mt-8">
        <SectionTitle
          id="roles-title"
          title="Prepare for the work you want to do"
          text="Focused starting paths. Adapt them to the actual job description."
        />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {roles.map((role) => {
            const Icon = icons[role.slug];
            return (
              <Link
                key={role.slug}
                to="/interview-preparation/roles/$role"
                params={{ role: role.slug }}
                className={card}
              >
                <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
                <h3 className="mt-4 text-lg font-semibold">{role.name}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{role.description}</p>
                <ul className="mt-4 space-y-2">
                  {role.focus.map((focus) => (
                    <li key={focus} className="flex gap-2 text-sm text-muted-foreground">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      {focus}
                    </li>
                  ))}
                </ul>
                <CardAction text="Open the role path" />
              </Link>
            );
          })}
        </div>
      </section>
      <section id="guides" aria-labelledby="guides-title" className="scroll-mt-8">
        <SectionTitle
          id="guides-title"
          title="Make preparation a little more practical"
          text="Short guides for planning, explaining your work and interview-day readiness."
        />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {guides.map((guide) => (
            <Link
              key={guide.slug}
              to="/interview-preparation/guides/$slug"
              params={{ slug: guide.slug }}
              className={card}
            >
              <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" />
              <h3 className="mt-4 text-lg font-semibold">{guide.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{guide.description}</p>
              <CardAction text="Read the guide" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
function SectionTitle({ id, title, text }: { id: string; title: string; text: string }) {
  return (
    <div className="max-w-3xl">
      <h2 id={id} className="text-2xl font-semibold tracking-tight">
        {title}
      </h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
    </div>
  );
}
function CardAction({ text }: { text: string }) {
  return (
    <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary">
      {text}
      <ArrowRight
        className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transform-none"
        aria-hidden="true"
      />
    </span>
  );
}
