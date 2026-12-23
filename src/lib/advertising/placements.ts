import type { ManualFormat, ManualPosition, Placement } from "./config";

export function isPreviewPagination(search: string, placement: Placement): boolean {
  if (placement !== "job-results" || !search.startsWith("?")) return false;
  const params = new URL("http://127.0.0.1/" + search).searchParams;
  const keys = [...params.keys()];
  return (
    keys.length > 0 &&
    keys.every((key) => {
      if (params.getAll(key).length !== 1) return false;
      const value = params.get(key) ?? "";
      return key === "page"
        ? /^[1-9][0-9]{0,5}$/.test(value)
        : key === "sort" && ["newest", "oldest", "company"].includes(value);
    })
  );
}

// Conservative Career Alerts layout heuristics, not Google approval requirements.
// Counts describe only content already rendered on the current page, never global totals.
export function validContentCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 100000;
}
export function feedPlacementBudget(items: unknown, homepage = false): number {
  return validContentCount(items)
    ? Math.max(0, Math.min(3, Math.floor((items - (homepage ? 0 : 2)) / 6)))
    : 0;
}
// Inert local layout previews use a smaller footprint; these are never live-ad budgets.
export function previewFeedBreaks(
  items: number,
): { afterItem: number; position: ManualPosition }[] {
  if (!validContentCount(items) || items === 0) return [];
  const indexes = items < 8 ? [items - 1] : items < 16 ? [3, items - 1] : [5, 11, items - 1];
  return indexes.flatMap((afterItem, index) => {
    const position = ([1, 2, 3] as const)[index];
    return position ? [{ afterItem, position }] : [];
  });
}
export function articleWordCount(text: string): number {
  return (
    text
      .replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<[^>]*>/g, " ")
      .replace(/&(?:nbsp|[a-z]+);|&#(?:x[0-9a-f]+|[0-9]+);/gi, " ")
      .match(/[\p{L}\p{N}]+(?:[’'.+-][\p{L}\p{N}]+)*/gu) ?? []
  ).length;
}
export type ArticleAdBreak = {
  afterSection: number;
  position: ManualPosition;
  wordsBefore: number;
};
export function articleAdBreaks(sections: readonly string[]): ArticleAdBreak[] {
  const counts = sections.map(articleWordCount);
  const breaks: ArticleAdBreak[] = [];
  let words = 0,
    sinceWords = 0,
    sinceSections = 0;
  for (let index = 0; index < counts.length - 1; index++) {
    words += counts[index];
    sinceWords += counts[index];
    if (counts[index]) sinceSections++;
    // Leave a substantial final section between the final ad and end-of-article controls.
    if (
      breaks.length < 3 &&
      sinceWords >= 450 &&
      sinceSections >= 2 &&
      counts.slice(index + 1).reduce((a, b) => a + b, 0) >= 200
    ) {
      const position = ([1, 2, 3] as const)[breaks.length];
      if (position) breaks.push({ afterSection: index, position, wordsBefore: words });
      sinceWords = 0;
      sinceSections = 0;
    }
  }
  return breaks;
}
export function previewArticleBreaks(sections: readonly string[]): ArticleAdBreak[] {
  const counts = sections.map(articleWordCount);
  const total = counts.reduce((a, b) => a + b, 0);
  const breaks: ArticleAdBreak[] = [];
  let words = 0;
  let sinceWords = 0;
  // Compact placeholders remain between complete sections, with readable content on both sides.
  const interval = total < 120 ? 20 : total < 360 ? 60 : 180;
  const tail = total < 120 ? 20 : 60;
  const limit = total < 360 ? 1 : 3;
  for (let index = 0; index < counts.length - 1; index++) {
    words += counts[index];
    sinceWords += counts[index];
    if (
      breaks.length < limit &&
      counts[index] > 0 &&
      sinceWords >= interval &&
      total - words >= tail
    ) {
      const position = ([1, 2, 3] as const)[breaks.length];
      if (!position) break;
      breaks.push({ afterSection: index, position, wordsBefore: words });
      sinceWords = 0;
    }
  }
  return breaks;
}
export function manualFormat(placement: Placement, position: ManualPosition = 1): ManualFormat {
  if (placement === "job-description" || placement === "blog-article") return "in-article";
  if (placement === "job-results" || placement === "company-content") return "in-feed";
  return position === 1 ? "in-feed" : "display";
}
