import { createFileRoute } from "@tanstack/react-router";
import { CoverLetterGenerator } from "@/components/cover-letter/CoverLetterGenerator";
import { SITE_URL } from "@/lib/seo-schema";

export const Route = createFileRoute("/tools/cover-letter-generator")({
  head: () => ({
    meta: [
      { title: "Free Cover Letter Builder | Career Alerts" },
      {
        name: "description",
        content:
          "Create a professional cover letter for free. Personalize your letter for any job, edit your draft and download it as a Word document or save it as PDF.",
      },
      {
        name: "robots",
        content:
          import.meta.env.PROD && import.meta.env.MODE === "production"
            ? "index, follow"
            : "noindex, nofollow",
      },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/tools/cover-letter-generator` }],
  }),
  component: CoverLetterPage,
});
function CoverLetterPage() {
  return (
    <div data-cover-letter-page className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div data-cover-letter-ui className="mb-8 max-w-3xl">
        <p className="text-sm font-semibold text-primary dark:text-foreground">
          Career Alerts · Career tools
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          Free Cover Letter Builder
        </h1>
        <p className="mt-4 text-base leading-7 text-muted-foreground">
          Create a personalized cover letter for your next job application.
        </p>
        <p className="mt-4 inline-block rounded-full bg-secondary px-3 py-1.5 text-sm font-medium text-secondary-foreground">
          Template-based — no AI or external processing.
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          Free · No account required · Your information stays in this document
        </p>
      </div>
      <CoverLetterGenerator />
    </div>
  );
}
