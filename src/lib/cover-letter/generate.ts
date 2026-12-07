export const LIMITS = {
  fullName: 120,
  jobTitle: 160,
  company: 160,
  facts: 6_000,
  jobDescription: 12_000,
  customization: 2_000,
  letter: 8_000,
} as const;
export const EXPERIENCES = ["fresher", "internship", "experienced", "switcher"] as const;
export const TONES = ["professional", "confident", "friendly", "formal"] as const;
export const LENGTHS = ["short", "standard", "detailed"] as const;
export type CoverLetterInput = {
  fullName: string;
  jobTitle: string;
  company: string;
  experience: (typeof EXPERIENCES)[number];
  tone: (typeof TONES)[number];
  length: (typeof LENGTHS)[number];
  facts: string;
  jobDescription: string;
  recipient: string;
  subject: string;
  motivation: string;
  contact: string;
};
export type InputField = keyof CoverLetterInput;
export class LetterError extends Error {
  constructor(
    public readonly field: InputField | "letter",
    message: string,
  ) {
    super(message);
  }
}
export const emptyInput = (): CoverLetterInput => ({
  fullName: "",
  jobTitle: "",
  company: "",
  experience: "fresher",
  facts: "",
  jobDescription: "",
  tone: "professional",
  length: "standard",
  recipient: "",
  subject: "",
  motivation: "",
  contact: "",
});
const labels = {
  fullName: "Full name",
  jobTitle: "Target job title",
  company: "Company name",
  facts: "Candidate facts",
  jobDescription: "Job description",
  recipient: "Recipient name",
  subject: "Subject line",
  motivation: "Company motivation",
  contact: "Contact details",
} as const;
// XML 1.0-compatible plain text, without changing capitalization or meaningful Unicode.
function validText(text: string) {
  return [...text].every((char) => {
    const n = char.codePointAt(0)!;
    return (
      (n === 9 || n === 10 || n === 13 || n >= 32) &&
      n !== 0xfffe &&
      n !== 0xffff &&
      (n < 0xd800 || n > 0xdfff)
    );
  });
}
export function validateInput(input: CoverLetterInput): CoverLetterInput {
  if (!input || typeof input !== "object")
    throw new LetterError("fullName", "Enter your details to build a letter.");
  const clean = { ...input };
  for (const field of Object.keys(labels) as (keyof typeof labels)[]) {
    const value = input[field];
    if (typeof value !== "string" || !validText(value))
      throw new LetterError(field, `${labels[field]} must contain valid plain text.`);
    const maximum = field in LIMITS ? LIMITS[field as keyof typeof LIMITS] : LIMITS.customization;
    if (value.length > maximum)
      throw new LetterError(
        field,
        `${labels[field]} exceeds the ${maximum.toLocaleString("en-IN")}-character limit. Shorten it; nothing has been truncated.`,
      );
    if (
      ["fullName", "jobTitle", "company", "recipient", "subject"].includes(field) &&
      /[\r\n\t]/u.test(value)
    )
      throw new LetterError(field, `${labels[field]} must fit on one line.`);
    clean[field] = value.replace(/\r\n?/g, "\n").trim();
  }
  for (const field of ["fullName", "jobTitle", "company", "facts"] as const)
    if (!clean[field]) throw new LetterError(field, `Enter ${labels[field].toLowerCase()}.`);
  if (
    input.recipient.length + input.subject.length + input.motivation.length + input.contact.length >
    LIMITS.customization
  )
    throw new LetterError(
      "motivation",
      "Additional customization exceeds 2,000 characters combined. Shorten these optional fields.",
    );
  if (!EXPERIENCES.includes(input.experience))
    throw new LetterError("experience", "Choose an experience level.");
  if (!TONES.includes(input.tone)) throw new LetterError("tone", "Choose a writing tone.");
  if (!LENGTHS.includes(input.length)) throw new LetterError("length", "Choose a letter length.");
  return clean;
}
export function validateLetter(text: string): string {
  if (typeof text !== "string" || !validText(text))
    throw new LetterError("letter", "Use valid plain text in the letter.");
  if (text.length > LIMITS.letter)
    throw new LetterError(
      "letter",
      "The letter exceeds 8,000 characters. Shorten the letter or supplied facts; nothing has been truncated.",
    );
  if (!text.trim())
    throw new LetterError("letter", "The letter is empty. Generate or enter a draft first.");
  return text;
}
export function wordCount(text: string) {
  return text.match(/\S+/gu)?.length ?? 0;
}
const ignored = new Set(
  "a an and are as at be by for from i in is it my of on or that the their this to we with you your".split(
    " ",
  ),
);
function tokens(text: string) {
  return new Set(
    (
      text
        .normalize("NFKC")
        .toLowerCase()
        .match(/\.net(?![\p{L}\p{N}_])|[\p{L}\p{N}]+(?:[.-][\p{L}\p{N}]+)*(?:\+\+|#)?/gu) ?? []
    ).filter((term) => !ignored.has(term)),
  );
}
// Wording expresses application intent only, never unprovided candidate qualifications.
const wording = {
  professional: {
    intro: [
      (role: string, company: string) => `I am applying for the ${role} position at ${company}.`,
      (role: string, company: string) =>
        `I am interested in the ${role} role at ${company} and would like to be considered.`,
      (role: string, company: string) =>
        `Please consider my application for the ${role} position at ${company}.`,
    ],
    closing: [
      "Thank you for considering my application. I would welcome the chance to discuss the role.",
      "Thank you for your time and consideration. I would be pleased to discuss the position further.",
      "I appreciate your consideration and would welcome a conversation about the next steps.",
    ],
    shortClosing: [
      "Thank you for your consideration; I would welcome a conversation.",
      "Thank you for reviewing my application.",
      "I appreciate your time and consideration.",
    ],
    signoff: "Kind regards",
  },
  confident: {
    intro: [
      (role: string, company: string) =>
        `I would like to contribute to ${company} in the ${role} role.`,
      (role: string, company: string) => `I am keen to take on the ${role} role at ${company}.`,
      (role: string, company: string) =>
        `I am putting myself forward for the ${role} position at ${company}.`,
    ],
    closing: [
      "I would be glad to discuss the next steps. Thank you for your consideration.",
      "Thank you for reviewing my application. I am ready to discuss your priorities for the role.",
      "Thank you for your time. I look forward to discussing the contribution I could make.",
    ],
    shortClosing: [
      "I would be glad to discuss the next steps. Thank you for your time.",
      "Thank you for considering my application.",
      "I look forward to discussing the role with you.",
    ],
    signoff: "Best regards",
  },
  friendly: {
    intro: [
      (role: string, company: string) =>
        `I'm interested in the ${role} role at ${company} and would love to learn more about the opportunity.`,
      (role: string, company: string) =>
        `I'd be delighted to be considered for the ${role} position at ${company}.`,
      (role: string, company: string) =>
        `The ${role} role at ${company} caught my attention, and I'd like to apply.`,
    ],
    closing: [
      "Thank you for taking the time to read my application. I would be happy to talk further.",
      "Thanks for considering my application. I would love to hear more about the role.",
      "I appreciate your time and would be glad to continue the conversation.",
    ],
    shortClosing: [
      "Thanks for your time. I'd be happy to talk further.",
      "Thank you for considering my application.",
      "I'd love to hear more about the role. Thank you for your time.",
    ],
    signoff: "Warm regards",
  },
  formal: {
    intro: [
      (role: string, company: string) => `I wish to apply for the ${role} position at ${company}.`,
      (role: string, company: string) =>
        `I am submitting my application for the ${role} position at ${company}.`,
      (role: string, company: string) =>
        `Please accept my application for the ${role} role at ${company}.`,
    ],
    closing: [
      "Thank you for considering my application. I would be grateful for an opportunity to discuss it further.",
      "I appreciate your consideration and would welcome an interview at your convenience.",
      "Thank you for reviewing my application. I would welcome the opportunity to discuss the position.",
    ],
    shortClosing: [
      "Thank you for considering my application.",
      "I appreciate your time and consideration.",
      "Thank you for reviewing my application.",
    ],
    signoff: "Yours sincerely",
  },
} as const;
const intent = {
  fresher: {
    short: "I would value the chance to learn through practical work.",
    full: "I would value the chance to put my learning into practice, contribute to your team and continue developing through hands-on work.",
  },
  internship: {
    short: "I am seeking an internship with practical learning opportunities.",
    full: "I am seeking an internship where I can learn from practical assignments while contributing to the team's day-to-day work.",
  },
  experienced: {
    short: "For my next role, I want to build on my background.",
    full: "For my next role, I am looking to build on my background while supporting the team's priorities.",
  },
  switcher: {
    short: "I am looking to take my career in a new direction.",
    full: "I am looking to take my career in a new direction and apply the relevant parts of my background to this role.",
  },
} as const;

// Only supply the omitted first-person subject for clear, standalone resume action fragments.
// Passive, conditional, quoted, third-person and otherwise ambiguous text stays verbatim.
const actionVerbs = new Set(
  "built developed created designed implemented tested documented used managed coordinated supported assisted automated maintained led wrote analysed analyzed organized organised delivered reduced improved increased resolved prepared collaborated worked added completed contributed trained".split(
    " ",
  ),
);
function proseFact(source: string) {
  const action = /^(\p{L}+)\s+(\S[\s\S]*)$/u.exec(source);
  if (
    !action ||
    !actionVerbs.has(action[1].toLowerCase()) ||
    /^(?:as|by|to|not|if|when|unless|or|and)\b/iu.test(action[2]) ||
    (/^(?:built|developed|created|designed|implemented|automated)\b/iu.test(action[1]) &&
      /^(?:for|from|in|on|under|using|with)\b/iu.test(action[2])) ||
    /\b(?:is|are|was|were|has|have|had|do|does|did|would|could|should|might|may|will|can)\b/iu.test(
      action[2],
    ) ||
    /[?:;]$/.test(source) ||
    /[.!?]\s+\p{Lu}/u.test(source)
  )
    return { text: source, prose: /^I\b/u.test(source) && /[.!]$/.test(source), rewritten: false };
  const text = `I ${action[1].toLowerCase()} ${action[2]}${/[.!]$/.test(source) ? "" : "."}`;
  return { text, prose: true, rewritten: true };
}
function factParagraphs(sources: string[], length: CoverLetterInput["length"]) {
  const paragraphs: string[] = [];
  let current: string[] = [];
  const flush = () => {
    if (current.length) paragraphs.push(current.join(" "));
    current = [];
  };
  const groupSize = length === "detailed" ? 3 : 2;
  for (const source of sources) {
    const fact = proseFact(source);
    if (!fact.prose) {
      flush();
      paragraphs.push(fact.text);
      continue;
    }
    if (current.length >= groupSize || current.join(" ").length + fact.text.length > 650) flush();
    // Additive wording does not infer causation, shared employers or a shared project.
    const text =
      fact.rewritten && current.length === 1 ? fact.text.replace(/^I /, "I also ") : fact.text;
    current.push(text);
  }
  flush();
  return paragraphs;
}
function roleReference(sources: string[], jd: Set<string>) {
  const generic = new Set([
    "i",
    "my",
    "our",
    "the",
    "a",
    "an",
    "skills",
    "experience",
    "learning",
    ...actionVerbs,
  ]);
  const references: string[] = [];
  const seen = new Set<string>();
  for (const source of sources) {
    for (const term of source.match(
      /\.NET(?![\p{L}\p{N}_])|[\p{L}\p{N}]+(?:[.-][\p{L}\p{N}]+)*(?:\+\+|#)?/gu,
    ) ?? []) {
      const normalized = term.normalize("NFKC").toLowerCase();
      // Quote at most two exact, candidate-supplied technical/proper terms. This does not assert proficiency.
      if (
        jd.has(normalized) &&
        !generic.has(normalized) &&
        !seen.has(normalized) &&
        /\p{Lu}|[+#.]/u.test(term) &&
        term.length <= 40
      ) {
        references.push(term);
        seen.add(normalized);
        if (references.length === 2)
          return `Your mention of ${references.join(" and ")} in the role description caught my attention.`;
      }
    }
  }
  return references.length
    ? `Your mention of ${references[0]} in the role description caught my attention.`
    : "";
}
export function generateLetter(raw: CoverLetterInput, variation = 0) {
  const input = validateInput(raw);
  if (!Number.isSafeInteger(variation) || variation < 0)
    throw new LetterError("letter", "Choose a valid wording variation.");
  const variant = variation % 3;
  const jd = tokens(input.jobDescription);
  const facts = input.facts
    .split(/\n+/u)
    .map((line) => line.replace(/^\s*[-*•]\s+/u, "").trim())
    .filter(Boolean);
  if (!facts.length)
    throw new LetterError("facts", "Provide at least one factual detail about yourself.");
  const ranked = facts
    .map((text, index) => ({
      text,
      index,
      matches: [...tokens(text)].filter((term) => jd.has(term)),
    }))
    .sort((a, b) => b.matches.length - a.matches.length || a.index - b.index);
  const count = input.length === "short" ? 2 : input.length === "standard" ? 4 : ranked.length;
  const selected = ranked.slice(0, count);
  const tone = wording[input.tone];
  const greeting = input.recipient ? `Dear ${input.recipient},` : "Dear Hiring Team,";
  const body = factParagraphs(
    selected.map((fact) => fact.text),
    input.length,
  );
  const reference =
    input.length !== "short" && selected.length > 1
      ? roleReference(
          selected.map((fact) => fact.text),
          jd,
        )
      : "";
  if (reference) body[0] = `${reference} ${body[0]}`;
  const paragraphs = [
    input.contact,
    input.subject ? `Subject: ${input.subject}` : "",
    greeting,
    `${tone.intro[variant](input.jobTitle, input.company)} ${input.length === "short" ? intent[input.experience].short : intent[input.experience].full}`,
    input.motivation,
    ...body,
    input.length === "short" ? tone.shortClosing[variant] : tone.closing[variant],
    `${tone.signoff},\n${input.fullName}`,
  ].filter(Boolean);
  const text = validateLetter(paragraphs.join("\n\n"));
  const notices = [
    "Review the draft for accuracy before applying. Matching uses exact words and technical terms, not semantic understanding.",
  ];
  if (!input.jobDescription)
    notices.push(
      "No job description was supplied. Add one to prioritize matching candidate facts.",
    );
  else if (!selected.some((fact) => fact.matches.length))
    notices.push(
      "No exact keyword matches were found. No employer requirements have been added as your qualifications.",
    );
  const omitted = ranked.length - selected.length;
  if (omitted)
    notices.push(
      `${omitted} candidate detail(s) are not included for this length. Choose Detailed to include all supplied details.`,
    );
  const minimum = { short: 80, standard: 140, detailed: 240 }[input.length];
  if (wordCount(text) < minimum)
    notices.push(
      "The draft is shorter because the supplied details are limited. Add verified examples for a fuller letter; no facts have been invented.",
    );
  if (wordCount(text) > { short: 200, standard: 350, detailed: 500 }[input.length])
    notices.push(
      "Supplied facts are kept intact, so the draft exceeds the suggested length. Edit your facts or the letter if needed.",
    );
  return {
    text,
    variation: variant,
    usedFacts: selected.map((fact) => fact.text),
    totalFacts: facts.length,
    notices,
  };
}
export type GeneratedLetter = ReturnType<typeof generateLetter>;
