import { createFileRoute, Link } from "@tanstack/react-router";
import { ScamWarning } from "@/components/ScamWarning";
import { CONTACT_EMAIL } from "@/lib/seo-schema";

export const Route = createFileRoute("/editorial-policy")({
  head: () => ({
    meta: [
      { title: "Editorial & Corrections Policy — Career Alerts" },
      {
        name: "description",
        content:
          "How Career Alerts sources and verifies job listings, and how to report an inaccurate, expired, or fraudulent posting.",
      },
      { property: "og:title", content: "Editorial & Corrections Policy — Career Alerts" },
      {
        property: "og:description",
        content:
          "How job listings are sourced and verified on Career Alerts, and how corrections and takedown requests are handled.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://careeralerts.co.in/editorial-policy" },
      { property: "og:image", content: "https://careeralerts.co.in/og-image.jpg" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Editorial & Corrections Policy — Career Alerts" },
      {
        name: "twitter:description",
        content:
          "How job listings are sourced and verified on Career Alerts, and how corrections are handled.",
      },
      { name: "twitter:image", content: "https://careeralerts.co.in/og-image.jpg" },
    ],
    links: [{ rel: "canonical", href: "https://careeralerts.co.in/editorial-policy" }],
  }),
  component: EditorialPolicyPage,
});

function EditorialPolicyPage() {
  return (
    <div className="container mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-4xl font-bold tracking-tight">Editorial &amp; Corrections Policy</h1>
      <p className="mt-4 text-lg text-muted-foreground">
        Career Alerts is run by one person, Kerthana. This page explains exactly where listings come
        from, what is checked before publishing, and how to get something fixed.
      </p>

      <div className="prose prose-lg mt-10 max-w-none text-foreground/90">
        <h2>How jobs are sourced</h2>
        <ul>
          <li>Company careers pages and official recruitment portals.</li>
          <li>Official hiring posts published by companies or their recruiters.</li>
          <li>Openings shared directly with us by recruiters or readers.</li>
        </ul>
        <p>
          Career Alerts does not sell jobs or charge for job applications, job alerts or existing
          free career tools. Optional professional services are separate from recruitment fees and
          never a condition of applying. They do not influence an employer&apos;s selection process.
          Commercial activation remains disabled; this preview accepts no payments or orders.
        </p>

        <h2>What is verified before publishing</h2>
        <ol>
          <li>
            The apply link opens and points to an official company or recruitment-platform page.
          </li>
          <li>The company and role exist on that official source.</li>
          <li>
            Role details are taken from the official posting. Unstated details are left blank or
            shown as &quot;Not disclosed&quot; instead of being estimated.
          </li>
          <li>Postings that ask candidates for any kind of fee are rejected.</li>
        </ol>
        <p>
          Career Alerts cannot independently audit an employer, guarantee that a role is still open
          at the moment you apply, or guarantee any outcome of your application. Treat every listing
          as a pointer to the official posting, and confirm details there.
        </p>

        <h2>Career resources and article drafts</h2>
        <p>
          Career Resources articles are currently unlisted development previews, not published
          guidance. Initial drafts are AI-assisted and require owner review. No author is assigned
          merely because Kerthana operates this website, and no expert review or professional
          qualification is implied. Confirmed author attribution and public activation require
          separate approval.
        </p>
        <p>
          Articles should offer original explanations, practical examples and clearly labelled
          fictional scenarios. Changing factual claims are checked against primary sources where
          possible. Each reference identifies its purpose and actual check date; a source check does
          not establish complete article review, endorsement or publication.
        </p>
        <p>
          Publication and substantive revision dates are recorded only when those events occur.
          Drafts have no invented publication date. We do not update dates merely to appear fresh,
          claim guaranteed hiring outcomes, or use an article count or word count as a promise of
          search rankings or AdSense approval. Existing interview guides retain their own URLs
          rather than being copied into the blog.
        </p>
        <p>
          To suggest an article correction, use the contact address below with the article URL, the
          statement in question and a relevant source. Do not send personal resumes, identity
          documents, passwords or financial credentials. If an approved article is later corrected,
          its meaningful revision should be recorded honestly.
        </p>
        <h2>Corrections and takedown requests</h2>
        <p>
          If a listing or article is inaccurate, outdated, duplicated, or should not be here, tell
          us and it will be corrected or removed. Email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> with:
        </p>
        <ul>
          <li>the link to the job or article page on Career Alerts,</li>
          <li>what is inaccurate, and</li>
          <li>the official source or link showing the correct information, if you have it.</li>
        </ul>
        <p>
          Employers and recruiters can use the same address to request an update or the removal of
          their posting. Corrections are handled personally, so please allow a little time for a
          reply.
        </p>

        <h2>Reporting a suspicious listing</h2>
        <p>
          Anything that asks candidates for money or personal financial details is treated as a
          priority report and taken down while it is checked. Report it to{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> or via the{" "}
          <Link to="/contact">contact page</Link>.
        </p>
      </div>

      <ScamWarning className="mt-10" />
    </div>
  );
}
