import {
  type ApplicationInput,
  type DashboardData,
  type ProfileInput,
  EMPTY_PROFILE,
  validateApplication,
  validateProfile,
} from "./model";

export type DashboardCommand =
  | { kind: "profile"; values: ProfileInput }
  | { kind: "profile-delete" }
  | { kind: "save"; jobId: string }
  | { kind: "unsave"; jobId: string }
  | { kind: "add"; values: ApplicationInput; jobId: string | null }
  | { kind: "edit"; id: string; values: ApplicationInput }
  | { kind: "delete"; id: string };
export interface Receipt {
  id: string;
  affected: number;
}
export interface DashboardRepository {
  read(userId: string, signal: AbortSignal): Promise<DashboardData>;
  mutate(userId: string, command: DashboardCommand, signal: AbortSignal): Promise<Receipt>;
}
export const PREVIEW_A = "10000000-0000-4000-8000-000000000001";
export const PREVIEW_B = "10000000-0000-4000-8000-000000000002";
const exampleJob = {
  id: "20000000-0000-4000-8000-000000000001",
  slug: "fictional-preview-only",
  company_name: "Example Company · fictional",
  company_logo: null,
  job_title: "Graduate Developer · preview",
  location: "Bengaluru",
  experience: "Fresher",
  salary: null,
  created_at: "2026-12-01T09:00:00Z",
  is_featured: false,
};
export function createPreviewRepository(): DashboardRepository {
  let sequence = 10;
  const records = new Map<string, DashboardData>();
  const copy = <T>(value: T): T => structuredClone(value);
  const initial = (userId: string): DashboardData =>
    userId === PREVIEW_A
      ? {
          profile: {
            ...EMPTY_PROFILE,
            user_id: userId,
            display_name: "Alex · fictional profile",
            career_level: "fresher",
            created_at: "2026-12-01T09:00:00Z",
            updated_at: "2026-12-01T09:00:00Z",
          },
          published: [exampleJob],
          saved: [
            { user_id: userId, job_id: exampleJob.id, created_at: "2026-12-01T09:00:00Z" },
            { user_id: userId, job_id: "unavailable-preview", created_at: "2026-12-01T09:00:00Z" },
          ],
          applications: [
            {
              id: "30000000-0000-4000-8000-000000000001",
              user_id: userId,
              job_id: exampleJob.id,
              job_title: exampleJob.job_title,
              company_name: exampleJob.company_name,
              application_date: "2026-12-01",
              status: "applied",
              interview_at: null,
              notes: "Fictional application. Changes stay in this tab.",
              created_at: "2026-12-01T09:00:00Z",
              updated_at: "2026-12-01T09:00:00Z",
            },
          ],
        }
      : { profile: null, saved: [], applications: [], published: [exampleJob] };
  const check = (userId: string, signal: AbortSignal) => {
    signal.throwIfAborted();
    if (![PREVIEW_A, PREVIEW_B].includes(userId)) throw Error("Preview identity unavailable.");
  };
  const get = (userId: string) => {
    if (!records.has(userId)) records.set(userId, initial(userId));
    return records.get(userId)!;
  };
  return {
    async read(userId, signal) {
      check(userId, signal);
      await Promise.resolve();
      check(userId, signal);
      return copy(get(userId));
    },
    async mutate(userId, command, signal) {
      check(userId, signal);
      const data = copy(get(userId)),
        now = new Date().toISOString();
      let id = userId;
      if (command.kind === "profile-delete") {
        if (!data.profile) throw Error("Profile unavailable.");
        data.profile = null;
      } else if (command.kind === "profile")
        data.profile = {
          ...validateProfile(command.values),
          user_id: userId,
          created_at: data.profile?.created_at ?? now,
          updated_at: now,
        };
      else if (command.kind === "save") {
        id = command.jobId;
        if (!data.published.some((j) => j.id === id) || data.saved.some((s) => s.job_id === id))
          throw Error("This listing cannot be saved.");
        data.saved.push({ user_id: userId, job_id: id, created_at: now });
      } else if (command.kind === "unsave") {
        id = command.jobId;
        if (!data.saved.some((s) => s.job_id === id))
          throw Error("Removal could not be confirmed.");
        data.saved = data.saved.filter((s) => s.job_id !== id);
      } else if (command.kind === "add") {
        if (command.jobId && !data.published.some((j) => j.id === command.jobId))
          throw Error("This listing is unavailable.");
        id = `30000000-0000-4000-8000-${String(sequence++).padStart(12, "0")}`;
        data.applications.push({
          ...validateApplication(command.values),
          id,
          user_id: userId,
          job_id: command.jobId,
          created_at: now,
          updated_at: now,
        });
      } else {
        id = command.id;
        const row = data.applications.find((a) => a.id === id && a.user_id === userId);
        if (!row) throw Error("The application is unavailable.");
        if (command.kind === "delete")
          data.applications = data.applications.filter((a) => a.id !== id);
        else Object.assign(row, validateApplication(command.values), { updated_at: now });
      }
      signal.throwIfAborted();
      records.set(userId, data);
      return { id, affected: 1 };
    },
  };
}
