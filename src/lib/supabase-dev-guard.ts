// Public project identity, independently pinned in source rather than environment settings.
export const APPROVED_DEVELOPMENT_ORIGIN = "https://vaaotbjrtndrtijfsfqs.supabase.co";
export const APPROVED_DEVELOPMENT_PROJECT_ID = new URL(APPROVED_DEVELOPMENT_ORIGIN).hostname.split(
  ".",
)[0];

interface RuntimeFlags {
  DEV?: unknown;
  PROD?: unknown;
  MODE?: unknown;
  SSR?: unknown;
}

export interface SupabasePublicConfig {
  url?: string;
  projectId?: string;
  publishableKey?: string;
}

function blocked(reason: string): never {
  // Reasons are fixed strings: never include configuration, request URLs, or SDK errors.
  throw new Error(`[Supabase development safety] ${reason}`);
}

export function getSupabaseRuntimeMode(flags: RuntimeFlags | undefined) {
  if (
    !flags ||
    typeof flags.DEV !== "boolean" ||
    typeof flags.PROD !== "boolean" ||
    flags.DEV === flags.PROD ||
    typeof flags.SSR !== "boolean" ||
    typeof flags.MODE !== "string" ||
    !flags.MODE
  ) {
    return blocked("Runtime mode is missing or inconsistent.");
  }
  // build:dev retains the guard and DEVELOPMENT indicator even with PROD=true.
  // Development-mode artifacts must not be deployed as production releases.
  return { development: flags.DEV || flags.MODE === "development", server: flags.SSR };
}

function assertTarget(config: SupabasePublicConfig) {
  if (
    config.projectId !== APPROVED_DEVELOPMENT_PROJECT_ID ||
    (config.url !== APPROVED_DEVELOPMENT_ORIGIN && config.url !== `${APPROVED_DEVELOPMENT_ORIGIN}/`)
  ) {
    blocked("Development project configuration is missing or does not match the approved target.");
  }
}

function isPublicKey(key: string | undefined): boolean {
  if (!key) return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  try {
    const parts = key.split(".");
    if (parts.length !== 3 || !parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) return false;
    const encoded = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")));
    return payload.role === "anon" && payload.ref === APPROVED_DEVELOPMENT_PROJECT_ID;
  } catch {
    return false;
  }
}

export function assertDevelopmentSupabaseConfig(
  config: SupabasePublicConfig,
  peer?: SupabasePublicConfig,
): void {
  assertTarget(config);
  if (!isPublicKey(config.publishableKey))
    blocked("A development publishable or anon key is required.");
  if (peer) {
    assertTarget(peer);
    if (!isPublicKey(peer.publishableKey) || peer.publishableKey !== config.publishableKey) {
      blocked("Browser and server public configuration is inconsistent.");
    }
  }
}

type ClientContext = "browser" | "shared-ssr" | "authenticated-server" | "privileged-server";

// Native Request stores these options. Forward only fetch-specific extensions
// (for example Node's dispatcher) separately, without replaying a consumed body.
const requestOptionNames = new Set([
  "method",
  "headers",
  "body",
  "mode",
  "credentials",
  "cache",
  "redirect",
  "referrer",
  "referrerPolicy",
  "integrity",
  "keepalive",
  "signal",
  "window",
  "duplex",
  "priority",
]);

function cancellationName(error: unknown): "AbortError" | "TimeoutError" | undefined {
  try {
    const name = (error as { name?: unknown } | null)?.name;
    return name === "AbortError" || name === "TimeoutError" ? name : undefined;
  } catch {
    return undefined;
  }
}

function cancelled(signal: AbortSignal, error?: unknown): never {
  const name = cancellationName(signal.reason) ?? cancellationName(error) ?? "AbortError";
  // Never reuse the caller's reason, message, stack, or nested causes.
  throw new DOMException(
    name === "TimeoutError" ? "Development request timed out." : "Development request cancelled.",
    name,
  );
}

export function createDevelopmentSupabaseFetch(
  context: ClientContext,
  transport: typeof fetch = (input, init) => globalThis.fetch(input, init),
): typeof fetch {
  return async (input, init) => {
    let request: Request;
    let fetchOptions: RequestInit;
    try {
      if (typeof input !== "string" && !(input instanceof URL) && !(input instanceof Request)) {
        return blocked("Blocked an unsupported HTTP request input.");
      }
      const options = { ...init, redirect: "error" as const };
      // Native construction snapshots the effective URL, headers, body and signal.
      // Do not validate overridable input.url/input.href and then send the input.
      request = new Request(input, options);
      fetchOptions = Object.fromEntries(
        Object.entries(options).filter(([name]) => !requestOptionNames.has(name)),
      );
      // Fetch can reset referrer settings when constructing a Request from a
      // Request with overrides. Retain native values, not untrusted options.
      fetchOptions.referrer = request.referrer;
      fetchOptions.referrerPolicy = request.referrerPolicy;
    } catch {
      return blocked("Blocked an invalid HTTP request.");
    }
    const url = new URL(request.url);
    if (url.origin !== APPROVED_DEVELOPMENT_ORIGIN || url.username || url.password) {
      return blocked("Blocked an HTTP request outside the approved development project.");
    }
    if (request.signal.aborted) return cancelled(request.signal);
    let response: Response;
    try {
      // Send the same native Request whose effective origin was checked above.
      response = await transport(request, { ...fetchOptions, redirect: "error" });
    } catch (error) {
      if (request.signal.aborted || cancellationName(error))
        return cancelled(request.signal, error);
      return blocked("Development HTTP transport failed.");
    }
    if (request.signal.aborted) return cancelled(request.signal);
    if (
      response.redirected ||
      (response.status >= 300 && response.status < 400 && response.status !== 304)
    ) {
      return blocked("Blocked an HTTP redirect.");
    }
    if (response.url) {
      let responseOrigin: string;
      try {
        responseOrigin = new URL(response.url).origin;
      } catch {
        return blocked("Blocked an invalid HTTP response origin.");
      }
      if (responseOrigin !== APPROVED_DEVELOPMENT_ORIGIN) {
        return blocked("Blocked an unexpected HTTP response origin.");
      }
    }
    const service =
      /^\/(rest|auth|storage|functions)\/v1(?:\/|$)/.exec(url.pathname)?.[1] ?? "other";
    console.debug("[Supabase development safety]", {
      client: context,
      target: "career-alerts-dev",
      service,
      method: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"].includes(request.method)
        ? request.method
        : "OTHER",
      status: response.status,
    });
    return response;
  };
}
