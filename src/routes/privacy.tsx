import { createFileRoute, Link } from "@tanstack/react-router";
import { localServiceNavigationAllowed } from "@/lib/services/release";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Career Alerts" },
      {
        name: "description",
        content: "How Career Alerts handles your data and protects your privacy.",
      },
      { property: "og:title", content: "Privacy Policy — Career Alerts" },
      {
        property: "og:description",
        content: "How Career Alerts handles your data and protects your privacy.",
      },
      { property: "og:url", content: "https://careeralerts.co.in/privacy" },
      { property: "og:image", content: "https://careeralerts.co.in/og-image.jpg" },
      { name: "twitter:title", content: "Privacy Policy — Career Alerts" },
      {
        name: "twitter:description",
        content: "How Career Alerts handles your data and protects your privacy.",
      },
      { name: "twitter:image", content: "https://careeralerts.co.in/og-image.jpg" },
    ],
    links: [{ rel: "canonical", href: "https://careeralerts.co.in/privacy" }],
  }),
  component: () => (
    <div className="container mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-4xl font-bold tracking-tight">Privacy Policy</h1>
      <div className="prose prose-lg mt-6 max-w-none text-foreground/90">
        <p>
          We handle newsletter subscriptions, account information and optional career features as
          described below. You may unsubscribe from the newsletter at any time.
        </p>
        <p>For questions, contact us via the contact page.</p>
        <h2>Advertising, analytics and local previews</h2>
        <p>
          Live advertising, website analytics and optional third-party error reporting are disabled
          in this implementation. Local development may show clearly labelled, non-interactive
          advertisement layout previews. These previews do not contact advertising providers, create
          advertising cookies, or generate advertising impressions or clicks.
        </p>
        <p>
          No advertising consent platform is integrated, and no advertising consent is assumed or
          stored. Future advertising requires separate approval, verified account configuration,
          appropriate consent controls and updated disclosures about the providers, data, cookies
          and choices actually involved. The current previews do not represent live ads or an
          approved advertising account.
        </p>
        <p>
          Advertising is excluded from private career tools, the dashboard, authentication and
          administration, interview practice, career services and enquiries, legal pages and
          unapproved or empty pages. Homepage newsletter and interview practice isolation remain
          prerequisites before those documents could carry live advertising. Existing protections
          for personal tool inputs remain unchanged.
        </p>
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
        <h2>Free Cover Letter Builder</h2>
        <p>
          No account is required. Candidate information and cover letters are processed locally in
          your browser using deterministic templates, without external AI processing. Personal
          inputs and generated letters are held in application memory during use and are not
          intentionally stored or transmitted by the application.
        </p>
        <p>
          The builder document excludes advertising, analytics and third-party error reporting.
          Basic framework scroll-restoration metadata may exist in Session Storage; it does not
          contain your candidate information or letters.
        </p>
        <p>
          Start New clears the application&apos;s input and draft state. Downloaded files, saved or
          printed documents and operating-system clipboard contents remain outside application reset
          control. Delete or clear those copies yourself when necessary.
        </p>
        <p>
          Browser extensions, browser-managed information and device security are outside the
          application&apos;s control. Use a trusted device and review your letter before sharing it.
        </p>
        <h2>Free Interview Preparation</h2>
        <p>
          No account is required. Reviewed-question markers, fixed-choice quiz responses and mock
          interview self-ratings are kept temporarily in browser memory while you use the
          preparation section. Refreshing the page or choosing Reset all practice clears this
          progress. It is not saved to an account or intentionally persisted in Local Storage,
          Session Storage or IndexedDB.
        </p>
        <p>
          We do not collect personal interview answers or audio/video recordings. Mock interviews
          are self-guided, not AI-powered evaluations. The practice feature does not intentionally
          transmit or log your practice responses, self-ratings or progress.
        </p>
        <p>
          Interview preparation uses the ordinary website layout. Normal website and framework
          activity is separate from practice progress. Existing protections for the isolated ATS
          Resume Checker and Free Cover Letter Builder remain unchanged.
        </p>
        <h2>Optional Professional Career Services</h2>
        <p>
          Website-based document uploads, payments and bookings remain disabled. The local email
          enquiry preview has no personal enquiry form; it opens your email application with only
          the chosen service name. If you send an email, external email providers handle its
          delivery and the information you include.
        </p>
        <p>
          Only information necessary to deliver an agreed service should be collected through an
          approved secure process. Never provide passwords, OTPs, banking credentials or LinkedIn
          account credentials. Customer documents and portfolio information must not be published
          without authorization.
        </p>
        <p>
          Customer information is not sold or used for unrelated marketing without appropriate
          consent. The approved proposed working-document retention target is 30 days after
          completion, subject to legal retention requirements and disclosed backup practices. No
          automated deletion or retention enforcement has been implemented; backup practices and
          secure document handling remain pre-launch requirements.
        </p>
        <p>
          Commercial activation remains disabled. The privacy boundaries for existing free career
          tools remain unchanged.
        </p>
        {localServiceNavigationAllowed(import.meta.env) && (
          <p>
            <Link to="/career-services/policies" className="text-primary underline">
              Read the development service-policy preview
            </Link>
            .
          </p>
        )}
      </div>
    </div>
  ),
});
