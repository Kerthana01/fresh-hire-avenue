// Public/production activation remains disabled. Local authenticated access is separate.
export const DASHBOARD_LIVE_ACCESS = false;
export function developmentDashboardNavigationAllowed(mode: {
  DEV?: boolean;
  PROD?: boolean;
  MODE?: string;
}) {
  return mode.DEV === true && mode.PROD === false && mode.MODE === "development";
}
export interface DashboardEnvironment {
  DEV: boolean;
  MODE: string;
  hostname: string;
  port: string;
}
export function developmentDashboardAllowed(env: DashboardEnvironment) {
  return (
    env.DEV === true &&
    env.MODE === "development" &&
    env.hostname === "127.0.0.1" &&
    env.port === "8080"
  );
}
export const DASHBOARD_PATHS = [
  "/dashboard",
  "/dashboard/saved-jobs",
  "/dashboard/applications",
  "/dashboard/profile",
  "/dashboard/tools",
] as const;
export type DashboardPath = (typeof DASHBOARD_PATHS)[number];
export const STATUSES = [
  "saved",
  "applied",
  "shortlisted",
  "interview_scheduled",
  "offer_received",
  "accepted",
  "rejected",
  "withdrawn",
] as const;
export type ApplicationStatus = (typeof STATUSES)[number];
export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  saved: "Saved",
  applied: "Applied",
  shortlisted: "Shortlisted",
  interview_scheduled: "Interview scheduled",
  offer_received: "Offer received",
  accepted: "Accepted",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};
export const CAREER_LEVELS = [
  "student",
  "fresher",
  "internship",
  "experienced",
  "career_switcher",
] as const;
export interface Profile {
  user_id: string;
  display_name: string | null;
  career_level: string | null;
  preferred_roles: string | null;
  preferred_locations: string | null;
  skills: string | null;
  created_at: string;
  updated_at: string;
}
export type ProfileInput = Pick<
  Profile,
  "display_name" | "career_level" | "preferred_roles" | "preferred_locations" | "skills"
>;
export interface Application {
  id: string;
  user_id: string;
  job_id: string | null;
  job_title: string;
  company_name: string;
  application_date: string | null;
  status: ApplicationStatus;
  interview_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}
export type ApplicationInput = Pick<
  Application,
  "job_title" | "company_name" | "application_date" | "status" | "interview_at" | "notes"
>;
export interface PublishedJob {
  id: string;
  slug: string;
  company_name: string;
  company_logo: string | null;
  job_title: string;
  location: string | null;
  experience: string | null;
  salary: string | null;
  created_at: string;
  is_featured: boolean;
}
export interface SavedJob {
  user_id: string;
  job_id: string;
  created_at: string;
}
export interface DashboardData {
  profile: Profile | null;
  saved: SavedJob[];
  applications: Application[];
  published: PublishedJob[];
}
export const EMPTY_PROFILE: ProfileInput = {
  display_name: null,
  career_level: null,
  preferred_roles: null,
  preferred_locations: null,
  skills: null,
};
export const EMPTY_APPLICATION: ApplicationInput = {
  job_title: "",
  company_name: "",
  application_date: null,
  status: "saved",
  interview_at: null,
  notes: null,
};

export function safeDashboardReturn(value: unknown): DashboardPath | null {
  return typeof value === "string" && DASHBOARD_PATHS.some((path) => path === value)
    ? (value as DashboardPath)
    : null;
}
export function dashboardQueryKey(userId: string, generation: number) {
  return ["dashboard", userId, generation, "snapshot"] as const;
}
function text(value: unknown, max: number, required = false): string | null {
  if (value == null && !required) return null;
  if (typeof value !== "string" || value.length > max || (required && !value.trim()))
    throw Error("Check the highlighted field limits.");
  return value.trim() || null;
}
function date(value: unknown, timestamp: boolean): string | null {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value)))
    throw Error("Enter a valid date.");
  if (
    !timestamp &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(value) || new Date(value).toISOString().slice(0, 10) !== value)
  )
    throw Error("Enter a valid date.");
  return timestamp ? new Date(value).toISOString() : value;
}
export function validateProfile(value: ProfileInput): ProfileInput {
  const level = text(value.career_level, 30);
  if (level && !CAREER_LEVELS.some((item) => item === level)) throw Error("Choose a career level.");
  return {
    display_name: text(value.display_name, 120),
    career_level: level,
    preferred_roles: text(value.preferred_roles, 500),
    preferred_locations: text(value.preferred_locations, 500),
    skills: text(value.skills, 1000),
  };
}
export function validateApplication(value: ApplicationInput): ApplicationInput {
  if (!STATUSES.includes(value.status)) throw Error("Choose a valid status.");
  return {
    job_title: text(value.job_title, 200, true)!,
    company_name: text(value.company_name, 200, true)!,
    application_date: date(value.application_date, false),
    status: value.status,
    interview_at: date(value.interview_at, true),
    notes: text(value.notes, 4000),
  };
}
export function dashboardStats(data: DashboardData) {
  return {
    saved: data.saved.length,
    applications: data.applications.length,
    interviews: data.applications.filter((a) => a.status === "interview_scheduled").length,
    offers: data.applications.filter((a) => a.status === "offer_received").length,
  };
}
export function filterApplications(rows: Application[], search: string, status: string) {
  const term = search.trim().toLocaleLowerCase();
  return rows
    .filter(
      (row) =>
        (!status || row.status === status) &&
        `${row.job_title} ${row.company_name}`.toLocaleLowerCase().includes(term),
    )
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id));
}
export function publishedJobHref(job: PublishedJob): string {
  return `/jobs/${encodeURIComponent(job.slug)}`;
}
