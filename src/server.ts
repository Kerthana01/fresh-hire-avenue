import "./lib/error-capture";
import { protectAdvertisingResponse } from "./lib/advertising/documents";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { interviewIndexable } from "./lib/interview/release";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

function protectInterviewIndexing(response: Response, url: URL): Response {
  const headers = new Headers(response.headers);
  if (
    response.status >= 400 ||
    url.search ||
    !interviewIndexable(url.pathname.replace(/\/$/, ""), import.meta.env)
  )
    headers.set("X-Robots-Tag", "noindex, nofollow");
  // Eligible responses retain upstream directives, including any upstream noindex.
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const CHECKER_PATH = "/tools/ats-resume-checker";
const SALARY_PATH = "/tools/in-hand-salary-calculator";
const COVER_PATH = "/tools/cover-letter-generator";
const DASHBOARD_CSP =
  "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' ws://127.0.0.1:8080 https://vaaotbjrtndrtijfsfqs.supabase.co; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'none'; frame-ancestors 'none'";
function protectDashboardResponse(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", DASHBOARD_CSP);
  headers.set("Cache-Control", "private, no-store");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
// No reporting endpoint: even CSP violation reports must not carry private data.
const CHECKER_CSP =
  "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src blob:; frame-ancestors 'none'";

function protectCheckerResponse(response: Response, unlisted = false): Response {
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", CHECKER_CSP);
  headers.set("Cache-Control", "no-store");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  // Only a production-mode release is indexable. Preserve any upstream noindex policy.
  if (
    unlisted ||
    !import.meta.env.PROD ||
    import.meta.env.MODE !== "production" ||
    response.status >= 400
  )
    headers.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const url = new URL(request.url);
    let path = url.pathname;
    try {
      path = decodeURIComponent(path);
    } catch {
      /* Malformed paths never match a valid checker route. */
    }
    const normalized = path.replace(/\/+/g, "/").replace(/\/+$/, "").toLowerCase();
    const isInterview =
      normalized === "/interview-preparation" || normalized.startsWith("/interview-preparation/");
    if (normalized === "/dashboard" || normalized.startsWith("/dashboard/")) {
      const protect = protectDashboardResponse;
      if (request.method !== "GET" && request.method !== "HEAD")
        return protect(new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } }));
      if (url.search || url.pathname !== normalized)
        return protect(new Response(null, { status: 303, headers: { Location: normalized } }));
      // Authenticated dashboard access is development-only; production remains blocked.
      if (
        !import.meta.env.DEV ||
        import.meta.env.MODE !== "development" ||
        url.hostname !== "127.0.0.1" ||
        url.port !== "8080"
      )
        return protect(new Response("Dashboard access is not activated.", { status: 403 }));
      try {
        const handler = await getServerEntry();
        const response = await handler.fetch(request, env, ctx);
        return protect(
          response.status >= 500
            ? new Response("The private dashboard is temporarily unavailable.", { status: 500 })
            : response,
        );
      } catch {
        return protect(
          new Response("The private dashboard is temporarily unavailable.", { status: 500 }),
        );
      }
    }
    const privatePath =
      normalized === CHECKER_PATH
        ? CHECKER_PATH
        : normalized === SALARY_PATH
          ? SALARY_PATH
          : normalized === COVER_PATH
            ? COVER_PATH
            : null;
    if (privatePath) {
      const protect = (response: Response) =>
        protectCheckerResponse(response, privatePath === SALARY_PATH);
      const unavailable =
        privatePath === COVER_PATH
          ? "The cover letter builder is temporarily unavailable."
          : privatePath === SALARY_PATH
            ? "The calculator is temporarily unavailable."
            : "The checker is temporarily unavailable.";
      // Never pass submitted bodies or arbitrary query strings into SSR.
      if (request.method !== "GET" && request.method !== "HEAD")
        return protect(new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } }));
      if (url.search || url.pathname !== privatePath)
        return protect(
          new Response(null, {
            status: 303,
            headers: { Location: privatePath },
          }),
        );
      try {
        const handler = await getServerEntry();
        const response = await handler.fetch(request, env, ctx);
        return protect(
          response.status >= 500
            ? new Response(unavailable, {
                status: 500,
                headers: { "content-type": "text/plain; charset=utf-8" },
              })
            : response,
        );
      } catch {
        return protect(
          new Response(unavailable, {
            status: 500,
            headers: { "content-type": "text/plain; charset=utf-8" },
          }),
        );
      }
    }
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      const normalizedResponse = await normalizeCatastrophicSsrResponse(response);
      return protectAdvertisingResponse(
        isInterview ? protectInterviewIndexing(normalizedResponse, url) : normalizedResponse,
      );
    } catch (error) {
      console.error(error);
      const response = new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
      return protectAdvertisingResponse(
        isInterview ? protectInterviewIndexing(response, url) : response,
      );
    }
  },
};
