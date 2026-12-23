import type { BlogAuthor, BlogCategory } from "@/lib/blog/model";

export const blogCategories: readonly BlogCategory[] = [
  {
    id: "resume-writing",
    name: "Resume Writing",
    description: "Present genuine skills and experience clearly.",
    icon: "resume",
  },
  {
    id: "job-search-strategies",
    name: "Job Search Strategies",
    description: "Build a deliberate, verifiable application process.",
    icon: "search",
  },
  {
    id: "interview-preparation",
    name: "Interview Preparation",
    description: "Make informed decisions about the interview process.",
    icon: "interview",
  },
  {
    id: "linkedin-personal-branding",
    name: "LinkedIn & Personal Branding",
    description: "Explain your professional direction without exaggeration.",
    icon: "profile",
  },
  {
    id: "fresher-career-guidance",
    name: "Fresher Career Guidance",
    description: "Compare early-career opportunities thoughtfully.",
    icon: "graduate",
  },
  {
    id: "job-scam-awareness",
    name: "Job Scam Awareness",
    description: "Verify opportunities and protect personal information.",
    icon: "shield",
  },
  {
    id: "salary-career-growth",
    name: "Salary & Career Growth",
    description: "Understand offers, pay components and trade-offs.",
    icon: "salary",
  },
];
// Authorship has not been confirmed. Do not infer a byline from the site owner.
export const blogAuthors: readonly BlogAuthor[] = [];
