import { createFileRoute } from "@tanstack/react-router";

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
          We handle email update registrations, account information and optional career features as
          described below. Registration saves your interest only; automated newsletter delivery is
          not configured. Contact us to request removal of your registered email address.
        </p>
        <p>For questions, contact us via the contact page.</p>
        <h2>Contact enquiries</h2>
        <p>
          The contact page displays our approved public Gmail address. Email links open your own
          email application. Drafts remain in browser memory unless you explicitly copy or submit
          them; clearing a draft does not erase your clipboard, browser autofill or a message
          already sent.
        </p>
        <p>
          Where direct sending is enabled, pressing Send Message transmits your enquiry type, name,
          reply email, optional subject and message through our server to Formspree. Formspree
          processes and stores the enquiry and requests an email notification to the Career Alerts
          inbox, subject to its spam checks and service limits. Provider acceptance does not prove
          Gmail inbox delivery or that a person has read your message. No automatic newsletter
          subscription or document upload is included.
        </p>
        <p>
          Contact messages are not intentionally logged, added to analytics or stored in persistent
          application browser storage. Formspree and the receiving email service maintain their own
          copies; clearing the website form does not delete those copies. Contact us to request
          review or deletion, subject to applicable retention requirements. Direct contact delivery
          remains disabled in production pending separate release approval.
        </p>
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
        <h2>Professional Career Services are temporarily unavailable</h2>
        <p>
          Professional Career Services are temporarily deactivated. Service enquiries, checkout, My
          Orders, new service requests, payments and document uploads are unavailable through this
          feature. The disabled service interface does not collect new customer requirements or
          documents.
        </p>
        <p>
          Deactivation does not delete any existing development service records or protected audit
          history. Those records remain subject to their existing access controls. No automatic
          deletion, retention deadline or new use of that information is promised or introduced by
          this change. Existing account and free career-tool privacy protections remain unchanged.
        </p>
        <p>
          Do not send resumes, passwords, OTPs, banking details or LinkedIn credentials to arrange
          an unavailable service. Any future service activation and secure document-handling process
          require separate approval and accurate updated disclosures.
        </p>
      </div>
    </div>
  ),
});
