import { draft, p, list, table, example, warning, link, ref } from "../draft";

export default draft({
  id: "blog-weekly-search",
  slug: "genuine-off-campus-jobs-weekly-strategy",
  title: "How to Find Genuine Off-Campus Jobs: A Weekly Job Search Strategy",
  summary:
    "Build a repeatable search routine that prioritises verified vacancies, suitable applications and useful follow-up instead of application volume.",
  category: "job-search-strategies",
  tags: ["off-campus", "job search", "applications", "freshers", "verification"],
  featured: false,
  relatedIds: ["blog-fake-offers", "blog-resume-freshers", "blog-first-role"],
  sections: [
    {
      id: "define-your-search",
      heading: "Define a search you can actually maintain",
      blocks: [
        p(
          "Off-campus applications usually mean finding opportunities outside a college’s placement process. That gives you more sources to consider, but also more repeated posts, expired openings and uncertain claims. A useful weekly routine starts with your constraints: realistic role families, locations, working arrangements, graduation requirements and the time you can spend applying.",
        ),
        p(
          "Choose a small set of role titles that describe work you could discuss, not every fashionable title. Keep essential eligibility separate from preferences. If a company lists a required qualification or graduation year, do not assume that a forwarded message overrides its application page. Where the wording is unclear, ask through a verified channel.",
        ),
        list(
          "Create a short list of employers or sectors you want to understand.",
          "Search official company careers pages and credible discovery sources.",
          "Keep evidence links and dates, rather than relying on screenshots alone.",
        ),
      ],
    },
    {
      id: "weekly-routine",
      heading: "Separate discovery, verification and application",
      blocks: [
        table(
          "An adjustable weekly routine — not a hiring guarantee",
          ["Session", "Task", "Useful output"],
          [
            [
              "Start of the week",
              "Discover roles and remove duplicates",
              "A short list with original vacancy links",
            ],
            [
              "Next available session",
              "Verify company, eligibility and deadline",
              "Only suitable, currently accessible vacancies",
            ],
            [
              "Application sessions",
              "Adapt evidence and complete the actual form",
              "A record of what was submitted and when",
            ],
            [
              "End of the week",
              "Review follow-ups and learning gaps",
              "A manageable plan for the following week",
            ],
          ],
        ),
        p(
          "Adjust these sessions around classes, caregiving or paid work. The point is to avoid doing every task at once. Finding thirty links does not mean you have thirty suitable opportunities. Likewise, a week with few credible vacancies can still be productive if you improve a project explanation or resolve an eligibility question.",
        ),
      ],
    },
    {
      id: "verify-a-vacancy",
      heading: "Verify before you invest time",
      blocks: [
        list(
          "Find the employer’s website independently and compare the role or requisition details.",
          "Check whether the application link belongs to the employer or its identified recruitment provider.",
          "Compare the deadline and role details with the original source; do not invent a missing deadline.",
          "Treat a logo, job-board listing or recruiter profile as a starting point, not proof.",
        ),
        p(
          "National Career Service provides a government job-search channel and explicitly warns about impersonation. Its own registration, job application and interview-processing services are free. That statement does not authenticate every message using the NCS name, and being listed on a platform should not replace your own checks.",
        ),
        warning(
          "Do not pay for selection",
          "Requests for a registration payment, refundable security deposit or payment to release an offer are reasons to stop and verify. Optional career services are separate from an employer’s decision; they must not be presented as a condition of applying.",
        ),
      ],
    },
    {
      id: "keep-a-log",
      heading: "Use a small application log",
      blocks: [
        p(
          "A notebook or a file you control is enough. Record the employer, role, source URL, application date, resume version, current stage and next action. Avoid copying identity documents or passwords into a tracking sheet. Use factual stages such as Submitted or Interview invited; a message acknowledgement is not an offer.",
        ),
        example(
          "one useful log entry",
          "Employer: Example Systems, a fictional organisation. Role: Junior Analyst. Source checked: official vacancy page. Resume version: analyst-projects-v2. Next action: review the employer’s stated response instructions. The example is a logging format, not a real vacancy.",
        ),
        p(
          "If a reasonable follow-up channel exists, send a short message containing the role reference and application date. Respect instructions that say not to contact individual staff. Do not send repeated daily messages or treat silence as proof that someone has read your application.",
        ),
        link(
          "Find published opportunities",
          "/jobs",
          "Use listings for discovery, then confirm the current details on the employer’s application page.",
        ),
        link(
          "Prepare a factual application letter",
          "/tools/cover-letter-generator",
          "The free template-based builder helps structure your own information; review the letter before sending it.",
        ),
      ],
    },
  ],
  references: [
    ref(
      "ncs",
      "National Career Service and fraud warning",
      "Ministry of Labour & Employment, Government of India",
      "https://ncs.gov.in/",
      "Checked the official jobseeker navigation and NCS’s no-fee/impersonation warning. The weekly routine and sample log are original suggestions, not government requirements.",
    ),
  ],
});
