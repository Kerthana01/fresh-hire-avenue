import { Link, useRouterState } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { SessionProgress } from "./PracticeSession";

const nav = [
  { to: "/interview-preparation", label: "Overview" },
  { to: "/interview-preparation/hr", label: "HR questions" },
  { to: "/interview-preparation/aptitude", label: "Aptitude & reasoning" },
  { to: "/interview-preparation/mock-interview", label: "Mock interview" },
] as const;

export function LearningLayout({ children }: { children: ReactNode }) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname.replace(/\/$/, ""),
  });
  return (
    <div className="mx-auto max-w-7xl space-y-7 px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex min-h-10 items-center gap-2 text-sm text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Career Alerts
        </Link>
        <span className="rounded-full border border-primary/20 bg-secondary px-3 py-1 text-xs font-medium text-foreground">
          Free access · No account required
        </span>
      </div>
      <nav
        aria-label="Interview preparation"
        className="flex flex-wrap gap-2 border-b border-border pb-4"
      >
        {nav.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            aria-current={pathname === item.to ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${pathname === item.to ? "bg-primary text-primary-foreground" : "bg-muted/50 hover:bg-secondary"}`}
          >
            {item.label}
          </Link>
        ))}
        <Link
          to="/interview-preparation"
          hash="technical"
          className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium hover:bg-secondary"
        >
          Technical topics
        </Link>
        <Link
          to="/interview-preparation"
          hash="roles"
          className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium hover:bg-secondary"
        >
          Role paths
        </Link>
        <Link
          to="/interview-preparation"
          hash="guides"
          className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium hover:bg-secondary"
        >
          Guides
        </Link>
      </nav>
      <SessionProgress />
      {children}
      <p className="border-t border-border pt-6 text-xs leading-6 text-muted-foreground">
        Original educational practice, not a prediction of hiring outcomes. Questions are not
        presented as any employer&apos;s interview questions. Fixed-choice feedback and mock
        self-ratings are learning aids, not AI evaluation.
      </p>
    </div>
  );
}

export function PageHeading({
  title,
  description,
  eyebrow = "Interview preparation",
}: {
  title: string;
  description: string;
  eyebrow?: string;
}) {
  return (
    <header className="max-w-3xl">
      <nav aria-label="Breadcrumb" className="mb-5 text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link to="/" className="hover:text-primary">
              Home
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="h-3 w-3" />
          </li>
          <li>
            <Link to="/interview-preparation" className="hover:text-primary">
              Interview preparation
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="h-3 w-3" />
          </li>
          <li aria-current="page" className="text-foreground">
            {title}
          </li>
        </ol>
      </nav>
      <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
        <BookOpen className="h-4 w-4" aria-hidden="true" />
        {eyebrow}
      </p>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-4 text-base leading-7 text-muted-foreground">{description}</p>
    </header>
  );
}

export function LearningError() {
  return (
    <section role="alert" className="rounded-xl border border-border p-8">
      <h1 className="text-xl font-semibold">This preparation page could not be opened</h1>
      <p className="mt-3 text-muted-foreground">
        Refresh to start a fresh practice session, or return to the overview.
      </p>
      <a
        href="/interview-preparation"
        className="mt-5 inline-flex min-h-11 items-center font-semibold text-primary underline"
      >
        Open the preparation overview
      </a>
    </section>
  );
}

export function LearningNotFound() {
  return (
    <section className="rounded-xl border border-border p-8">
      <h1 className="text-2xl font-semibold">Preparation topic not found</h1>
      <p className="mt-3 text-muted-foreground">
        Choose one of the available topics in the overview.
      </p>
      <Link
        to="/interview-preparation"
        className="mt-5 inline-flex min-h-11 items-center font-semibold text-primary underline"
      >
        Browse available preparation
      </Link>
    </section>
  );
}
