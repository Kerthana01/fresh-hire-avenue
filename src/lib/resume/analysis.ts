// Pure, deterministic English-language heuristics. No I/O or candidate inference.
export const RESUME_LIMIT = 50_000;
export const DESCRIPTION_LIMIT = 30_000;
export const RUBRIC_VERSION = "1.0";

// Aliases are explicit equivalences for text matching, not proficiency claims.
export const SKILL_ALIASES: Record<string, readonly string[]> = {
  JavaScript: ["javascript", "js"],
  TypeScript: ["typescript", "ts"],
  "Node.js": ["node.js", "nodejs", "node js"],
  React: ["react", "react.js", "reactjs"],
  Python: ["python"],
  Java: ["java"],
  "C++": ["c++", "cpp"],
  "C#": ["c#", "csharp", "c sharp"],
  ".NET": [".net", "dotnet", "dot net"],
  SQL: ["sql", "structured query language"],
  PostgreSQL: ["postgresql", "postgres"],
  HTML: ["html", "html5"],
  CSS: ["css", "css3"],
  Git: ["git"],
  Docker: ["docker"],
  Kubernetes: ["kubernetes", "k8s"],
  AWS: ["aws", "amazon web services"],
  Azure: ["azure", "microsoft azure"],
  "Google Cloud": ["google cloud", "gcp"],
  Excel: ["excel", "microsoft excel"],
  "Power BI": ["power bi", "powerbi"],
  Tableau: ["tableau"],
  "Machine learning": ["machine learning", "ml"],
  "Data analysis": ["data analysis", "data analytics"],
  "Project management": ["project management"],
  Communication: ["communication", "communications"],
  Teamwork: ["teamwork", "team work"],
  Salesforce: ["salesforce"],
  Figma: ["figma"],
};

const EXCLUDED = new Set(
  (
    "age aged gender sex male female man woman men women race racial ethnicity ethnic religion religious caste " +
    "nationality national citizen citizenship marital married unmarried single disability disabled disabilities " +
    "pregnancy pregnant orientation sexual transgender nonbinary birth born dob veteran veterans indian india " +
    "hindu muslim christian sikh buddhist jewish atheist white black asian straight gay lesbian bisexual " +
    "ethnicities ancestry creed colour color identity identities native language mother tongue years year old"
  ).split(" "),
);
const STOP = new Set(
  (
    "the and for with from that this your you our are will have has had not but all any can must should " +
    "would could into about their they them who which what when where how also such than then some more " +
    "other each both able ability looking seeking required requirement requirements preferred preference " +
    "candidate candidates role roles position positions job jobs company organisation organization " +
    "work working worked experience experienced skill skills strong excellent good knowledge understanding " +
    "including include includes using use used based team teams join opportunity opportunities minimum " +
    "maximum qualification qualifications apply application applications resume curriculum vitae " +
    "full time part month months day days responsibilities responsibility relevant equivalent proven"
  ).split(" "),
);

export function tokenize(text: string): string[] {
  return (
    text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/https?:\/\/\S+|\b[^\s@]+@[^\s@]+\.[^\s@]+/g, " ")
      .match(/\.net\b|[\p{L}\p{N}]+(?:[.+#][\p{L}\p{N}]+)*(?:\+\+|#)?/gu) ?? []
  );
}

function occurrences(tokens: string[], phrase: string[]): number[] {
  const starts: number[] = [];
  for (let i = 0; i <= tokens.length - phrase.length; i++) {
    if (phrase.every((word, offset) => tokens[i + offset] === word)) starts.push(i);
  }
  return starts;
}

export interface Breakdown {
  key: "skills" | "keywords" | "structure";
  label: string;
  weight: number;
  score: number | null;
  matched: string[];
  missing: string[];
}
export interface Analysis {
  status: "ready" | "insufficient";
  score: number | null;
  version: string;
  message: string;
  components: Breakdown[];
  recommendations: string[];
}

// N/A is excluded from the denominator, never awarded free points.
export function weightedScore(components: Pick<Breakdown, "weight" | "score">[]): number | null {
  const applicable = components.filter((item) => item.score !== null);
  const weight = applicable.reduce((sum, item) => sum + item.weight, 0);
  if (!weight) return null;
  return Math.round(
    applicable.reduce(
      (sum, item) => sum + item.weight * Math.max(0, Math.min(100, item.score!)),
      0,
    ) / weight,
  );
}

function breakdown(
  key: Breakdown["key"],
  label: string,
  weight: number,
  matched: string[],
  missing: string[],
): Breakdown {
  const total = matched.length + missing.length;
  return {
    key,
    label,
    weight,
    score: total ? (100 * matched.length) / total : null,
    matched,
    missing,
  };
}

export function analyzeResume(resume: string, description: string): Analysis {
  if (typeof resume !== "string" || typeof description !== "string")
    throw new Error("Invalid analysis input.");
  if (resume.length > RESUME_LIMIT || description.length > DESCRIPTION_LIMIT)
    throw new Error("Input exceeds the supported limit.");
  const resumeTokens = tokenize(resume);
  // Conservatively omit demographic clauses, including their associated values.
  // Dictionary coverage is limited; this is not a semantic bias detector.
  const demographicContext =
    /\b(?:age|aged|gender|sex|male|female|race|racial|ethnicity|ethnic|religion|religious|caste|nationality|citizenship|marital|married|unmarried|disability|disabled|disabilities|pregnancy|pregnant|sexual|transgender|nonbinary|dob|veteran|hindu|muslim|christian|sikh|buddhist|jewish|atheist|gay|lesbian|bisexual)\b|\b\d+\s*years?\s*old\b/i;
  const matchingDescription = description
    .split(/[\n;!?]|\.(?=\s|$)/)
    .filter((clause) => !demographicContext.test(clause))
    .join("\n");
  const jobTokens = tokenize(matchingDescription);
  const covered = new Set<number>();
  const skills = { matched: [] as string[], missing: [] as string[] };
  for (const [skill, aliases] of Object.entries(SKILL_ALIASES)) {
    let requested = false;
    for (const alias of aliases) {
      const phrase = tokenize(alias);
      for (const start of occurrences(jobTokens, phrase)) {
        requested = true;
        phrase.forEach((_, offset) => covered.add(start + offset));
      }
    }
    if (requested) {
      const found = aliases.some((alias) => occurrences(resumeTokens, tokenize(alias)).length > 0);
      skills[found ? "matched" : "missing"].push(skill);
    }
  }
  const terms = [
    ...new Set(
      jobTokens.filter(
        (term, index) =>
          !covered.has(index) &&
          term.length >= 3 &&
          !/^\d+$/.test(term) &&
          !STOP.has(term) &&
          !EXCLUDED.has(term),
      ),
    ),
  ].slice(0, 80);
  const resumeSet = new Set(resumeTokens);
  const keywordMatches = terms.filter((term) => resumeSet.has(term));
  const keywordMisses = terms.filter((term) => !resumeSet.has(term));
  const meaningful = terms.length + skills.matched.length + skills.missing.length;
  if (resumeTokens.length < 30 || jobTokens.length < 20 || meaningful < 5) {
    return {
      status: "insufficient",
      score: null,
      version: RUBRIC_VERSION,
      message:
        "Add at least 30 words of resume text and 20 words of job description, including at least five distinct relevant terms or skills.",
      components: [],
      recommendations: [],
    };
  }
  const checks: [string, boolean][] = [
    [
      "Contact information detected",
      /[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?\d[\s().-]*){8,}/i.test(resume),
    ],
    [
      "Skills section detected",
      /(?:^|\n)\s*(?:technical\s+|key\s+|core\s+)?skills\s*[:\n]/i.test(resume),
    ],
    [
      "Education section detected",
      /(?:^|\n)\s*(?:education|academic qualifications)\s*[:\n]/i.test(resume),
    ],
    [
      "Experience or projects section detected",
      /(?:^|\n)\s*(?:(?:work |professional )?experience|(?:personal |academic )?projects)\s*[:\n]/i.test(
        resume,
      ),
    ],
  ];
  const components = [
    breakdown("skills", "Explicit skills alignment", 50, skills.matched, skills.missing),
    breakdown("keywords", "Other relevant keywords", 30, keywordMatches, keywordMisses),
    breakdown(
      "structure",
      "Observable structure and content",
      20,
      checks.filter(([, found]) => found).map(([label]) => label),
      checks.filter(([, found]) => !found).map(([label]) => label),
    ),
  ];
  const recommendations = [
    ...(skills.missing.length
      ? [
          "Some requested skill terms were not detected. If accurate, describe where you used those skills; do not add qualifications you do not have.",
        ]
      : []),
    ...(keywordMisses.length
      ? [
          "Review missing job-description terms. Where relevant and truthful, explain your related responsibilities or projects in your own words.",
        ]
      : []),
    ...(checks.some(([, found]) => !found)
      ? [
          "Some basic sections or contact markers were not detected. Use clear headings; projects are a valid alternative to employment history.",
        ]
      : []),
    "Support statements with truthful examples. Keyword presence does not demonstrate proficiency, and repetition does not improve this score.",
  ];
  return {
    status: "ready",
    score: weightedScore(components),
    version: RUBRIC_VERSION,
    message:
      "An estimate based on explicit text matches and basic content signals, not an employer's ATS result.",
    components,
    recommendations,
  };
}
