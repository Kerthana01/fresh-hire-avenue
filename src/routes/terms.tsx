import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms & Conditions — Career Alerts" },
      { name: "description", content: "Terms of use for Career Alerts." },
      { property: "og:title", content: "Terms & Conditions — Career Alerts" },
      {
        property: "og:description",
        content: "Terms of use for the Career Alerts job updates portal.",
      },
      { property: "og:url", content: "https://careeralerts.co.in/terms" },
      { property: "og:image", content: "https://careeralerts.co.in/og-image.jpg" },
      { name: "twitter:title", content: "Terms & Conditions — Career Alerts" },
      {
        name: "twitter:description",
        content: "Terms of use for the Career Alerts job updates portal.",
      },
      { name: "twitter:image", content: "https://careeralerts.co.in/og-image.jpg" },
    ],
    links: [{ rel: "canonical", href: "https://careeralerts.co.in/terms" }],
  }),
  component: () => (
    <div className="container mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-4xl font-bold tracking-tight">Terms & Conditions</h1>
      <div className="prose prose-lg mt-6 max-w-none text-foreground/90">
        <p>
          By using Career Alerts, you agree to use the information for personal, non-commercial
          purposes.
        </p>
        <p>
          All job listings are published in good faith; we are not responsible for hiring decisions
          made by third-party companies.
        </p>
        <h2>ATS Resume Checker</h2>
        <p>
          Scores are estimated resume-job compatibility indicators generated using deterministic
          rules. The checker does not reproduce every employer&apos;s applicant tracking system and
          does not guarantee an interview, selection or employment.
        </p>
        <p>
          Review recommendations for accuracy and relevance before changing your resume. Keyword
          presence does not establish proficiency. Never add false skills, qualifications or
          experience to improve a score.
        </p>
        <p>
          Document extraction may be imperfect for complex layouts and scanned PDFs. Check the
          original document when interpreting results; unreadable documents may not be analyzable.
        </p>
        <h2>Free Cover Letter Builder</h2>
        <p>
          The builder generates cover letters using deterministic templates, not external AI
          processing. Review and edit your letter for accuracy, relevance and tone before applying.
          You are responsible for providing accurate qualifications and experience; do not include
          invented or misleading claims.
        </p>
        <p>
          Generated letters do not guarantee interviews or employment. The builder is not an
          employer or recruitment service and does not make hiring decisions or submit applications
          on your behalf.
        </p>
        <h2>Free Interview Preparation</h2>
        <p>
          Questions, examples and guides are provided for educational purposes. Sample HR answers
          are fictional illustrations of answer structure, not qualifications or experiences you
          should present as your own. Adapt your preparation to the actual role and use truthful
          information.
        </p>
        <p>
          Quiz feedback uses fixed correct answers and deterministic scoring. Mock interviews are
          self-guided reflections, not AI-powered evaluations or measured assessments of
          proficiency. Practice progress is temporary and refreshing the page clears it.
        </p>
        <p>
          Content is not presented as any employer&apos;s actual interview questions. Preparation
          and practice scores do not guarantee interviews, selection or employment. Technical
          examples may depend on the language or database version identified in the material;
          consult the linked documentation when applying them.
        </p>
      </div>
    </div>
  ),
});
