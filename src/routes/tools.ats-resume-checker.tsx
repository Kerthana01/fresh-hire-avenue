import { createFileRoute } from "@tanstack/react-router";
import { ResumeChecker } from "@/components/resume/ResumeChecker";
import { SITE_URL } from "@/lib/seo-schema";

export const Route = createFileRoute("/tools/ats-resume-checker")({
  head: () => ({
    meta: [
      { title: "Free ATS Resume Checker | Career Alerts" },
      {
        name: "description",
        content:
          "Check your resume against a job description for free. Discover missing keywords, estimate resume compatibility and get actionable improvement suggestions.",
      },
      {
        name: "robots",
        content:
          import.meta.env.PROD && import.meta.env.MODE === "production"
            ? "index, follow"
            : "noindex, nofollow",
      },
    ],
    links: [
      {
        rel: "canonical",
        href: `${SITE_URL}/tools/ats-resume-checker`,
      },
    ],
  }),
  component: ResumeCheckerPage,
});

function ResumeCheckerPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <header className="mb-8 max-w-3xl">
        <p className="text-sm font-semibold text-primary dark:text-foreground">
          Career Alerts · Career tools
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          Free ATS Resume Checker
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          Find out how closely your resume matches your target job and get actionable
          recommendations to improve it.
        </p>
        <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-primary dark:text-foreground">
          <li>Free to use</li>
          <li>No sign-up required</li>
          <li>Local browser processing</li>
        </ul>
      </header>
      <ResumeChecker />
    </div>
  );
}
