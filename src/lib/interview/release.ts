import { allQuestions, hrQuestions, REVIEW_DATE, subjects, technicalQuestions } from "./questions";
import { guides, roles } from "./learning";

export interface InterviewBuildMode {
  PROD: boolean;
  MODE: string;
}

// Explicitly approved educational pages only. Adding a topic does not activate it.
const approvedSubjects = ["javascript", "sql", "python"];
const approvedRoles = ["software-developer", "data-analyst", "data-engineer", "business-analyst"];
const approvedGuides = [
  "prepare-with-a-plan",
  "answer-with-star",
  "technical-think-aloud",
  "interview-day-checklist",
];
const reviewed = (items: readonly { reviewed: string }[]) =>
  items.length > 0 && items.every((item) => item.reviewed === REVIEW_DATE);

export const interviewEducationPages = [
  { path: "/interview-preparation", reviewed: REVIEW_DATE },
  ...(reviewed(hrQuestions) ? [{ path: "/interview-preparation/hr", reviewed: REVIEW_DATE }] : []),
  ...subjects
    .filter(
      (subject) =>
        approvedSubjects.includes(subject.slug) &&
        reviewed(technicalQuestions.filter((q) => q.topic === subject.slug)),
    )
    .map((subject) => ({
      path: `/interview-preparation/technical/${subject.slug}`,
      reviewed: REVIEW_DATE,
    })),
  ...roles
    .filter(
      (role) =>
        approvedRoles.includes(role.slug) &&
        role.questionIds.length > 0 &&
        role.questionIds.every((id) =>
          allQuestions.some((q) => q.id === id && q.reviewed === REVIEW_DATE),
        ),
    )
    .map((role) => ({ path: `/interview-preparation/roles/${role.slug}`, reviewed: REVIEW_DATE })),
  ...guides
    .filter(
      (guide) =>
        approvedGuides.includes(guide.slug) &&
        guide.reviewed === REVIEW_DATE &&
        guide.sections.length > 0 &&
        guide.sections.every((section) => section.paragraphs.length > 0),
    )
    .map((guide) => ({
      path: `/interview-preparation/guides/${guide.slug}`,
      reviewed: guide.reviewed,
    })),
];

export function interviewIndexable(path: string, mode: InterviewBuildMode) {
  return (
    mode.PROD === true &&
    mode.MODE === "production" &&
    interviewEducationPages.some((page) => page.path === path)
  );
}

export function interviewSitemapPages(mode: InterviewBuildMode) {
  return interviewEducationPages.filter((page) => interviewIndexable(page.path, mode));
}
