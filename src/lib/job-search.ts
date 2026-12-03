import { z } from "zod";

export const MAX_JOB_SEARCH_LENGTH = 160;
export const JOB_SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "company", label: "Company A–Z" },
] as const;

const optionalText = z.preprocess(
  (value) => (typeof value === "string" && !value.trim() ? undefined : value),
  z
    .string()
    .trim()
    .max(MAX_JOB_SEARCH_LENGTH)
    .regex(/^[^\p{Cc}]*$/u)
    .optional(),
);

export const jobSearchSchema = z.object({
  q: optionalText,
  category: optionalText,
  location: optionalText,
  experience: optionalText,
  sort: z.enum(["newest", "oldest", "company"]).catch("newest").default("newest"),
  // Accept ordinary URL strings, without accepting hexadecimal, fractions or huge offsets.
  page: z.preprocess(
    (value) => (typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value),
    z.number().int().min(1).max(1_000_000).default(1).catch(1),
  ),
});

export type JobSearch = z.output<typeof jobSearchSchema>;
export type JobSort = JobSearch["sort"];
export type JobFilterValues = Pick<JobSearch, "category" | "location" | "experience">;

export function normalizeJobSearch(input: unknown): JobSearch {
  return jobSearchSchema.parse(input);
}

export function changeJobSearch(current: JobSearch, changes: Partial<JobSearch>): JobSearch {
  return normalizeJobSearch({ ...current, ...changes, page: 1 });
}

export function jobSortOrder(sort: JobSort) {
  return {
    column: sort === "company" ? "company_name" : "created_at",
    ascending: sort !== "newest",
  } as const;
}

// Literal, case-insensitive substring search using PostgREST's imatch operator.
// Unlike LIKE, regex matching does not reinterpret literal '*' as '%' aliases.
// Escape regex metacharacters, then quote for PostgREST's independent URL grammar.
// The SDK performs URL encoding; do not pre-encode this quoted value.
export function literalJobTextFilter(value: string): string {
  const text = optionalText.parse(value);
  if (!text) throw new Error("A nonempty search value is required.");
  const literal = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return JSON.stringify(literal);
}
