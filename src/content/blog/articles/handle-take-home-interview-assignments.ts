import { draft, p, list, example, warning, link, ref } from "../draft";

export default draft({
  id: "blog-take-home",
  slug: "handle-take-home-interview-assignments",
  title: "How to Handle Take-Home Interview Assignments",
  summary:
    "Clarify the task, protect confidential information and submit a well-explained piece of work without overstating what you completed.",
  category: "interview-preparation",
  tags: ["take-home", "assignments", "interviews", "scope", "security"],
  featured: false,
  relatedIds: ["blog-fake-offers", "blog-first-role", "blog-resume-freshers"],
  sections: [
    {
      id: "clarify-the-brief",
      heading: "Ask what the exercise is meant to assess",
      blocks: [
        p(
          "A take-home task can reveal how you work through a problem, but an unclear brief can consume much more time than expected. Before starting, establish the deliverable, expected effort, deadline, evaluation criteria and submission channel. There is no universal acceptable duration: decide what fits your circumstances and ask the recruiter to clarify the intended scope.",
        ),
        example(
          "a scope question",
          "‘Thank you for the exercise. Could you confirm the expected time budget and whether you would prefer a working core flow with documented limitations or broader feature coverage? I can submit the agreed scope by Thursday evening.’ This is a fictional message; do not promise a deadline you cannot meet.",
        ),
        list(
          "Confirm permitted libraries, datasets, references and assistance, including any AI-use policy.",
          "Ask whether sample data is synthetic or approved for candidate use.",
          "Clarify whether you should publish a repository or share it privately, and who will have access.",
        ),
      ],
    },
    {
      id: "assess-the-request",
      heading: "Decide whether the request is proportionate",
      blocks: [
        p(
          "Look for a contained assessment problem rather than an open-ended request to deliver a live business project. If the exercise appears to involve a real client, production credentials or commercially usable work, ask about boundaries, ownership and whether an alternative assessment is possible. These are questions to resolve, not a legal determination that every unpaid task is unlawful.",
        ),
        p(
          "You can explain your available time and propose a smaller demonstration. If an employer declines, decide whether continuing is worthwhile for you. A promised offer after an assignment is still not a confirmed appointment. Do not pay for access to an assessment or install remote-control software merely because an unverified message requests it.",
        ),
        warning(
          "Treat unfamiliar files as untrusted",
          "Do not run an unknown executable, script or project on a device containing private work without understanding its origin and instructions. Do not disable security controls to make an assignment run. Verify the sender and ask for a safer alternative if something appears wrong.",
        ),
      ],
    },
    {
      id: "deliver-a-core-solution",
      heading: "Make a clear, bounded submission",
      blocks: [
        p(
          "Start with a short plan: inputs, assumptions, smallest useful solution and checks. Complete the core task before adding optional polish. For a data exercise, identify the row meaning and missing values; for a web exercise, explain the main user flow and error cases. Keep a note of work you deliberately left out.",
        ),
        list(
          "Include a README describing what works, how to run it and the environment you used.",
          "Explain important choices and trade-offs in your own words.",
          "State tests you actually ran, including a boundary or failure case where relevant.",
          "List known limitations and unfinished items without disguising them as completed features.",
        ),
        example(
          "a limitation statement",
          "‘The example uses an in-memory dataset and validates the required fields. Authentication and persistent storage are outside this demonstration. I tested the normal path and an empty dataset; I have not tested concurrent users.’ This describes a fictional exercise, not a claim about your submission.",
        ),
      ],
    },
    {
      id: "protect-your-work",
      heading: "Check the files before sharing",
      blocks: [
        p(
          "Inspect the repository and any exported document for access keys, personal records, confidential employer material and sample data that was not approved for sharing. A private repository is not a reason to include secrets. Do not upload material from a current or former employer to prove your abilities.",
        ),
        p(
          "GitHub’s security documentation explains that removing a secret from the latest file is not enough to remove it from history, and that an exposed credential should first be revoked or rotated. If something sensitive has been included, stop sharing and follow the relevant owner’s incident process rather than pretending deletion fixes every copy.",
        ),
        p(
          "After submitting, keep the agreed brief and your own permitted copy. Use the discussion to explain your decisions and what you would improve next. Do not present copied or assisted work as something you completed independently.",
        ),
        link(
          "Practise explaining your technical reasoning",
          "/interview-preparation/guides/technical-think-aloud",
          "Use the existing guide for discussion practice; this article focuses on assignment scope and submission decisions.",
        ),
      ],
    },
  ],
  references: [
    ref(
      "github-secrets",
      "Removing sensitive data from a repository",
      "GitHub Docs",
      "https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository",
      "Consulted for credential exposure and repository-history limitations. Assignment-scoping suggestions are original educational guidance, not GitHub hiring policy.",
    ),
  ],
});
