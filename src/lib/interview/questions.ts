import type { Difficulty, Question, Subject } from "./model";

export const REVIEW_DATE = "2026-12-14";
export const sources: Record<string, { title: string; url: string }> = {
  closures: {
    title: "MDN: Closures",
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Closures",
  },
  execution: {
    title: "MDN: JavaScript execution model",
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Execution_model",
  },
  promises: {
    title: "MDN: Using promises",
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises",
  },
  equality: {
    title: "MDN: Equality comparisons",
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Equality_comparisons_and_sameness",
  },
  let: {
    title: "MDN: let",
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/let",
  },
  joins: {
    title: "PostgreSQL 17: Joins",
    url: "https://www.postgresql.org/docs/17/tutorial-join.html",
  },
  aggregates: {
    title: "PostgreSQL 17: Aggregate functions",
    url: "https://www.postgresql.org/docs/17/tutorial-agg.html",
  },
  windows: {
    title: "PostgreSQL 17: Window functions",
    url: "https://www.postgresql.org/docs/17/tutorial-window.html",
  },
  nulls: {
    title: "PostgreSQL 17: Comparisons and NULL",
    url: "https://www.postgresql.org/docs/17/functions-comparison.html",
  },
  transactions: {
    title: "PostgreSQL 17: Transactions",
    url: "https://www.postgresql.org/docs/17/tutorial-transactions.html",
  },
  indexes: {
    title: "PostgreSQL 17: Indexes",
    url: "https://www.postgresql.org/docs/17/indexes-intro.html",
  },
  structures: {
    title: "Python 3: Data structures",
    url: "https://docs.python.org/3/tutorial/datastructures.html",
  },
  functions: {
    title: "Python 3.13: Functions and control flow",
    url: "https://docs.python.org/3.13/tutorial/controlflow.html",
  },
  exceptions: {
    title: "Python 3.13: Exceptions",
    url: "https://docs.python.org/3.13/tutorial/errors.html",
  },
  copy: {
    title: "Python 3.13: Copying objects",
    url: "https://docs.python.org/3.13/library/copy.html",
  },
};
const q = (
  id: string,
  topic: Question["topic"],
  prompt: string,
  answer: string[],
  takeaway: string,
  sourceIds: string[] = [],
  difficulty: Difficulty = "Foundation",
  code?: string,
): Question => ({
  id,
  topic,
  prompt,
  answer,
  takeaway,
  sourceIds,
  difficulty,
  reviewed: REVIEW_DATE,
  ...(code ? { code } : {}),
});

export const hrQuestions: Question[] = [
  q(
    "hr-introduction",
    "hr",
    "Tell me about yourself.",
    [
      "Give a short present–past–future introduction: your current focus, one relevant example, and why this role is your next step. Use only experience you actually have.",
      "Sample answer — fictional fresher: I recently completed a computer science degree and built a small expense tracker as a course project. I enjoyed turning requirements into working features and testing the results. I am looking for a junior development role where I can contribute those fundamentals and learn from code reviews.",
    ],
    "Adapt the structure, not the fictional qualifications.",
  ),
  q(
    "hr-motivation",
    "hr",
    "Why are you interested in this role?",
    [
      "Connect a responsibility from the job description to a genuine interest or experience. Explain what you hope to contribute as well as learn.",
      "Sample answer — fictional applicant: The role involves investigating data quality issues, which I enjoyed in a university project. I would like to develop that work in a team where reliable reporting supports day-to-day decisions.",
    ],
    "Research the actual role; avoid unsupported praise of the company.",
  ),
  q(
    "hr-strength",
    "hr",
    "What is one of your strengths?",
    [
      "Choose one relevant strength and support it with a concrete example rather than several adjectives.",
      "Sample answer — fictional applicant: I work systematically when a result looks wrong. In a class assignment, I compared the source rows with the summary and found a duplicate join key. I corrected the query and added a check for that case.",
    ],
    "Describe your own contribution and an observable result.",
  ),
  q(
    "hr-development",
    "hr",
    "What are you working to improve?",
    [
      "Pick a real, manageable development area. Explain the action you are taking and how you check progress.",
      "Sample answer — fictional applicant: I used to include too much detail in presentations. I now prepare a short decision summary before supporting evidence, and ask a peer whether the recommendation is clear.",
    ],
    "Avoid disguised strengths and invented improvement metrics.",
  ),
  q(
    "hr-conflict",
    "hr",
    "Describe a disagreement in a team.",
    [
      "Explain the shared goal, the differing views, how you listened, and the decision. Keep confidential details out of your example.",
      "Sample answer — fictional applicant: In a group project we disagreed about feature scope. I asked each person to identify the user need behind their suggestion. We agreed on a smaller version first and recorded the remaining ideas for later.",
    ],
    "Show constructive action without blaming a colleague.",
  ),
  q(
    "hr-mistake",
    "hr",
    "Tell me about a mistake.",
    [
      "Own a specific mistake, describe its impact honestly, and explain the correction and prevention.",
      "Sample answer — fictional applicant: I once submitted a report before checking a filter. I told the reviewer, corrected the report, and added a source-count check to my review checklist.",
    ],
    "Accountability matters more than presenting a flawless history.",
  ),
  q(
    "hr-priorities",
    "hr",
    "How do you handle competing deadlines?",
    [
      "Explain how you compare impact, urgency, dependencies and effort, then discuss trade-offs with the person setting priorities.",
      "Sample answer — fictional applicant: I list the deliverables and dependencies, clarify which deadline is fixed, and flag conflicts early. I propose a smaller deliverable when the full scope cannot fit rather than silently missing a commitment.",
    ],
    "Do not promise that you can always do everything at once.",
  ),
  q(
    "hr-gap",
    "hr",
    "How would you explain a career or study gap?",
    [
      "Offer the context you are comfortable sharing and bring the conversation back to readiness for the role. You do not need to disclose sensitive personal details.",
      "Sample answer — fictional applicant: I took time away for personal responsibilities. I am now ready to return and have been refreshing the skills relevant to this position.",
    ],
    "You may keep personal details private; do not invent activities to fill the gap.",
  ),
  q(
    "hr-switch",
    "hr",
    "Why are you changing careers?",
    [
      "Connect transferable skills to the new role, distinguish learning from professional experience, and explain the practical steps you have taken.",
      "Sample answer — fictional career switcher: My previous work involved clarifying requests and explaining results. I want to apply those skills in business analysis. I have been practising requirements and process mapping through an independent project, and am looking for an entry-level opportunity.",
    ],
    "Coursework and personal projects are not employment history.",
  ),
  q(
    "hr-unknown",
    "hr",
    "What if you do not know an answer?",
    [
      "State the limit clearly, share what you do know, and explain how you would verify the rest. Ask a clarifying question when the prompt is ambiguous.",
      "Sample answer — fictional applicant: I have not used that tool yet. I understand the underlying task, so I would start with the official documentation and a small test before proposing a production approach.",
    ],
    "Honest reasoning is more useful than bluffing.",
  ),
  q(
    "hr-feedback",
    "hr",
    "Tell me about receiving feedback.",
    [
      "Explain the feedback, how you clarified it, what you changed, and what you learned.",
      "Sample answer — fictional applicant: A project reviewer said my handover notes were hard to follow. I reorganised them around setup, common tasks and troubleshooting, then asked someone unfamiliar with the project to try them.",
    ],
    "Choose an example that shows a changed behaviour.",
  ),
  q(
    "hr-questions",
    "hr",
    "What questions could you ask the interviewer?",
    [
      "Ask about priorities, collaboration and how success is assessed. Choose questions that have not already been answered.",
      "Sample questions: What would the first few months focus on? How does the team review work? What is a current challenge for this role?",
    ],
    "Use the answers to assess fit; there is no universally correct closing question.",
  ),
];

export const technicalQuestions: Question[] = [
  q(
    "js-closure",
    "javascript",
    "What is a closure useful for?",
    [
      "A function can keep access to the lexical environment where it was created. That allows a returned function to work with outer variables after the outer call has finished.",
      "A counter factory is one example: each call can create a separate captured count.",
    ],
    "Explain the captured variable, not just nested syntax.",
    ["closures"],
    "Foundation",
    "function counter() {\n  let count = 0;\n  return () => ++count;\n}\nconst next = counter();\nnext(); // 1",
  ),
  q(
    "js-let",
    "javascript",
    "How do let and const differ?",
    [
      "Both are block-scoped lexical declarations. let permits reassignment; const requires an initial value and prevents rebinding.",
      "A const binding does not freeze the object it refers to. Access before lexical initialization throws a ReferenceError.",
    ],
    "Binding immutability and object immutability are different.",
    ["let"],
  ),
  q(
    "js-equality",
    "javascript",
    "Why distinguish === from ==?",
    [
      "Strict equality does not perform type coercion. Loose equality follows coercion rules, which can make mixed-type comparisons harder to read.",
      "Two separate object values compare by identity, not by recursively comparing their properties.",
    ],
    "For example, 0 === '0' is false; 0 == '0' is true.",
    ["equality"],
  ),
  q(
    "js-event-loop",
    "javascript",
    "Why does a resolved promise callback run after synchronous code?",
    [
      "The current job runs to completion before queued promise reactions execute. In browsers, microtasks are drained at checkpoints, normally before the next task.",
      "This ordering does not mean JavaScript automatically runs CPU-heavy work in parallel.",
    ],
    "Distinguish the current call stack, microtasks and later tasks.",
    ["execution", "promises"],
    "Intermediate",
    "console.log('A');\nPromise.resolve().then(() => console.log('B'));\nconsole.log('C');\n// A, C, B",
  ),
  q(
    "js-async",
    "javascript",
    "What does await do inside an async function?",
    [
      "await pauses that async function until the awaited value settles, allowing other work to proceed. It does not block the entire JavaScript thread.",
      "A rejected awaited promise throws at the await expression and can be handled with try/catch.",
    ],
    "An async function returns a promise.",
    ["promises"],
    "Intermediate",
  ),
  q(
    "js-promise-all",
    "javascript",
    "When is Promise.all appropriate?",
    [
      "Use it to wait for independent operations whose results are all required. Its returned promise rejects when an input rejects.",
      "It does not automatically cancel the other operations. Consider whether you need partial results instead.",
    ],
    "Choose based on failure semantics, not only shorter syntax.",
    ["promises"],
    "Intermediate",
  ),
  q(
    "sql-joins",
    "sql",
    "How does LEFT JOIN differ from INNER JOIN?",
    [
      "An inner join keeps matching row combinations. A left join also keeps unmatched left rows, with NULL values for right-side columns.",
      "Multiple right-side matches can multiply rows. Check key uniqueness before interpreting a count.",
    ],
    "State the intended output grain before choosing the join.",
    ["joins"],
  ),
  q(
    "sql-filter",
    "sql",
    "What is the difference between WHERE and HAVING?",
    [
      "WHERE filters input rows before grouping. HAVING filters groups after aggregation.",
      "For a department report, filter the relevant rows with WHERE and filter groups by their count or total with HAVING.",
    ],
    "A row-level filter and a group-level condition serve different purposes.",
    ["aggregates"],
  ),
  q(
    "sql-null",
    "sql",
    "Why is column = NULL not a NULL test?",
    [
      "An ordinary comparison involving NULL produces unknown. A WHERE clause keeps only true conditions.",
      "Use IS NULL or IS NOT NULL for missing-value tests. PostgreSQL also offers IS DISTINCT FROM for NULL-aware comparison.",
    ],
    "Missing is not the same as zero or an empty string.",
    ["nulls"],
  ),
  q(
    "sql-window",
    "sql",
    "How does a window function differ from GROUP BY?",
    [
      "Grouping normally collapses rows into groups. A window calculation retains individual rows while calculating over related rows.",
      "For example, a department average can appear beside each employee row without collapsing employees.",
    ],
    "Specify partitioning and ordering deliberately.",
    ["windows"],
    "Intermediate",
    "SELECT department, salary,\n  AVG(salary) OVER (PARTITION BY department) AS department_average\nFROM employees;",
  ),
  q(
    "sql-transaction",
    "sql",
    "Why use a transaction for related changes?",
    [
      "A transaction groups operations so they can commit together or roll back. It prevents a partially completed sequence from becoming the intended final result.",
      "Isolation and concurrent access still require careful design; a transaction is not a substitute for constraints.",
    ],
    "Describe the all-or-nothing boundary and failure path.",
    ["transactions"],
  ),
  q(
    "sql-index",
    "sql",
    "Does adding an index always improve a database?",
    [
      "An index can speed up suitable lookups but also uses space and adds write overhead. The planner may decide not to use it.",
      "Choose indexes for real query patterns and measure the plan and workload rather than indexing every column.",
    ],
    "Discuss the read/write trade-off.",
    ["indexes"],
    "Intermediate",
  ),
  q(
    "py-collections",
    "python",
    "When would you use a list, tuple, set or dictionary?",
    [
      "Use a list for an ordered mutable sequence and a tuple for an immutable sequence. A set stores unique hashable elements; a dictionary maps hashable keys to values.",
      "Tuples can contain mutable objects. Choosing a tuple does not make all nested contents immutable.",
    ],
    "Pick a collection by the operations and constraints you need.",
    ["structures"],
  ),
  q(
    "py-copy",
    "python",
    "What is the difference between assignment and copying?",
    [
      "Assignment binds a name to an object; it does not copy that object. A shallow copy makes a new outer container but retains references to nested objects.",
      "A deep copy recursively copies supported contents and can require custom behaviour. Do not assume every resource should be duplicated.",
    ],
    "Test nested mutation when explaining shallow copies.",
    ["copy"],
    "Intermediate",
  ),
  q(
    "py-default",
    "python",
    "Why can a mutable default argument be surprising?",
    [
      "Default argument values are evaluated when the function is defined, not freshly for every call. Mutating a default list can therefore share state across calls.",
      "Use None as a sentinel when each call should create its own list.",
    ],
    "Shared defaults can accidentally retain earlier call data.",
    ["functions"],
    "Foundation",
    "def collect(item, items=None):\n    if items is None:\n        items = []\n    items.append(item)\n    return items",
  ),
  q(
    "py-comprehension",
    "python",
    "When is a list comprehension useful?",
    [
      "A comprehension builds a list from an iterable with an expression and optional conditions. It is useful when the transformation remains readable.",
      "For complex branching or side effects, a normal loop is often easier to explain and maintain.",
    ],
    "Readable code matters more than compressing every loop.",
    ["structures"],
  ),
  q(
    "py-exceptions",
    "python",
    "How should you handle exceptions?",
    [
      "Catch the exceptions you can meaningfully handle and keep the protected operation specific. Use finally for cleanup that must happen whether or not an exception occurs.",
      "Do not silently hide unexpected failures or include secrets in diagnostics.",
    ],
    "Explain recovery and cleanup separately.",
    ["exceptions"],
  ),
  q(
    "py-identity",
    "python",
    "How do is and == differ?",
    [
      "is checks whether two references identify the same object. == asks for equality according to the objects' comparison behaviour.",
      "Use is None for the singleton sentinel; do not rely on implementation-specific reuse of small strings or numbers.",
    ],
    "Equal values need not be the same object.",
    ["structures", "copy"],
  ),
];

export const roleQuestions: Question[] = [
  q(
    "role-debug",
    "roles",
    "How would you investigate an intermittent software bug?",
    [
      "Clarify expected behaviour, collect a minimal reproducible case and compare working and failing conditions. Inspect relevant diagnostics without exposing user data.",
      "Form one hypothesis at a time, test it, and add a regression case once the cause is understood.",
    ],
    "Separate observed evidence from assumptions.",
  ),
  q(
    "role-design",
    "roles",
    "How would you approach a small feature request?",
    [
      "Clarify the user need, acceptance criteria and constraints. Sketch the data flow and failure states before implementing a minimal solution.",
      "Discuss tests, accessibility, rollout and how you will know the change worked.",
    ],
    "A design discussion should explain trade-offs, not just name tools.",
  ),
  q(
    "role-testing",
    "roles",
    "What would you test for a form submission?",
    [
      "Check valid input, boundaries, invalid values, duplicate clicks, cancellation, server errors and the returned result. Consider keyboard use and permission enforcement.",
      "A success status alone may not establish that the intended record changed; verify the expected result.",
    ],
    "Choose checks that demonstrate behaviour rather than mirror implementation.",
  ),
  q(
    "role-metric",
    "roles",
    "How would you define an activation metric?",
    [
      "Agree what event represents value for the user, the eligible population and the time window. Define numerator, denominator, exclusions and data source.",
      "Compare edge cases with stakeholders before presenting a number as decision-ready.",
    ],
    "A metric name is not a complete definition.",
  ),
  q(
    "role-data-quality",
    "roles",
    "How would you investigate a sudden change in a report?",
    [
      "Check the time range, filters, source freshness, duplicates and join cardinality. Compare raw records with the aggregation before proposing a business explanation.",
      "Document whether the change is real, a measurement change or still uncertain.",
    ],
    "Validate the measurement before explaining the trend.",
  ),
  q(
    "role-uncertainty",
    "roles",
    "How would you present uncertain analytical results?",
    [
      "Explain the observation, assumptions, missing data and practical limitations. Separate association from a causal conclusion.",
      "Offer the next check or additional evidence needed rather than hiding uncertainty behind a precise-looking number.",
    ],
    "Confidence should reflect evidence, not presentation polish.",
  ),
  q(
    "role-pipeline",
    "roles",
    "How would you make a daily data pipeline rerunnable?",
    [
      "Define the input window and output grain, use stable keys, and design writes so a retry does not create duplicates. Track checkpoints and validate the output.",
      "Explain how you handle partial failure, late arrivals and backfills before claiming the pipeline is reliable.",
    ],
    "Idempotent outcomes require explicit design.",
  ),
  q(
    "role-schema",
    "roles",
    "How would you handle a source schema change?",
    [
      "Detect a contract change early, assess affected consumers and decide whether to reject, quarantine or adapt the input. Avoid silently dropping important fields.",
      "Test the change with representative data and coordinate a compatible rollout.",
    ],
    "A successful load can still produce incorrect downstream data.",
  ),
  q(
    "role-monitoring",
    "roles",
    "What would you monitor in a data workflow?",
    [
      "Consider freshness, row counts, completeness, uniqueness and business-level reconciliation as well as job success.",
      "Choose an owner and response for each alert so that monitoring leads to useful action.",
    ],
    "A green scheduler does not guarantee correct data.",
  ),
  q(
    "role-requirements",
    "roles",
    "How do you turn a vague request into requirements?",
    [
      "Ask who needs the outcome, what problem they face and what constraints apply. Work through concrete examples, exceptions and measurable acceptance criteria.",
      "Confirm the resulting understanding with stakeholders and record unresolved decisions.",
    ],
    "Distinguish the business problem from a suggested solution.",
  ),
  q(
    "role-stakeholders",
    "roles",
    "How would you handle conflicting stakeholder requests?",
    [
      "Identify the shared goal, affected users, impact and constraints. Make the trade-offs visible and agree who has decision authority.",
      "Record the decision and its rationale, including what remains out of scope.",
    ],
    "Prioritisation needs a reason and an accountable decision.",
  ),
  q(
    "role-acceptance",
    "roles",
    "What makes acceptance criteria testable?",
    [
      "Describe observable behaviour, relevant conditions and clear expected outcomes. Cover important failure paths and avoid vague terms such as fast or easy without agreed measures.",
      "Review examples with delivery and business stakeholders before development.",
    ],
    "Criteria should help two people reach the same acceptance decision.",
  ),
];

export const allQuestions = [...hrQuestions, ...technicalQuestions, ...roleQuestions];
export const subjects: { slug: Subject; name: string; description: string; context: string }[] = [
  {
    slug: "javascript",
    name: "JavaScript",
    description: "Scope, async behaviour and language fundamentals.",
    context: "Modern JavaScript; browser scheduling is identified where relevant.",
  },
  {
    slug: "sql",
    name: "SQL",
    description: "Joins, aggregation, NULLs and dependable queries.",
    context: "Examples use PostgreSQL 17. Other SQL dialects can differ.",
  },
  {
    slug: "python",
    name: "Python",
    description: "Collections, functions and common correctness pitfalls.",
    context: "Python 3 fundamentals, with Python 3.13 references where version-pinned.",
  },
];
