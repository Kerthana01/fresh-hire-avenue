export const THUMBNAIL_TEMPLATES = [
  {
    id: "it",
    name: "IT & technology",
    description: "Clean geometry · connected systems",
    tone: "dark",
    accent: "#00b77a",
  },
  {
    id: "freshers",
    name: "Fresher opportunities",
    description: "Progression · a clear next step",
    tone: "light",
    accent: "#00845a",
  },
  {
    id: "finance",
    name: "Finance & banking",
    description: "Financial charts · precise geometry",
    tone: "dark",
    accent: "#95d6c5",
  },
  {
    id: "support",
    name: "Customer support",
    description: "Conversation shapes · connected support",
    tone: "dark",
    accent: "#a4f4cf",
  },
  {
    id: "internships",
    name: "Internships",
    description: "Branching paths · professional growth",
    tone: "light",
    accent: "#007c60",
  },
] as const;
export type ThumbnailTemplate = (typeof THUMBNAIL_TEMPLATES)[number]["id"];
export type ThumbnailFormat = "website" | "social";
export interface ThumbnailFacts {
  company_name: string;
  job_title: string;
  location?: string | null;
  experience?: string | null;
}
export const THUMBNAIL_SIZES = {
  website: { width: 1200, height: 675, label: "Website · 1200 × 675" },
  social: { width: 1080, height: 1080, label: "Social · 1080 × 1080" },
} as const;
// Drawing limits only. Never change the stored form or job record.
export function thumbnailFacts(input: ThumbnailFacts) {
  let abbreviated = false;
  const clean = (value: string | null | undefined) => {
    const raw = typeof value === "string" ? value : "";
    const characters = Array.from(
      Array.from(raw.slice(0, 8192), (character) => {
        const code = character.codePointAt(0) ?? 0;
        return code < 32 || code === 127 ? " " : character;
      })
        .join("")
        .replace(/\s+/g, " ")
        .trim(),
    );
    if (characters.length > 1000 || raw.length > 8192) abbreviated = true;
    return (
      characters.slice(0, 1000).join("") +
      (characters.length > 1000 || raw.length > 8192 ? "…" : "")
    );
  };
  const facts = {
    company_name: clean(input.company_name),
    job_title: clean(input.job_title),
    location: clean(input.location),
    experience: clean(input.experience),
  };
  return { facts, abbreviated };
}
export function suggestedTemplate(input: ThumbnailFacts): ThumbnailTemplate {
  const role = input.job_title.slice(0, 2000).toLowerCase();
  const experience = (input.experience ?? "").slice(0, 2000).toLowerCase();
  if (/\bintern(?:ship)?s?\b/.test(role)) return "internships";
  if (
    /\b(customer|client|technical)\s+(support|service)|\bhelp\s?desk\b|\bcall\s+cent(?:er|re)\b/.test(
      role,
    )
  )
    return "support";
  if (/\b(financ\w*|accountant|accounting|banking|audit\w*|taxation|payroll)\b/.test(role))
    return "finance";
  if (/\b(fresher|graduate|entry[- ]level)s?\b/.test(role + " " + experience)) return "freshers";
  return "it";
}
export function thumbnailKey(
  input: ThumbnailFacts,
  template: ThumbnailTemplate,
  format: ThumbnailFormat,
) {
  return JSON.stringify([
    template,
    format,
    input.company_name,
    input.job_title,
    input.location ?? "",
    input.experience ?? "",
  ]);
}
export function thumbnailFilename(
  input: ThumbnailFacts,
  template: ThumbnailTemplate,
  format: ThumbnailFormat,
  mime: "image/png" | "image/webp",
) {
  const label =
    `${input.company_name}-${input.job_title}`
      .slice(0, 500)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70)
      .replace(/-+$/, "") || "job";
  return `career-alerts-${label}-${template}-${format}.${mime === "image/png" ? "png" : "webp"}`;
}
export interface TextLayout {
  lines: string[];
  fontSize: number;
  lineHeight: number;
  abbreviated: boolean;
}
export function fitThumbnailText(
  text: string,
  width: number,
  maxLines: number,
  maxSize: number,
  minSize: number,
  measure: (value: string, size: number) => number,
): TextLayout {
  const wrap = (size: number) => {
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(" ")) {
      const candidate = line ? line + " " + word : word;
      if (measure(candidate, size) <= width) {
        line = candidate;
        continue;
      }
      if (line) {
        lines.push(line);
        line = "";
      }
      for (const character of Array.from(word)) {
        if (line && measure(line + character, size) > width) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    if (line) lines.push(line);
    return lines;
  };
  for (let size = maxSize; size >= minSize; size -= 2) {
    const lines = wrap(size);
    if (lines.length <= maxLines)
      return { lines, fontSize: size, lineHeight: size * 1.13, abbreviated: false };
  }
  const lines = wrap(minSize).slice(0, maxLines);
  let last = Array.from(lines.at(-1) ?? "");
  while (last.length && measure(last.join("") + "…", minSize) > width) last = last.slice(0, -1);
  lines[lines.length - 1] = last.join("").trimEnd() + "…";
  return { lines, fontSize: minSize, lineHeight: minSize * 1.13, abbreviated: true };
}
