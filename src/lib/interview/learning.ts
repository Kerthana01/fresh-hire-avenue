import type { Guide, MockPrompt, QuizQuestion, RolePath } from "./model";
import { REVIEW_DATE } from "./questions";

export const mockPrompts: MockPrompt[] = [
  {
    id: "mock-intro",
    prompt: "Give a short introduction relevant to your chosen role.",
    checklist: [
      "State your current focus.",
      "Use one genuine example, clearly labelling a project if it was not employment.",
      "Connect your next step to the role without inventing experience.",
    ],
  },
  {
    id: "mock-team",
    prompt: "Describe a time you worked through a disagreement or difficult task.",
    checklist: [
      "Explain the situation and your responsibility.",
      "Describe your own actions, not only the team's.",
      "Give an honest outcome and a learning point.",
    ],
  },
  {
    id: "mock-code",
    prompt: "Talk through how you would debug a failing feature.",
    checklist: [
      "Clarify expected and actual behaviour.",
      "Propose a reproducible case and an evidence-based hypothesis.",
      "Explain verification and regression coverage.",
    ],
  },
  {
    id: "mock-tradeoff",
    prompt: "Explain a technical choice and one alternative you considered.",
    checklist: [
      "State the constraint and user need.",
      "Compare a concrete benefit and cost.",
      "Explain what evidence could change your choice.",
    ],
  },
  {
    id: "mock-metric",
    prompt: "A dashboard metric has fallen. How would you investigate?",
    checklist: [
      "Confirm the definition, time window and data freshness.",
      "Check measurement errors before business explanations.",
      "Describe the next evidence needed without asserting causation.",
    ],
  },
  {
    id: "mock-analysis",
    prompt: "Explain how you would communicate an analytical recommendation.",
    checklist: [
      "Lead with the decision or question.",
      "Describe evidence, uncertainty and limitations.",
      "Propose a next step appropriate to the evidence.",
    ],
  },
  {
    id: "mock-pipeline",
    prompt: "A data pipeline fails halfway through a daily load. What next?",
    checklist: [
      "Establish what committed and what did not.",
      "Explain safe retries and duplicate prevention.",
      "Reconcile output and communicate downstream impact.",
    ],
  },
  {
    id: "mock-contract",
    prompt: "A source adds or changes a field. How would you protect consumers?",
    checklist: [
      "Detect and classify the change.",
      "Consider validation, quarantine and compatibility.",
      "Test downstream behaviour and coordinate rollout.",
    ],
  },
  {
    id: "mock-scope",
    prompt: "Two stakeholders want different versions of the same feature. How do you proceed?",
    checklist: [
      "Clarify the shared problem and affected users.",
      "Make scope and trade-offs visible.",
      "Agree decision ownership and record acceptance criteria.",
    ],
  },
  {
    id: "mock-criteria",
    prompt: "Turn 'make the report easier to use' into a testable requirement.",
    checklist: [
      "Ask about the task and current difficulty.",
      "Offer observable examples, including edge cases.",
      "Confirm the proposed criteria with users and delivery stakeholders.",
    ],
  },
  {
    id: "mock-close",
    prompt: "What would you ask the interviewer before closing?",
    checklist: [
      "Ask a question relevant to this role.",
      "Avoid asking for information already provided.",
      "Use the answer to assess fit rather than perform a rehearsed closing.",
    ],
  },
];
export const roles: RolePath[] = [
  {
    slug: "software-developer",
    name: "Software Developer",
    description: "Practise explaining code, debugging decisions and reliable delivery.",
    focus: [
      "Language fundamentals",
      "Problem-solving and debugging",
      "Testing and design trade-offs",
    ],
    questionIds: [
      "role-debug",
      "role-design",
      "role-testing",
      "js-closure",
      "js-async",
      "sql-transaction",
      "hr-conflict",
    ],
    mockIds: ["mock-intro", "mock-code", "mock-tradeoff", "mock-team", "mock-close"],
  },
  {
    slug: "data-analyst",
    name: "Data Analyst",
    description: "Connect sound SQL and data checks to useful business decisions.",
    focus: ["SQL and data quality", "Metric definitions", "Communicating uncertainty"],
    questionIds: [
      "role-metric",
      "role-data-quality",
      "role-uncertainty",
      "sql-joins",
      "sql-filter",
      "sql-window",
      "hr-feedback",
    ],
    mockIds: ["mock-intro", "mock-metric", "mock-analysis", "mock-team", "mock-close"],
  },
  {
    slug: "data-engineer",
    name: "Data Engineer",
    description: "Prepare for conversations about pipelines, contracts and dependable data.",
    focus: ["Retry and recovery design", "Schema changes", "Freshness and reconciliation"],
    questionIds: [
      "role-pipeline",
      "role-schema",
      "role-monitoring",
      "py-exceptions",
      "py-default",
      "sql-transaction",
      "hr-priorities",
    ],
    mockIds: ["mock-intro", "mock-pipeline", "mock-contract", "mock-team", "mock-close"],
  },
  {
    slug: "business-analyst",
    name: "Business Analyst",
    description: "Turn ambiguous needs into clear decisions and testable outcomes.",
    focus: ["Requirements discovery", "Stakeholder alignment", "Acceptance criteria"],
    questionIds: [
      "role-requirements",
      "role-stakeholders",
      "role-acceptance",
      "role-metric",
      "role-uncertainty",
      "hr-conflict",
      "hr-questions",
    ],
    mockIds: ["mock-intro", "mock-scope", "mock-criteria", "mock-team", "mock-close"],
  },
];
const quiz = (
  id: string,
  topic: QuizQuestion["topic"],
  prompt: string,
  options: string[],
  correct: number,
  explanation: string,
): QuizQuestion => ({ id, topic, prompt, options, correct, explanation, reviewed: REVIEW_DATE });
export const quizQuestions: QuizQuestion[] = [
  quiz(
    "apt-percentage",
    "Numerical",
    "A course costs ₹800 before a 15% discount. What is the discounted price?",
    ["₹680", "₹695", "₹720", "₹785"],
    0,
    "15% of 800 is 120. Subtract the discount: 800 − 120 = ₹680.",
  ),
  quiz(
    "apt-ratio",
    "Numerical",
    "A group of 50 people has a 2:3 ratio of developers to analysts. How many are analysts?",
    ["20", "25", "30", "35"],
    2,
    "There are 5 ratio parts. Each part is 50 ÷ 5 = 10 people, so analysts account for 3 × 10 = 30.",
  ),
  quiz(
    "apt-average",
    "Numerical",
    "Four task durations are 12, 18, 20 and 30 minutes. What is the mean?",
    ["18 minutes", "20 minutes", "22 minutes", "25 minutes"],
    1,
    "The sum is 80 minutes. Divide by 4 tasks to obtain 20 minutes.",
  ),
  quiz(
    "apt-work",
    "Numerical",
    "A takes 6 hours and B takes 3 hours to complete the same task alone. At constant independent rates, how long together?",
    ["1 hour", "1.5 hours", "3 hours", "2 hours"],
    3,
    "The combined rate is 1/6 + 1/3 = 1/2 task per hour. One task therefore takes 2 hours under the stated assumptions.",
  ),
  quiz(
    "apt-change",
    "Numerical",
    "A value rises by 20% and then falls by 20%. Compared with its starting value, it is…",
    ["Unchanged", "4% lower", "4% higher", "20% lower"],
    1,
    "Starting with 100 gives 120 and then 96. The second percentage uses a different base, resulting in a 4% decrease.",
  ),
  quiz(
    "apt-probability",
    "Numerical",
    "A bag has 3 red and 2 blue tokens. One token is chosen uniformly at random. What is the probability of blue?",
    ["2/3", "1/2", "2/5", "3/5"],
    2,
    "There are 2 blue tokens among 5 equally likely tokens, giving a probability of 2/5.",
  ),
  quiz(
    "logic-series",
    "Logical",
    "Using the stated rule 'add consecutive even numbers', what follows 3, 5, 9, 15?",
    ["21", "22", "23", "25"],
    2,
    "The increments are 2, 4 and 6. The next increment is 8, so 15 + 8 = 23. A stated rule avoids treating a finite sequence as uniquely determined.",
  ),
  quiz(
    "logic-all",
    "Logical",
    "All engineers in a team use version control. Mira is an engineer in that team. What must follow?",
    [
      "Mira uses version control",
      "Everyone using version control is an engineer",
      "Mira manages the team",
      "Every engineer works in that team",
    ],
    0,
    "Mira belongs to the group covered by the first statement. The reverse implication and management role are not established.",
  ),
  quiz(
    "logic-some",
    "Logical",
    "All analysts in a group use spreadsheets. Some spreadsheet users in that group use Python. Must some analysts use Python?",
    [
      "Yes, all analysts",
      "Yes, at least one analyst",
      "No analyst uses Python",
      "It cannot be determined",
    ],
    3,
    "The spreadsheet users who use Python could all be outside the analyst group. Neither overlap nor disjointness is guaranteed.",
  ),
  quiz(
    "logic-order",
    "Logical",
    "Four tasks must satisfy A before B, B before C, and D before A. Which order satisfies all constraints?",
    ["A, D, B, C", "D, A, B, C", "D, B, A, C", "A, B, C, D"],
    1,
    "Combining the constraints gives D before A before B before C.",
  ),
  quiz(
    "logic-if",
    "Logical",
    "If a build fails, a notification is sent. No notification was sent. Assuming the rule always holds, what follows?",
    [
      "The build passed every test",
      "The notification service is broken",
      "The build did not fail",
      "Nothing can be concluded",
    ],
    2,
    "Under the stated rule, failure would require a notification. Its absence rules out failure. It does not establish whether a build ran or passed every test.",
  ),
  quiz(
    "logic-assumption",
    "Logical",
    "A team finishes more tickets after changing its process. Which conclusion is justified by this observation alone?",
    [
      "The process caused the increase",
      "The ticket count increased; the cause needs more evidence",
      "Every ticket became easier",
      "The team can always deliver more",
    ],
    1,
    "The observation establishes a change in count, not causation. Ticket size, staffing and measurement may also have changed.",
  ),
];

export const guides: Guide[] = [
  {
    slug: "prepare-with-a-plan",
    title: "Build a focused preparation plan",
    description: "Turn a job description into a realistic sequence of practice tasks.",
    reviewed: REVIEW_DATE,
    sections: [
      {
        title: "Start from the role",
        paragraphs: [
          "Read the actual job description and separate essential skills, recurring responsibilities and unfamiliar terms. Use public company information to understand the work, without assuming these are confirmed interview questions.",
          "Choose a small number of topics for each session. Start with a foundation question, then explain one example aloud and review where the explanation became unclear.",
        ],
      },
      {
        title: "Use an evidence list",
        paragraphs: [
          "Identify real projects, coursework or employment examples you are comfortable discussing. For each, remember the problem, your contribution, the constraints and an honest outcome.",
          "Label a learning exercise as a learning exercise. Do not turn a requirement in a job posting into a claim about your own qualifications.",
        ],
      },
      {
        title: "Review deliberately",
        paragraphs: [
          "Use the role path as a starting point, then adapt it to the position. Revisit weak concepts rather than only rereading familiar answers.",
          "The practice counters here are temporary learning aids. They reset on refresh and are not a record of professional proficiency.",
        ],
      },
    ],
  },
  {
    slug: "answer-with-star",
    title: "Structure an example with STAR",
    description: "Explain a real experience clearly without memorising a fictional story.",
    reviewed: REVIEW_DATE,
    sections: [
      {
        title: "Set the context briefly",
        paragraphs: [
          "Situation describes the context. Task explains what you were responsible for. Keep both short enough that the listener can understand the challenge without confidential details.",
        ],
      },
      {
        title: "Make your actions specific",
        paragraphs: [
          "Action explains what you personally did and why. Distinguish your work from the team's work and name a trade-off when it matters.",
          "Result gives the actual outcome and what you learned. If there was no measured improvement, describe an observable outcome instead of inventing a percentage.",
        ],
      },
      {
        title: "Adapt rather than recite",
        paragraphs: [
          "Use STAR when an experience question benefits from structure, not as a compulsory script for every answer. A technical definition may need a direct explanation and example instead.",
          "Fictional sample answers on this site demonstrate structure only. Replace them with truthful information, or explain how you would approach a hypothetical situation.",
        ],
      },
    ],
  },
  {
    slug: "technical-think-aloud",
    title: "Explain your technical reasoning",
    description:
      "Make assumptions, trade-offs and verification visible during a technical discussion.",
    reviewed: REVIEW_DATE,
    sections: [
      {
        title: "Clarify before solving",
        paragraphs: [
          "Restate the problem, identify inputs and expected outputs, and ask about boundaries. For SQL, establish the row grain and what missing or duplicate values mean. For code, clarify error cases and constraints.",
        ],
      },
      {
        title: "Work in small steps",
        paragraphs: [
          "Describe a simple approach before optimising. Test a normal example, an empty input and a boundary case. Explain the cost of an alternative rather than naming technologies without context.",
          "If you do not know something, say so and identify the next check. This site does not execute code or assess spoken answers; you can discuss the approach without submitting personal content.",
        ],
      },
      {
        title: "Close the loop",
        paragraphs: [
          "Summarise the solution, its limitations and how you would verify it. Distinguish a working example from a general proof, and a successful response from confirmed intended behaviour.",
        ],
      },
    ],
  },
  {
    slug: "interview-day-checklist",
    title: "An interview-day checklist",
    description: "Prepare the practical details and leave room for a thoughtful conversation.",
    reviewed: REVIEW_DATE,
    sections: [
      {
        title: "Before the meeting",
        paragraphs: [
          "Confirm the time zone, location or meeting method and contact details from the legitimate invitation. Review the role and the version of your resume you supplied.",
          "For a remote interview, test your equipment using tools you trust. This preparation section does not request microphone, camera or recording access.",
        ],
      },
      {
        title: "During the conversation",
        paragraphs: [
          "Listen to the complete question, ask for clarification when needed, and pause before answering. Keep personal or confidential information out of examples when it is not necessary.",
          "Treat unknown questions as opportunities to explain how you would investigate, not reasons to invent experience.",
        ],
      },
      {
        title: "Afterwards",
        paragraphs: [
          "Reflect on concepts to revisit and questions still unanswered about the role. If a follow-up is appropriate, keep it concise and accurate.",
          "Preparation can support clearer communication; it cannot guarantee an interview outcome or employment.",
        ],
      },
    ],
  },
];
