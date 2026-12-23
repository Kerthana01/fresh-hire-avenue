import { draft, p, list, example, note, link, ref } from "../draft";

export default draft({
  id: "blog-linkedin",
  slug: "linkedin-headline-and-about-section",
  title: "How to Write a Professional LinkedIn Headline and About Section",
  summary:
    "Explain your direction, evidence and interests in a profile that sounds professional without invented titles or achievements.",
  category: "linkedin-personal-branding",
  tags: ["LinkedIn", "headline", "About", "profile", "personal branding"],
  featured: false,
  relatedIds: ["blog-resume-freshers", "blog-weekly-search", "blog-fake-offers"],
  sections: [
    {
      id: "different-jobs",
      heading: "Give the headline and About section different jobs",
      blocks: [
        p(
          "Use your headline to introduce your professional direction and About to explain the evidence behind it. LinkedIn’s Help pages distinguish these fields: the headline appears below your name and in search results, while About is a place to describe your motivation and skills. Neither field needs to reproduce your entire resume.",
        ),
        p(
          "Start by answering three questions privately: what type of work interests me, what have I actually done, and what can I show? A fresher can use coursework, projects, volunteering or other genuine activities. An experienced applicant can describe relevant responsibilities without publishing confidential client names or results.",
        ),
        note(
          "No visibility guarantee",
          "A clearer profile can help people understand you. This article does not promise recruiter messages, search placement, a particular number of views or a job offer. Platform features and interfaces can change.",
        ),
      ],
    },
    {
      id: "headline",
      heading: "Write a headline around direction and evidence",
      blocks: [
        p(
          "Try a compact structure: current situation or honest role, relevant focus, and one piece of context. Use words you would be comfortable explaining in a conversation. A list of unrelated tools can hide your direction; a grand title unsupported by experience can mislead the reader.",
        ),
        example(
          "fresher headline",
          "‘Computer science graduate | Java and SQL coursework projects | Interested in junior backend roles.’ This describes a learning background and an interest. It does not claim professional backend experience or certification. Replace every detail with something true for you.",
        ),
        example(
          "career-change headline",
          "‘Operations coordinator moving towards data analysis | Excel reporting and SQL learning projects.’ Keeping the current role and the learning stage visible is more accurate than immediately adopting an experienced analyst title.",
        ),
        list(
          "Remove unsupported words such as expert, certified or award-winning.",
          "Keep target roles realistic; interest in a role is different from holding that role.",
          "Check the current LinkedIn editor for its actual field limits rather than relying on a copied limit from an old guide.",
        ),
      ],
    },
    {
      id: "about-section",
      heading: "Build a short, evidence-led About section",
      blocks: [
        p(
          "Use a few short paragraphs instead of a wall of keywords. First explain your current situation and interests. Next describe one or two real examples, including your contribution. Finish with the kind of work or conversation you are open to. There is no need to reveal your home address, identity numbers or personal financial information.",
        ),
        example(
          "About section",
          "‘I am a recent commerce graduate interested in entry-level reporting work. In a college exercise, I organised a small sales dataset in Excel, checked missing entries and prepared a simple monthly summary. I am learning SQL to explain the same results using queries. I would like to understand how reporting teams check data quality and communicate findings.’ The person and activity are fictional. Do not copy the qualifications as your own.",
        ),
        p(
          "If you cannot name a measured improvement, do not invent a percentage. Describe an observable outcome, such as a completed report, a tested feature or a process you documented. Explain group work accurately: ‘contributed to’ may be more truthful than ‘led’ when you did not lead.",
        ),
      ],
    },
    {
      id: "review-and-update",
      heading: "Check consistency before publishing",
      blocks: [
        list(
          "Compare dates, qualification names and roles with your resume.",
          "Read the profile aloud and replace phrases you would never use naturally.",
          "Open portfolio links and check that shared work is yours to publish.",
          "Review the platform’s privacy and visibility settings before adding contact details.",
          "Update wording when your evidence changes; do not change dates merely to look active.",
        ),
        p(
          "Use LinkedIn’s current Help instructions if the editing interface differs from a screenshot. Never share your password or OTP with someone offering profile optimisation; writing feedback does not require access to your account.",
        ),
        link(
          "Review your resume evidence",
          "/tools/ats-resume-checker",
          "Use the private checker to inspect your resume wording; its estimate does not measure LinkedIn visibility.",
        ),
      ],
    },
  ],
  references: [
    ref(
      "linkedin-headline",
      "Edit Your Headline",
      "LinkedIn Help",
      "https://www.linkedin.com/help/linkedin/answer/a542926/editing-your-headline?lang=en",
      "Checked the purpose of the headline and LinkedIn’s own editing guidance. No character-limit or ranking claims are made.",
    ),
    ref(
      "linkedin-about",
      "Edit the About section on your profile",
      "LinkedIn Help",
      "https://www.linkedin.com/help/linkedin/answer/a553140",
      "Checked the purpose of About and its distinction from the headline. Sample wording is original fictional material.",
    ),
  ],
});
