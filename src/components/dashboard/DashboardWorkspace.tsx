import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { QueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Bookmark,
  BriefcaseBusiness,
  LayoutDashboard,
  Moon,
  Sun,
  UserRound,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DashboardSession, observeDashboardAuth, logoutDashboard } from "@/lib/dashboard/session";
import { createLiveDashboardRepository } from "@/lib/dashboard/supabase-repository";
import { supabase } from "@/integrations/supabase/client";
import {
  developmentDashboardAllowed,
  safeDashboardReturn,
  publishedJobHref,
  CAREER_LEVELS,
  STATUS_LABELS,
  STATUSES,
  EMPTY_APPLICATION,
  EMPTY_PROFILE,
  dashboardStats,
  filterApplications,
  validateApplication,
  validateProfile,
  type Application,
  type ApplicationInput,
  type ProfileInput,
} from "@/lib/dashboard/model";

const Context = createContext<DashboardSession | null>(null);
function useDashboard() {
  const store = useContext(Context);
  if (!store) throw Error("Dashboard unavailable");
  return {
    store,
    state: useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot),
  };
}
const nav = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/dashboard/saved-jobs", label: "Saved jobs", icon: Bookmark },
  { to: "/dashboard/applications", label: "Applications", icon: BriefcaseBusiness },
  { to: "/dashboard/profile", label: "My profile", icon: UserRound },
  { to: "/dashboard/tools", label: "Career tools", icon: Wrench },
] as const;

export function DashboardWorkspace() {
  const environment = {
    DEV: import.meta.env.DEV,
    MODE: import.meta.env.MODE,
    hostname: typeof window === "undefined" ? "" : window.location.hostname,
    port: typeof window === "undefined" ? "" : window.location.port,
  };
  const allowed = developmentDashboardAllowed(environment);
  const [store] = useState(
    () =>
      new DashboardSession(
        allowed
          ? createLiveDashboardRepository(supabase, environment)
          : {
              async read() {
                throw Error("Dashboard unavailable.");
              },
              async mutate() {
                throw Error("Dashboard unavailable.");
              },
            },
        new QueryClient(),
      ),
  );
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const returnTo = safeDashboardReturn(pathname) ?? "/dashboard";
  const [dark, setDark] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const authStop = useRef<(() => void) | null>(null);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  useEffect(() => {
    if (!allowed) return;
    const stop = observeDashboardAuth(
      supabase.auth,
      (id) => {
        void store.switchUser(id);
      },
      store.authenticationFailed,
      store.authenticationStarted,
    );
    authStop.current = stop;
    const clearForNavigation = () => {
      stop();
      store.signOut();
    };
    window.addEventListener("pagehide", clearForNavigation);
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      stop();
      authStop.current = null;
      window.removeEventListener("pagehide", clearForNavigation);
      window.removeEventListener("pageshow", restore);
      store.dispose();
    };
  }, [store, allowed]);
  useEffect(() => {
    // A provisional cleared identity during restoration is locked, not anonymous.
    if (allowed && !loggingOut && state.phase === "signed-out" && !state.userId)
      window.location.replace(`/auth?returnTo=${encodeURIComponent(returnTo)}`);
  }, [allowed, loggingOut, state.phase, state.userId, returnTo]);
  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logoutDashboard(store, supabase.auth, () => {
        authStop.current?.();
        authStop.current = null;
      });
    } finally {
      setLoggingOut(false);
    }
  }
  return (
    <Context.Provider value={store}>
      <div className="min-h-screen bg-muted/40 text-foreground">
        <div className="bg-secondary px-4 py-2 text-center text-xs font-medium text-secondary-foreground">
          DEVELOPMENT · career-alerts-dev · private dashboard
        </div>
        <header className="border-b border-border bg-background">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:h-[72px] sm:px-6 lg:px-8">
            <a
              href="/"
              aria-label="Career Alerts home"
              className="block w-[130px] min-w-[120px] shrink rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary sm:w-[160px] sm:shrink-0"
            >
              <img
                src="/brand/career-alerts-light.png"
                alt=""
                width={720}
                height={129}
                className="block h-auto w-full dark:hidden"
              />
              <img
                src="/brand/career-alerts-dark.png"
                alt=""
                width={720}
                height={129}
                className="hidden h-auto w-full dark:block"
              />
            </a>
            <div className="flex items-center gap-2">
              {state.userId && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={loggingOut}
                  onClick={() => void logout()}
                >
                  Sign out
                </Button>
              )}
              <button
                type="button"
                aria-label={`Use ${dark ? "light" : "dark"} mode`}
                onClick={() => setDark((v) => !v)}
                className="rounded-lg border border-border p-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                {dark ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <a href="/" className="hidden text-sm text-muted-foreground sm:block">
                Back to website ↗
              </a>
            </div>
          </div>
        </header>
        {!allowed ? (
          <div className="mx-auto max-w-xl px-4 py-20">
            <h1 className="text-3xl font-semibold">Your career dashboard is being prepared</h1>
            <p className="mt-4 text-muted-foreground">
              Dashboard access is available only in the approved local development environment.
              Production activation remains disabled.
            </p>
            <a href="/" className="mt-6 inline-block underline">
              Back to Career Alerts
            </a>
          </div>
        ) : (
          <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-9 lg:py-10">
            <aside className="min-w-0">
              <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                Your workspace
              </p>
              <nav
                aria-label="Career dashboard"
                className="flex gap-1 overflow-x-auto pb-2 lg:flex-col"
              >
                {nav.map((n) => (
                  <Link
                    key={n.to}
                    to={n.to}
                    preload={false}
                    activeOptions={{ exact: true }}
                    activeProps={{ className: "bg-secondary font-semibold text-primary" }}
                    className="flex shrink-0 items-center gap-3 rounded-xl px-3 py-3 text-sm text-muted-foreground hover:bg-secondary/70"
                  >
                    <n.icon size={18} />
                    {n.label}
                  </Link>
                ))}
              </nav>
              <div className="mt-6 hidden rounded-xl border border-border bg-card p-4 text-sm lg:block">
                <p className="font-medium">Small steps. Real progress.</p>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  Keep your shortlist and applications in one focused space.
                </p>
              </div>
            </aside>
            <main className="min-w-0 space-y-5" id="dashboard-main">
              {state.phase === "signed-out" ? (
                <Panel>
                  <h1 className="text-3xl font-semibold">Your next move, all in one place.</h1>
                  <p className="mt-3 max-w-xl leading-relaxed text-muted-foreground">
                    Sign in to privately manage your saved jobs, profile and applications.
                  </p>
                  <a
                    className="mt-6 inline-flex rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground"
                    href={`/auth?returnTo=${encodeURIComponent(returnTo)}`}
                  >
                    Sign in to your dashboard
                  </a>
                </Panel>
              ) : state.phase === "loading" || state.phase === "locked" ? (
                <Panel>
                  <p role="status" aria-live="polite">
                    Restoring your dashboard…
                  </p>
                  <div className="mt-5 grid animate-pulse gap-4 sm:grid-cols-3">
                    {[1, 2, 3].map((n) => (
                      <div key={n} className="h-24 rounded-xl bg-muted" />
                    ))}
                  </div>
                </Panel>
              ) : state.phase === "error" ? (
                <Panel>
                  <h1 className="text-xl font-semibold">We couldn’t confirm your dashboard</h1>
                  <p role="alert" className="mt-3 text-muted-foreground">
                    {state.message}
                  </p>
                  <Button
                    className="mt-4"
                    onClick={() => (state.userId ? void store.reload() : window.location.reload())}
                  >
                    Reload dashboard
                  </Button>
                </Panel>
              ) : (
                <>
                  <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
                    {state.busy ? "Saving and verifying…" : state.message}
                  </p>
                  <Outlet key={`${state.userId}:${state.generation}`} />
                </>
              )}
              <p className="text-xs leading-relaxed text-muted-foreground">
                Your dashboard records are private to your account. Tool inputs are never added to
                this workspace.
              </p>
            </main>
          </div>
        )}
      </div>
    </Context.Provider>
  );
}

export function Panel({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
      {children}
    </section>
  );
}
function Heading({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">
        Personal career dashboard
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
    </div>
  );
}
function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border px-5 py-10 text-center">
      <Bookmark className="mx-auto mb-3 text-primary" size={24} />
      <h2 className="font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        {children}
      </p>
    </div>
  );
}
function Status({ value }: { value: Application["status"] }) {
  return (
    <span className="inline-flex rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
      {STATUS_LABELS[value]}
    </span>
  );
}
function dateLabel(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(
        new Date(value),
      )
    : "Not specified";
}

export function DashboardPage({
  page,
}: {
  page: "overview" | "saved" | "applications" | "profile" | "tools";
}) {
  const { store, state } = useDashboard();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<Application | "new" | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const data = state.data;
  if (!data || state.phase !== "ready") return null;
  const stats = dashboardStats(data);
  const rows = filterApplications(data.applications, search, status);
  if (page === "overview")
    return (
      <div className="space-y-6">
        <Heading
          title="Make your next move count."
          description="Your shortlist, applications and next steps — together in one focused workspace."
        />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            ["Saved jobs", stats.saved],
            ["Applications tracked", stats.applications],
            ["Interviews scheduled", stats.interviews],
            ["Offers received", stats.offers],
          ].map(([label, count]) => (
            <div key={label} className="rounded-2xl border border-border bg-card p-5">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-3 text-3xl font-semibold tracking-tight">{count}</p>
              <p className="mt-2 text-[11px] text-muted-foreground">Private account records</p>
            </div>
          ))}
        </div>
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Panel>
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Recent application updates</h2>
              <Link to="/dashboard/applications" className="text-sm font-medium text-primary">
                View all
              </Link>
            </div>
            {data.applications.length ? (
              filterApplications(data.applications, "", "")
                .slice(0, 5)
                .map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-4"
                  >
                    <div>
                      <p className="font-medium">{a.job_title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {a.company_name} · {dateLabel(a.updated_at)}
                      </p>
                    </div>
                    <Status value={a.status} />
                  </div>
                ))
            ) : (
              <Empty title="Your next chapter starts here">
                Add an application when you’re ready to track it. Opening an application link does
                not mark it as submitted.
              </Empty>
            )}
          </Panel>
          <Panel>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              A little preparation goes a long way
            </p>
            <h2 className="mt-3 text-xl font-semibold">Put your best application forward.</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Review your resume and create a cover letter in our separate privacy-isolated tools.
            </p>
            <Link
              to="/dashboard/tools"
              className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary"
            >
              Explore career tools <ArrowUpRight size={16} />
            </Link>
          </Panel>
        </div>
      </div>
    );
  if (page === "saved")
    return (
      <div className="space-y-6">
        <Heading
          title="Your shortlist, thoughtfully organised."
          description="Keep opportunities close. Unavailable listings remain removable without exposing hidden job details."
        />
        <Panel>
          {data.saved.length ? (
            <div className="space-y-4">
              {data.saved.map((saved) => {
                const job = data.published.find((j) => j.id === saved.job_id);
                return (
                  <article
                    key={saved.job_id}
                    className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border p-5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-primary">
                        {job ? job.company_name : "Unavailable listing"}
                      </p>
                      <h2 className="mt-2 text-lg font-semibold">
                        {job ? job.job_title : "This listing is no longer available"}
                      </h2>
                      <p className="mt-2 text-sm text-muted-foreground">
                        {job
                          ? `${job.location ?? "Location not listed"} · ${job.experience ?? "Experience not listed"}`
                          : "It may have been unpublished or removed. Private listing content is not retrieved."}
                      </p>
                      {job && (
                        <a
                          className="mt-3 inline-block text-sm font-medium text-primary underline"
                          href={publishedJobHref(job)}
                        >
                          View job details
                        </a>
                      )}
                    </div>
                    <Button
                      variant="outline"
                      disabled={state.busy}
                      onClick={() => void store.mutate({ kind: "unsave", jobId: saved.job_id })}
                    >
                      Remove saved job
                    </Button>
                  </article>
                );
              })}
            </div>
          ) : (
            <Empty title="A shortlist with room to grow">
              Save opportunities that interest you. Your saved listings will appear here.
            </Empty>
          )}
          <div className="mt-6 border-t border-border pt-5">
            <h2 className="text-sm font-semibold">Available opportunities</h2>
            {data.published.length === 0 && (
              <p className="mt-3 text-sm text-muted-foreground">
                No published opportunities are available to save yet.
              </p>
            )}
            {data.published.map((job) => (
              <div key={job.id} className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">{job.job_title}</p>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={state.busy || data.saved.some((s) => s.job_id === job.id)}
                  onClick={() => void store.mutate({ kind: "save", jobId: job.id })}
                >
                  {data.saved.some((s) => s.job_id === job.id) ? "Already saved" : "Save job"}
                </Button>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    );
  if (page === "applications")
    return (
      <div className="space-y-6">
        <Heading
          title="Every application, a clear next step."
          description="Track applications yourself, including opportunities outside Career Alerts. Your notes are visible only in your account."
        />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-1 flex-wrap gap-3">
            <div className="min-w-48 flex-1">
              <Label htmlFor="application-search">Search applications</Label>
              <Input
                id="application-search"
                className="mt-2"
                placeholder="Job title or company"
                value={search}
                maxLength={200}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="status-filter">Status</Label>
              <select
                id="status-filter"
                className="mt-2 block h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">All statuses</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Button
            disabled={state.busy}
            onClick={() => {
              setJobId(null);
              setEditing("new");
            }}
          >
            Add application
          </Button>
        </div>
        {editing && (
          <Panel>
            <ApplicationForm
              key={editing === "new" ? "new" : editing.id}
              initial={editing === "new" ? EMPTY_APPLICATION : editing}
              editing={editing !== "new"}
              busy={state.busy}
              jobs={data.published}
              jobId={jobId}
              setJobId={setJobId}
              submit={async (values) => {
                const ok = await store.mutate(
                  editing === "new"
                    ? { kind: "add", values, jobId }
                    : { kind: "edit", id: editing.id, values },
                );
                if (ok) setEditing(null);
              }}
              cancel={() => setEditing(null)}
            />
          </Panel>
        )}
        <Panel>
          {rows.length ? (
            <div className="space-y-4">
              {rows.map((a) => (
                <article key={a.id} className="rounded-xl border border-border p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold">{a.job_title}</h2>
                      <p className="mt-1 text-sm text-muted-foreground">{a.company_name}</p>
                    </div>
                    <Status value={a.status} />
                  </div>
                  <dl className="mt-4 grid gap-3 text-xs text-muted-foreground sm:grid-cols-3">
                    <div>
                      <dt>Application date</dt>
                      <dd className="mt-1 text-foreground">{dateLabel(a.application_date)}</dd>
                    </div>
                    <div>
                      <dt>Interview</dt>
                      <dd className="mt-1 text-foreground">{dateLabel(a.interview_at)}</dd>
                    </div>
                    <div>
                      <dt>Last updated</dt>
                      <dd className="mt-1 text-foreground">{dateLabel(a.updated_at)}</dd>
                    </div>
                  </dl>
                  {a.notes && (
                    <p className="mt-4 whitespace-pre-wrap break-words rounded-lg bg-muted/70 p-3 text-sm">
                      {a.notes}
                    </p>
                  )}
                  <div className="mt-4 flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={state.busy}
                      onClick={() => setEditing(a)}
                    >
                      Edit application
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={state.busy}
                      onClick={() => {
                        if (window.confirm("Delete this tracked application?"))
                          void store.mutate({ kind: "delete", id: a.id });
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty title={search || status ? "No matching applications" : "Your tracker is ready"}>
              {search || status
                ? "Try a different search or status."
                : "Add your first application. No activity is invented for an empty workspace."}
            </Empty>
          )}
        </Panel>
      </div>
    );
  if (page === "profile")
    return (
      <div className="space-y-6">
        <Heading
          title="A profile that focuses on your goals."
          description="Only the essentials. No resume uploads, account credentials or unnecessary personal details."
        />
        <Panel>
          <ProfileForm
            key={`${state.userId}:${data.profile?.created_at ?? "new"}`}
            initial={data.profile ?? EMPTY_PROFILE}
            busy={state.busy}
            submit={(values) => store.mutate({ kind: "profile", values })}
          />
          {data.profile && (
            <Button
              className="mt-6"
              variant="outline"
              disabled={state.busy}
              onClick={() => {
                if (
                  window.confirm(
                    "Delete your dashboard profile? Your sign-in account, saved jobs and applications will remain.",
                  )
                )
                  void store.mutate({ kind: "profile-delete" });
              }}
            >
              Delete dashboard profile
            </Button>
          )}
        </Panel>
      </div>
    );
  return (
    <div className="space-y-6">
      <Heading
        title="Prepare for the opportunity ahead."
        description="Open each tool in a separate document. Resume, cover-letter and salary inputs are never added to this dashboard."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {[
          [
            "ATS Resume Checker",
            "Review resume compatibility with transparent, browser-only analysis.",
            "/tools/ats-resume-checker",
          ],
          [
            "Free Cover Letter Builder",
            "Create and edit a professional, template-based letter.",
            "/tools/cover-letter-generator",
          ],
        ].map(([title, description, url]) => (
          <Panel key={url}>
            <Wrench size={22} className="text-primary" />
            <h2 className="mt-4 text-xl font-semibold">{title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{description}</p>
            <a
              href={url}
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary"
            >
              Open tool <ArrowUpRight size={16} />
            </a>
          </Panel>
        ))}
        <Panel>
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Coming soon
          </span>
          <h2 className="mt-4 text-xl font-semibold">In-hand Salary Calculator</h2>
          <p className="mt-3 text-sm text-muted-foreground">
            Available after its separate release verification. No calculator link is activated here.
          </p>
        </Panel>
      </div>
    </div>
  );
}

function FormField({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
function ApplicationForm({
  initial,
  editing,
  busy,
  submit,
  cancel,
  jobs,
  jobId,
  setJobId,
}: {
  initial: ApplicationInput;
  editing: boolean;
  busy: boolean;
  submit(values: ApplicationInput): Promise<void>;
  cancel(): void;
  jobs: import("@/lib/dashboard/model").PublishedJob[];
  jobId: string | null;
  setJobId(id: string | null): void;
}) {
  const [form, setForm] = useState<ApplicationInput>({
    ...initial,
    interview_at: initial.interview_at
      ? new Date(initial.interview_at).toISOString().slice(0, 19)
      : null,
  });
  const [error, setError] = useState("");
  const set = (key: keyof ApplicationInput, value: string) =>
    setForm((f) => ({ ...f, [key]: value || null }));
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        try {
          const parsed = validateApplication({
            ...form,
            interview_at: form.interview_at ? form.interview_at + "Z" : null,
          });
          await submit(parsed);
        } catch {
          setError("Check required fields, date values and field limits before saving.");
        }
      }}
      className="space-y-5"
    >
      <h2 className="text-lg font-semibold">
        {editing ? "Edit application" : "Add an application"}
      </h2>
      <p className="text-xs text-muted-foreground">
        New entries can track external opportunities. Only mark an application as submitted when you
        have applied. Interview times below use UTC.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {!editing && (
          <FormField id="tracked-listing" label="Related job (optional)">
            <select
              id="tracked-listing"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={jobId ?? ""}
              onChange={(e) => {
                const id = e.target.value || null;
                setJobId(id);
                const job = jobs.find((j) => j.id === id);
                if (job)
                  setForm((f) => ({
                    ...f,
                    job_title: job.job_title,
                    company_name: job.company_name,
                  }));
              }}
            >
              <option value="">External application / no linked job</option>
              {jobs.map((job) => (
                <option value={job.id} key={job.id}>
                  {job.job_title} — {job.company_name}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <FormField id="job-title" label="Job title">
          <Input
            id="job-title"
            required
            maxLength={200}
            value={form.job_title}
            onChange={(e) => setForm((f) => ({ ...f, job_title: e.target.value }))}
          />
        </FormField>
        <FormField id="company-name" label="Company">
          <Input
            id="company-name"
            required
            maxLength={200}
            value={form.company_name}
            onChange={(e) => setForm((f) => ({ ...f, company_name: e.target.value }))}
          />
        </FormField>
        <FormField id="application-date" label="Application date (optional)">
          <Input
            id="application-date"
            type="date"
            value={form.application_date ?? ""}
            onChange={(e) => set("application_date", e.target.value)}
          />
        </FormField>
        <FormField id="application-status" label="Status">
          <select
            id="application-status"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={form.status}
            onChange={(e) => set("status", e.target.value)}
          >
            {STATUSES.map((s) => (
              <option value={s} key={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </FormField>
        <FormField id="interview-at" label="Interview time — UTC (optional)">
          <Input
            id="interview-at"
            type="datetime-local"
            step={1}
            value={form.interview_at ?? ""}
            onChange={(e) => set("interview_at", e.target.value)}
          />
        </FormField>
      </div>
      <FormField id="application-notes" label="Personal notes (optional, up to 4,000 characters)">
        <Textarea
          id="application-notes"
          maxLength={4000}
          rows={4}
          value={form.notes ?? ""}
          onChange={(e) => set("notes", e.target.value)}
        />
      </FormField>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Confirming…" : "Save application"}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={cancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
function ProfileForm({
  initial,
  busy,
  submit,
}: {
  initial: ProfileInput;
  busy: boolean;
  submit(values: ProfileInput): Promise<boolean>;
}) {
  const [form, setForm] = useState<ProfileInput>(initial),
    [error, setError] = useState("");
  return (
    <form
      className="max-w-2xl space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        try {
          await submit(validateProfile(form));
        } catch {
          setError("Check the career level and field limits before saving.");
        }
      }}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="display-name" label="Display name (optional)">
          <Input
            id="display-name"
            maxLength={120}
            value={form.display_name ?? ""}
            onChange={(e) => setForm((f) => ({ ...f, display_name: e.target.value }))}
          />
        </FormField>
        <FormField id="career-level" label="Career level (optional)">
          <select
            id="career-level"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={form.career_level ?? ""}
            onChange={(e) => setForm((f) => ({ ...f, career_level: e.target.value || null }))}
          >
            <option value="">Not specified</option>
            {CAREER_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </FormField>
      </div>
      {(
        [
          ["preferred_roles", "Preferred roles", 500],
          ["preferred_locations", "Preferred locations", 500],
          ["skills", "Skills", 1000],
        ] as const
      ).map(([key, label, max]) => (
        <FormField key={key} id={key} label={`${label} (optional, up to ${max} characters)`}>
          <Textarea
            id={key}
            rows={2}
            maxLength={max}
            value={form[key] ?? ""}
            onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
          />
        </FormField>
      ))}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? "Confirming…" : "Save profile"}
      </Button>
      <p className="text-xs text-muted-foreground">
        Profile changes are saved privately to your development account.
      </p>
    </form>
  );
}
