import type { QueryClient } from "@tanstack/react-query";
import {
  dashboardQueryKey,
  validateApplication,
  validateProfile,
  type DashboardData,
} from "./model";
import type { DashboardCommand, DashboardRepository } from "./repository";

export interface DashboardState {
  phase: "locked" | "loading" | "ready" | "error" | "signed-out";
  userId: string | null;
  generation: number;
  data: DashboardData | null;
  busy: boolean;
  message: string;
}
export class DashboardSession {
  private state: DashboardState = {
    phase: "locked",
    userId: null,
    generation: 0,
    data: null,
    busy: false,
    message: "",
  };
  private listeners = new Set<() => void>();
  private pending = new Set<AbortController>();
  constructor(
    private repository: DashboardRepository,
    private cache: QueryClient,
  ) {}
  getSnapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private publish(state: DashboardState) {
    this.state = state;
    this.listeners.forEach((fn) => fn());
  }
  private current(userId: string, generation: number) {
    return this.state.userId === userId && this.state.generation === generation;
  }
  private reset(userId: string | null, restoring = false) {
    this.pending.forEach((controller) => controller.abort());
    this.pending.clear();
    void this.cache.cancelQueries({ queryKey: ["dashboard"] });
    this.cache.removeQueries({ queryKey: ["dashboard"] });
    this.publish({
      phase: restoring ? "locked" : userId ? "loading" : "signed-out",
      userId,
      generation: this.state.generation + 1,
      data: null,
      busy: false,
      message: "",
    });
  }
  async switchUser(userId: string | null) {
    this.reset(userId);
    if (userId) await this.reload();
  }
  signOut = () => this.reset(null);
  authenticationStarted = () => this.reset(null, true);
  authenticationFailed = () => {
    this.reset(null);
    this.publish({
      ...this.state,
      phase: "error",
      message: "Your session could not be verified. Refresh this page or sign in again.",
    });
  };
  dispose = () => {
    this.reset(null);
    this.listeners.clear();
  };
  async reload() {
    const { userId, generation } = this.state;
    if (!userId || this.state.busy) return;
    this.publish({ ...this.state, phase: "loading", data: null, message: "" });
    try {
      const data = await this.cache.fetchQuery({
        queryKey: dashboardQueryKey(userId, generation),
        staleTime: 0,
        gcTime: 0,
        retry: false,
        meta: { private: true },
        queryFn: ({ signal }) => this.repository.read(userId, signal),
      });
      if (this.current(userId, generation))
        this.publish({ ...this.state, phase: "ready", data, message: "" });
    } catch {
      if (this.current(userId, generation))
        this.publish({
          ...this.state,
          phase: "error",
          data: null,
          busy: false,
          message: "Your dashboard could not be loaded. Please try again.",
        });
    }
  }
  async mutate(command: DashboardCommand) {
    const { userId, generation, busy, phase } = this.state;
    if (!userId || busy || phase !== "ready") return false;
    command = structuredClone(command);
    const controller = new AbortController();
    this.pending.add(controller);
    this.publish({ ...this.state, busy: true, message: "" });
    try {
      const receipt = await this.repository.mutate(userId, command, controller.signal);
      if (!this.current(userId, generation) || controller.signal.aborted) return false;
      const expectedId =
        command.kind === "edit" || command.kind === "delete"
          ? command.id
          : command.kind === "save" || command.kind === "unsave"
            ? command.jobId
            : command.kind === "profile" || command.kind === "profile-delete"
              ? userId
              : null;
      if (receipt.affected !== 1 || !receipt.id || (expectedId && receipt.id !== expectedId))
        throw Error("Unconfirmed mutation");
      // A fresh read is required; an acknowledgement alone is never success.
      const data = await this.repository.read(userId, controller.signal);
      if (!this.current(userId, generation) || controller.signal.aborted) return false;
      const confirmed =
        command.kind === "delete"
          ? !data.applications.some((a) => a.id === receipt.id)
          : command.kind === "add" || command.kind === "edit"
            ? data.applications.some((a) => a.id === receipt.id && a.user_id === userId)
            : command.kind === "save"
              ? data.saved.some((s) => s.job_id === receipt.id && s.user_id === userId)
              : command.kind === "unsave"
                ? !data.saved.some((s) => s.job_id === receipt.id)
                : command.kind === "profile-delete"
                  ? data.profile === null
                  : data.profile?.user_id === userId;
      if (!confirmed) throw Error("Readback mismatch");
      if (command.kind === "profile" || command.kind === "add" || command.kind === "edit") {
        const expected =
          command.kind === "profile"
            ? validateProfile(command.values)
            : validateApplication(command.values);
        const actual =
          command.kind === "profile"
            ? data.profile
            : data.applications.find((a) => a.id === receipt.id);
        if (
          !actual ||
          !Object.entries(expected).every(
            ([key, value]) => actual[key as keyof typeof actual] === value,
          )
        )
          throw Error("Readback values differ");
      }
      this.cache.removeQueries({ queryKey: ["dashboard"] });
      this.publish({
        ...this.state,
        phase: "ready",
        busy: false,
        data,
        message: "Your change has been saved and verified.",
      });
      return true;
    } catch {
      if (this.current(userId, generation))
        this.publish({
          ...this.state,
          phase: "error",
          data: null,
          busy: false,
          message: "The change could not be confirmed. Reload before trying again.",
        });
      return false;
    } finally {
      this.pending.delete(controller);
    }
  }
}

// Mounted in the development-only dashboard document; no private SSR authentication.
export interface DashboardAuthSource {
  getUser(): Promise<{ data: { user: { id: string } | null }; error: unknown }>;
  getSession?(): Promise<{
    data: { session: { user: { id: string }; expires_at?: number } | null };
    error: unknown;
  }>;
  onAuthStateChange(
    callback: (
      event: string,
      session: { user: { id: string }; expires_at?: number } | null,
    ) => void,
  ): { data: { subscription: { unsubscribe(): void } } };
}
export function observeDashboardAuth(
  auth: DashboardAuthSource,
  change: (userId: string | null) => void,
  failed: () => void = () => {},
  restoring: () => void = () => change(null),
) {
  let generation = 0,
    active = true;
  const verify = async (expected?: string) => {
    const ticket = ++generation;
    restoring();
    try {
      let expectedId = expected;
      if (auth.getSession) {
        const cached = await auth.getSession();
        if (!active || ticket !== generation) return;
        if (cached.error) {
          failed();
          return;
        }
        if (
          !cached.data.session ||
          (cached.data.session.expires_at && cached.data.session.expires_at * 1000 <= Date.now())
        ) {
          change(null);
          return;
        }
        if (expectedId && expectedId !== cached.data.session.user.id) {
          failed();
          return;
        }
        expectedId = cached.data.session.user.id;
      }
      const result = await auth.getUser();
      if (
        active &&
        ticket === generation &&
        !result.error &&
        result.data.user &&
        (!expectedId || result.data.user.id === expectedId)
      )
        change(result.data.user.id);
      else if (active && ticket === generation && !result.error) change(null);
      else if (active && ticket === generation) failed();
    } catch {
      if (active && ticket === generation) failed();
    }
  };
  const { data } = auth.onAuthStateChange((_event, session) => {
    ++generation;
    restoring();
    if (!session || (session.expires_at && session.expires_at * 1000 <= Date.now())) {
      change(null);
      return;
    }
    const ticket = generation;
    queueMicrotask(() => {
      if (active && ticket === generation) void verify(session.user.id);
    });
  });
  void verify();
  return () => {
    active = false;
    ++generation;
    data.subscription.unsubscribe();
    change(null);
  };
}

export async function logoutDashboard(
  store: DashboardSession,
  auth: { signOut(options: { scope: "local" }): Promise<{ error: unknown }> },
  stopObserving: () => void,
) {
  // Stop late verification callbacks before clearing any private state.
  stopObserving();
  store.signOut();
  try {
    const result = await auth.signOut({ scope: "local" });
    if (result.error) store.authenticationFailed();
  } catch {
    store.authenticationFailed();
  }
}
