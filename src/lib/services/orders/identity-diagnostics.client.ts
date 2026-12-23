import { checkoutDocumentAllowed } from "../checkout-document";
import type { ServiceMode } from "../release";

type Account = "A" | "B" | "OTHER" | "UNAVAILABLE";
type Stage = "DOCUMENT" | "SDK_TARGET" | "VERIFIED_AUTH" | "CHECKOUT_SERVER";
export interface IdentityDiagnostic {
  outcome:
    | "IDENTITY_READBACK"
    | "AUTH_CACHE_MISMATCH"
    | "STOP_TARGET"
    | "STOP_AUTH"
    | "STOP_SERVER"
    | "STOP_DIAGNOSTIC"
    | "STOP_WRONG_DOCUMENT";
  stage: Stage;
  verifiedAccount?: Account;
  cachedAccount?: Account;
  serverAccount?: Account;
  fixtureConfiguration?: "approved" | "invalid" | "not_restricted" | "UNAVAILABLE";
  accountRestricted?: boolean;
  creationEnabled?: boolean;
  httpStatus?: number;
  mutationsAttempted: false;
}
export interface IdentityClient {
  configuredOrigin: string;
  auth: {
    getUser(): Promise<{ data: { user: { id: string } | null }; error?: unknown }>;
    getSession(): Promise<{
      data: { session: { user: { id: string }; access_token: string } | null };
      error?: unknown;
    }>;
  };
}
const label = (id: string): Account =>
  id === "88546175-0109-481f-b04e-b3da1a296152"
    ? "A"
    : id === "0520d4f6-11b8-4496-86d4-f3fc03ffe87b"
      ? "B"
      : "OTHER";

export function identityDiagnosticAllowed(mode: ServiceMode, page: URL) {
  return (
    checkoutDocumentAllowed(mode, page) &&
    page.pathname.replace(/\/$/, "") === "/career-services/checkout"
  );
}

export async function openIdentityDiagnostic(mode: ServiceMode, page: URL) {
  if (!identityDiagnosticAllowed(mode, page)) throw Error("Diagnostic unavailable");
  const { supabase } = await import("@/integrations/supabase/client");
  // The shared client validates its pinned public configuration when Auth is accessed.
  const auth = supabase.auth;
  return {
    client: { configuredOrigin: import.meta.env.VITE_SUPABASE_URL, auth },
    watchOwner(listener: (owner: string | null) => void) {
      return auth.onAuthStateChange((_event, session) => listener(session?.user.id ?? null)).data
        .subscription.unsubscribe;
    },
  };
}

async function bounded<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) throw Error("cancelled");
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: () => void = () => {};
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_resolve, reject) => {
        cancel = () => reject(Error("cancelled"));
        signal.addEventListener("abort", cancel, { once: true });
        timer = setTimeout(() => reject(Error("timeout")), 15000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

// Temporary browser-only diagnostic. No form values, UUIDs or credentials are returned.
// The existing Auth SDK may perform its normal session refresh; this adds no Auth mutations.
export async function checkCheckoutIdentity(options: {
  mode: ServiceMode;
  page: URL;
  client: IdentityClient;
  signal: AbortSignal;
  fetcher?: typeof fetch;
}): Promise<IdentityDiagnostic> {
  let stage: Stage = "DOCUMENT";
  const result = (outcome: IdentityDiagnostic["outcome"]): IdentityDiagnostic => ({
    outcome,
    stage,
    mutationsAttempted: false,
  });
  try {
    if (!identityDiagnosticAllowed(options.mode, options.page))
      return result("STOP_WRONG_DOCUMENT");
    if (options.signal.aborted) return result("STOP_DIAGNOSTIC");
    stage = "SDK_TARGET";
    if (
      options.client.configuredOrigin.replace(/\/$/, "") !==
      "https://vaaotbjrtndrtijfsfqs.supabase.co"
    )
      return result("STOP_TARGET");
    stage = "VERIFIED_AUTH";
    const verified = await bounded(options.client.auth.getUser(), options.signal);
    const cached = await bounded(options.client.auth.getSession(), options.signal);
    const user = verified.data.user,
      session = cached.data.session;
    if (verified.error || cached.error || !user || !session) return result("STOP_AUTH");
    const verifiedAccount = label(user.id),
      cachedAccount = label(session.user.id);
    if (user.id !== session.user.id)
      return { ...result("AUTH_CACHE_MISMATCH"), verifiedAccount, cachedAccount };
    if (!["A", "B"].includes(verifiedAccount)) return result("STOP_AUTH");
    stage = "CHECKOUT_SERVER";
    const fetcher = options.fetcher ?? ((input, init) => globalThis.fetch(input, init));
    const response = await bounded(
      fetcher("/api/service-orders/catalogue", {
        method: "GET",
        headers: { Authorization: "Bearer " + session.access_token },
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: options.signal,
      }),
      options.signal,
    );
    if (response.status !== 200) return { ...result("STOP_SERVER"), httpStatus: response.status };
    const body: unknown = await bounded(response.json(), options.signal);
    if (!body || typeof body !== "object" || Array.isArray(body)) return result("STOP_SERVER");
    const data = Object.fromEntries(Object.entries(body));
    const serverAccount: Account =
      data.testIdentity === "A" || data.testIdentity === "B" ? data.testIdentity : "UNAVAILABLE";
    const fixtureConfiguration =
      data.fixtureConfiguration === "approved" ||
      data.fixtureConfiguration === "invalid" ||
      data.fixtureConfiguration === "not_restricted"
        ? data.fixtureConfiguration
        : "UNAVAILABLE";
    if (typeof data.testAccountRequired !== "boolean" || typeof data.creationEnabled !== "boolean")
      return result("STOP_SERVER");
    return {
      ...result("IDENTITY_READBACK"),
      verifiedAccount,
      cachedAccount,
      serverAccount,
      fixtureConfiguration,
      accountRestricted: data.testAccountRequired,
      creationEnabled: data.creationEnabled,
    };
  } catch {
    return result("STOP_DIAGNOSTIC");
  }
}

export function identityDiagnosticFinding(result: IdentityDiagnostic): string {
  if (result.outcome === "AUTH_CACHE_MISMATCH")
    return "The cached session and verified user disagree. Submission must remain disabled.";
  if (result.outcome !== "IDENTITY_READBACK")
    return "The identity check stopped at the stage shown. No order was submitted.";
  if (result.serverAccount === "UNAVAILABLE")
    return "The server diagnostic is unavailable. Keep submission disabled.";
  if (result.verifiedAccount !== result.serverAccount)
    return "Supabase and the checkout server identify different accounts. Keep submission disabled.";
  if (result.fixtureConfiguration === "invalid")
    return "The server's test-fixture configuration is invalid; this is a configuration failure.";
  if (result.fixtureConfiguration === "UNAVAILABLE")
    return "The server's test-fixture configuration could not be verified.";
  if (result.verifiedAccount === "B")
    return "This browser is verified as Account B. The approved single-record test requires Account A.";
  if (result.accountRestricted)
    return "Account A is verified, but the server eligibility flag disagrees. Keep submission disabled.";
  return result.creationEnabled
    ? "Account A matches across all checks; the server reports submission enabled. This diagnostic does not submit anything."
    : "Account A matches across all checks. The server write gate is closed.";
}
