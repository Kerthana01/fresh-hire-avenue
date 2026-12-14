import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { APPROVED_DEVELOPMENT_ORIGIN } from "@/lib/supabase-dev-guard";
import {
  developmentDashboardAllowed,
  validateApplication,
  validateProfile,
  type DashboardEnvironment,
  type DashboardData,
} from "./model";
import type { DashboardCommand, DashboardRepository } from "./repository";

const PROFILE =
  "user_id,display_name,career_level,preferred_roles,preferred_locations,skills,created_at,updated_at";
const APPLICATION =
  "id,user_id,job_id,job_title,company_name,application_date,status,interview_at,notes,created_at,updated_at";
const PUBLISHED =
  "id,slug,company_name,company_logo,job_title,location,experience,salary,created_at,is_featured";
const PAGE = 500;
const MAX_RECORDS = 10000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function requireSafe(condition: unknown): asserts condition {
  if (!condition) throw Error("Dashboard operation could not be confirmed.");
}

// Browser-only adapter. All requests use the existing guarded singleton, never a service key.
export function createLiveDashboardRepository(
  client: SupabaseClient<Database>,
  env: DashboardEnvironment,
): DashboardRepository {
  function destination() {
    requireSafe(developmentDashboardAllowed(env));
    const origin: unknown = Reflect.get(client, "supabaseUrl");
    requireSafe(
      origin === APPROVED_DEVELOPMENT_ORIGIN || origin === APPROVED_DEVELOPMENT_ORIGIN + "/",
    );
  }
  destination();

  async function actor(userId: string, signal: AbortSignal) {
    destination();
    signal.throwIfAborted();
    requireSafe(uuid.test(userId));
    const session = await client.auth.getSession();
    requireSafe(
      !session.error &&
        session.data.session?.user.id === userId &&
        (session.data.session.expires_at ?? 0) * 1000 > Date.now(),
    );
    const token = session.data.session.access_token;
    const verified = await client.auth.getUser(token);
    requireSafe(!verified.error && verified.data.user?.id === userId);
    signal.throwIfAborted();
    async function check() {
      destination();
      signal.throwIfAborted();
      const current = await client.auth.getSession();
      requireSafe(
        !current.error &&
          current.data.session?.user.id === userId &&
          current.data.session.access_token === token &&
          (current.data.session.expires_at ?? 0) * 1000 > Date.now(),
      );
    }
    await check();
    return { token, check };
  }
  async function pages<T>(
    fetchPage: (
      offset: number,
    ) => PromiseLike<{ data: T[] | null; count: number | null; error: unknown }>,
    key: (row: T) => string,
    signal: AbortSignal,
  ): Promise<T[]> {
    const rows: T[] = [];
    const seen = new Set<string>();
    let total: number | null = null;
    do {
      signal.throwIfAborted();
      const result = await fetchPage(rows.length);
      requireSafe(!result.error && Array.isArray(result.data) && Number.isInteger(result.count));
      requireSafe(result.count !== null && result.count >= 0 && result.count <= MAX_RECORDS);
      requireSafe(total === null || total === result.count);
      total = result.count;
      for (const row of result.data) {
        const id = key(row);
        requireSafe(uuid.test(id) && !seen.has(id));
        seen.add(id);
        rows.push(row);
      }
      requireSafe(rows.length <= total && (rows.length === total || result.data.length > 0));
    } while (rows.length < total);
    return rows;
  }
  return {
    async read(userId, signal): Promise<DashboardData> {
      try {
        const auth = await actor(userId, signal);
        const profile = await client
          .from("user_profiles")
          .select(PROFILE)
          .eq("user_id", userId)
          .setHeader("Authorization", `Bearer ${auth.token}`)
          .abortSignal(signal)
          .maybeSingle();
        requireSafe(!profile.error && (!profile.data || profile.data.user_id === userId));
        const saved = await pages(
          (offset) =>
            client
              .from("saved_jobs")
              .select("user_id,job_id,created_at", { count: "exact" })
              .eq("user_id", userId)
              .order("created_at", { ascending: false })
              .order("job_id", { ascending: true })
              .range(offset, offset + PAGE - 1)
              .setHeader("Authorization", `Bearer ${auth.token}`)
              .abortSignal(signal),
          (row) => row.job_id,
          signal,
        );
        const applications = await pages(
          (offset) =>
            client
              .from("job_applications")
              .select(APPLICATION, { count: "exact" })
              .eq("user_id", userId)
              .order("updated_at", { ascending: false })
              .order("id", { ascending: true })
              .range(offset, offset + PAGE - 1)
              .setHeader("Authorization", `Bearer ${auth.token}`)
              .abortSignal(signal),
          (row) => row.id,
          signal,
        );
        requireSafe(
          saved.every((row) => row.user_id === userId) &&
            applications.every((row) => row.user_id === userId),
        );
        // No jobs-table fallback, including for administrators and unavailable bookmarks.
        const published = await pages(
          (offset) =>
            client
              .from("dashboard_published_jobs")
              .select(PUBLISHED, { count: "exact" })
              .order("created_at", { ascending: false })
              .order("id", { ascending: true })
              .range(offset, offset + PAGE - 1)
              .setHeader("Authorization", `Bearer ${auth.token}`)
              .abortSignal(signal),
          (row) => row.id,
          signal,
        );
        await auth.check();
        if (profile.data) validateProfile(profile.data);
        return {
          profile: profile.data,
          saved,
          published,
          applications: applications.map((row) => ({ ...row, ...validateApplication(row) })),
        };
      } catch {
        throw Error("Your dashboard could not be loaded. Please try again.");
      }
    },
    async mutate(userId, command: DashboardCommand, signal) {
      try {
        command = structuredClone(command);
        const auth = await actor(userId, signal);
        const authorization = `Bearer ${auth.token}`;
        let id = userId;
        if (command.kind === "profile") {
          const values = validateProfile(command.values);
          const previous = await client
            .from("user_profiles")
            .select("user_id")
            .eq("user_id", userId)
            .setHeader("Authorization", authorization)
            .abortSignal(signal)
            .maybeSingle();
          requireSafe(!previous.error && (!previous.data || previous.data.user_id === userId));
          await auth.check();
          const query = previous.data
            ? client.from("user_profiles").update(values).eq("user_id", userId)
            : client.from("user_profiles").insert({ user_id: userId, ...values });
          const result = await query
            .select(PROFILE)
            .setHeader("Authorization", authorization)
            .abortSignal(signal);
          requireSafe(
            !result.error && result.data?.length === 1 && result.data[0].user_id === userId,
          );
        } else if (command.kind === "profile-delete") {
          const result = await client
            .from("user_profiles")
            .delete()
            .eq("user_id", userId)
            .select("user_id")
            .setHeader("Authorization", authorization)
            .abortSignal(signal);
          requireSafe(
            !result.error && result.data?.length === 1 && result.data[0].user_id === userId,
          );
        } else if (command.kind === "save" || command.kind === "unsave") {
          id = command.jobId;
          requireSafe(uuid.test(id));
          if (command.kind === "save") {
            const listing = await client
              .from("dashboard_published_jobs")
              .select("id")
              .eq("id", id)
              .setHeader("Authorization", authorization)
              .abortSignal(signal)
              .maybeSingle();
            requireSafe(!listing.error && listing.data?.id === id);
          }
          await auth.check();
          const query =
            command.kind === "save"
              ? client.from("saved_jobs").insert({ user_id: userId, job_id: id })
              : client.from("saved_jobs").delete().eq("user_id", userId).eq("job_id", id);
          const result = await query
            .select("user_id,job_id")
            .setHeader("Authorization", authorization)
            .abortSignal(signal);
          requireSafe(
            !result.error &&
              result.data?.length === 1 &&
              result.data[0].user_id === userId &&
              result.data[0].job_id === id,
          );
        } else if (command.kind === "add" || command.kind === "edit") {
          const values = validateApplication(command.values);
          id = command.kind === "edit" ? command.id : crypto.randomUUID();
          requireSafe(uuid.test(id));
          if (command.kind === "add" && command.jobId !== null) {
            requireSafe(uuid.test(command.jobId));
            const listing = await client
              .from("dashboard_published_jobs")
              .select("id")
              .eq("id", command.jobId)
              .setHeader("Authorization", authorization)
              .abortSignal(signal)
              .maybeSingle();
            requireSafe(!listing.error && listing.data?.id === command.jobId);
          }
          await auth.check();
          const query =
            command.kind === "add"
              ? client
                  .from("job_applications")
                  .insert({ ...values, id, user_id: userId, job_id: command.jobId })
              : client.from("job_applications").update(values).eq("user_id", userId).eq("id", id);
          const result = await query
            .select("id,user_id")
            .setHeader("Authorization", authorization)
            .abortSignal(signal);
          requireSafe(
            !result.error &&
              result.data?.length === 1 &&
              result.data[0].id === id &&
              result.data[0].user_id === userId,
          );
        } else if (command.kind === "delete") {
          id = command.id;
          requireSafe(uuid.test(id));
          const result = await client
            .from("job_applications")
            .delete()
            .eq("user_id", userId)
            .eq("id", id)
            .select("id,user_id")
            .setHeader("Authorization", authorization)
            .abortSignal(signal);
          requireSafe(
            !result.error &&
              result.data?.length === 1 &&
              result.data[0].id === id &&
              result.data[0].user_id === userId,
          );
        } else throw Error("Unsupported operation");
        await auth.check();
        return { id, affected: 1 };
      } catch {
        // Mutation status can be uncertain on transport failure. The controller disarms and reloads.
        throw Error("The change could not be confirmed. Reload before trying again.");
      }
    },
  };
}
