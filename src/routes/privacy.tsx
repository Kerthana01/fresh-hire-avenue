import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Career Alerts" },
      { name: "description", content: "How Career Alerts handles your data and protects your privacy." },
      { property: "og:title", content: "Privacy Policy — Career Alerts" },
      { property: "og:description", content: "How Career Alerts handles your data and protects your privacy." },
      { property: "og:url", content: "https://careeralerts.co.in/privacy" },
      { property: "og:image", content: "https://careeralerts.co.in/og-image.jpg" },
      { name: "twitter:title", content: "Privacy Policy — Career Alerts" },
      { name: "twitter:description", content: "How Career Alerts handles your data and protects your privacy." },
      { name: "twitter:image", content: "https://careeralerts.co.in/og-image.jpg" },
    ],
    links: [{ rel: "canonical", href: "https://careeralerts.co.in/privacy" }],
  }),
  component: () => (
    <div className="container mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-4xl font-bold tracking-tight">Privacy Policy</h1>
      <div className="prose prose-lg mt-6 max-w-none text-foreground/90">
        <p>We collect only the information you provide when you subscribe to our newsletter.</p>
        <p>We never sell or share your data with third parties. You may unsubscribe at any time.</p>
        <p>For questions, contact us via the contact page.</p>
        <h2>ATS Resume Checker</h2>
        <p>
          The free checker does not require an account. PDF and DOCX resumes are processed locally
          in your browser. Resume files and extracted content are not uploaded to Career Alerts
          servers, and no cloud OCR is used. Scanned documents may not produce readable text.
        </p>
        <p>
          Resume content, job descriptions and analysis results are held in application memory
          during use and are not intentionally persisted by the application. Clearing the analysis
          resets its inputs and results. Replacing or removing a file clears its extracted text and
          previous results; starting a new analysis replaces the previous results with a comparison
          of your current inputs.
        </p>
        <p>
          The checker document excludes advertising, analytics and third-party error reporting.
          Basic framework navigation metadata, such as scroll restoration information, may exist in
          Session Storage. This is separate from resume content and analysis results.
        </p>
        <p>
          Browser extensions, browser-managed information and compromised devices are outside the
          application&apos;s control. Use a trusted device and review extracted results carefully.
        </p>
      </div>
    </div>
  ),
});
