/** Shared presentation only: job fields and employer-provided text stay unchanged. */
export const JOB_ARTICLE_HEADINGS = {
  job_description: "Explore This Career Opportunity",
  responsibilities: "What You'll Do in This Role",
  eligibility: "Is This Opportunity Right for You?",
  qualification: "Educational Background You'll Need",
  skills: "Skills That Can Help You Succeed",
  selection_process: "What to Expect During Recruitment",
  salary: "Compensation and Career Benefits",
  application_process: "Your Step-by-Step Application Guide",
  interview_preparation: "How to Prepare for This Opportunity",
  additional_information: "What Candidates Should Know",
  source: "Official Vacancy Information",
} as const;

export type JobHeadingKey = keyof typeof JOB_ARTICLE_HEADINGS;

export interface CustomSection {
  title: string;
  content: string;
  // Heading-only records use the existing JSON field, not a new database column.
  headingFor?: JobHeadingKey;
}

const LEGACY_HEADINGS: Record<string, JobHeadingKey> = {
  "job description": "job_description",
  responsibilities: "responsibilities",
  "key responsibilities": "responsibilities",
  eligibility: "eligibility",
  "eligibility criteria": "eligibility",
  qualification: "qualification",
  skills: "skills",
  "required skills": "skills",
  "selection process": "selection_process",
  salary: "salary",
  "salary details": "salary",
  "application process": "application_process",
  "interview preparation": "interview_preparation",
  "additional information": "additional_information",
  source: "source",
};

export const JOB_BODY_SECTIONS = [
  { key: "job_description", id: "job-description" },
  { key: "responsibilities", id: "responsibilities" },
  { key: "skills", id: "skills" },
  { key: "eligibility", id: "eligibility" },
  { key: "qualification", id: "qualification" },
  { key: "salary", id: "salary" },
  { key: "selection_process", id: "selection" },
] as const;

export function normalizeSections(raw: unknown): CustomSection[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((section): CustomSection[] => {
    if (!section || typeof section !== "object") return [];
    const title = "title" in section && typeof section.title === "string" ? section.title : "";
    const content =
      "content" in section && typeof section.content === "string" ? section.content : "";
    if (
      "headingFor" in section &&
      typeof section.headingFor === "string" &&
      Object.hasOwn(JOB_ARTICLE_HEADINGS, section.headingFor) &&
      !content
    ) {
      const headingFor = Object.keys(JOB_ARTICLE_HEADINGS).find(
        (key): key is JobHeadingKey => key === section.headingFor,
      );
      if (headingFor) return [{ title, content, headingFor }];
    }
    return [{ title, content }];
  });
}

export function customJobSections(raw: unknown): CustomSection[] {
  return normalizeSections(raw).filter((section) => !section.headingFor);
}

export function jobHeading(raw: unknown, key: JobHeadingKey): string {
  const override = normalizeSections(raw)
    .reverse()
    .find((section) => section.headingFor === key);
  return override?.title.trim() || JOB_ARTICLE_HEADINGS[key];
}

export function withJobHeading(raw: unknown, key: JobHeadingKey, title: string): CustomSection[] {
  const sections = normalizeSections(raw).filter((section) => section.headingFor !== key);
  if (title.trim() && title.trim() !== JOB_ARTICLE_HEADINGS[key])
    sections.push({ title, content: "", headingFor: key });
  return sections;
}

export function withCustomJobSections(raw: unknown, next: CustomSection[]): CustomSection[] {
  return [
    ...next.filter((section) => !section.headingFor),
    ...normalizeSections(raw).filter((section) => section.headingFor),
  ];
}

export function customJobHeading(title: string): string {
  const normalized = title.trim().replace(/\s+/g, " ").toLowerCase();
  return Object.hasOwn(LEGACY_HEADINGS, normalized)
    ? JOB_ARTICLE_HEADINGS[LEGACY_HEADINGS[normalized]]
    : title;
}

export interface JobArticleSection {
  id: string;
  title: string;
  body: string;
  richText?: boolean;
}

type JobArticleFields = Partial<
  Record<(typeof JOB_BODY_SECTIONS)[number]["key"], string | null>
> & {
  custom_sections?: unknown;
};

export function jobArticleSections(job: JobArticleFields): JobArticleSection[] {
  const standard = JOB_BODY_SECTIONS.flatMap(({ key, id }) => {
    const body = job[key];
    return body?.trim() ? [{ id, title: jobHeading(job.custom_sections, key), body }] : [];
  });
  const custom = customJobSections(job.custom_sections)
    .filter((section) => section.title.trim() && visibleSectionText(section.content))
    .map((section, index) => ({
      id: "custom-" + index,
      title: customJobHeading(section.title),
      body: section.content,
      richText: true,
    }));
  return [...standard, ...custom];
}

function visibleSectionText(html: string): string {
  return html
    .replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;|&#x0*a0;/gi, " ")
    .trim();
}
