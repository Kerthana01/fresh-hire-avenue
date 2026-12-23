import {
  CONTACT_API,
  CONTACT_TOPICS,
  CONTACT_DELIVERY_MESSAGES,
  validateContactDraft,
  type ContactDraft,
  type ContactDeliveryOutcome,
} from "./contact";

// Server-only public form ID. Set only after the form and its recipient are verified in Formspree.
// No API key, Gmail password, OAuth token or SMTP credential is needed for the form endpoint.
export const contactDeliveryConfig = Object.freeze({ formId: "maejlbnw", enabled: true });

type Environment = { DEV?: boolean; PROD?: boolean; MODE?: string };
type Result = { status: number; outcome: ContactDeliveryOutcome };
interface Dependencies {
  config: () => { formId: string; enabled: boolean };
  environment: Environment;
  fetcher: typeof fetch;
  now: () => number;
}

export const contactApiHeaders = () => ({
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
});

async function boundedJson(
  body: ReadableStream<Uint8Array> | null,
  limit: number,
): Promise<unknown> {
  if (!body) throw new Error("Missing body.");
  const reader = body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0,
    expired = false;
  const timer = setTimeout(() => {
    expired = true;
    void reader.cancel().catch(() => {});
  }, 5000);
  try {
    for (;;) {
      const next = await reader.read();
      if (expired) throw new Error("Body timeout.");
      if (next.done) break;
      size += next.value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        throw new Error("Body limit.");
      }
      chunks.push(next.value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } finally {
    clearTimeout(timer);
    reader.releaseLock();
  }
}

function submission(
  raw: unknown,
): { draft: ContactDraft; website: string; requestId: string } | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const allowed = ["topic", "name", "email", "subject", "message", "website", "requestId"];
  if (Object.keys(raw).some((key) => !allowed.includes(key))) return null;
  if (
    !("topic" in raw) ||
    !("name" in raw) ||
    !("email" in raw) ||
    !("subject" in raw) ||
    !("message" in raw) ||
    !("website" in raw) ||
    !("requestId" in raw)
  )
    return null;
  if (
    typeof raw.name !== "string" ||
    typeof raw.email !== "string" ||
    typeof raw.subject !== "string" ||
    typeof raw.message !== "string" ||
    typeof raw.website !== "string" ||
    typeof raw.requestId !== "string"
  )
    return null;
  const topic = CONTACT_TOPICS.find((item) => item.id === raw.topic);
  if (
    !topic ||
    raw.website.length > 200 ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw.requestId)
  )
    return null;
  const draft: ContactDraft = {
    topic: topic.id,
    name: raw.name,
    email: raw.email,
    subject: raw.subject,
    message: raw.message,
  };
  return Object.keys(validateContactDraft(draft)).length
    ? null
    : { draft, website: raw.website, requestId: raw.requestId };
}

export function createContactHandler(deps: Dependencies) {
  // Bounded, short-lived process memory only. No message text, emails, IPs or cookies are cached.
  const attempts = new Map<string, { digest: string; expires: number; task: Promise<Result> }>();
  let rateStart = 0,
    count = 0;
  const respond = (result: Result, extra: Record<string, string> = {}) =>
    Response.json(
      { outcome: result.outcome, message: CONTACT_DELIVERY_MESSAGES[result.outcome] },
      { status: result.status, headers: { ...contactApiHeaders(), ...extra } },
    );
  return async (request: Request): Promise<Response> => {
    try {
      const url = new URL(request.url);
      const local =
        deps.environment.DEV === true &&
        deps.environment.PROD === false &&
        deps.environment.MODE === "development" &&
        url.origin === "http://127.0.0.1:8080";
      if (!local || url.pathname !== CONTACT_API || url.search)
        return respond({ status: 404, outcome: "unavailable" });
      const config = deps.config();
      const enabled = config.enabled === true && /^[a-z0-9]{6,64}$/i.test(config.formId);
      if (request.method === "GET")
        return Response.json({ enabled }, { headers: contactApiHeaders() });
      if (request.method !== "POST")
        return respond({ status: 405, outcome: "blocked" }, { Allow: "GET, POST" });
      if (
        request.headers.get("origin") !== url.origin ||
        request.headers.get("sec-fetch-site") === "cross-site"
      )
        return respond({ status: 403, outcome: "blocked" });
      if (!enabled) return respond({ status: 503, outcome: "unavailable" });
      if (
        request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
        "application/json"
      )
        return respond({ status: 415, outcome: "invalid" });
      const rawLength = request.headers.get("content-length");
      if (rawLength && (!/^\d+$/.test(rawLength) || Number(rawLength) > 16384))
        return respond({ status: 413, outcome: "invalid" });
      let parsed: ReturnType<typeof submission>;
      try {
        parsed = submission(await boundedJson(request.body, 16384));
      } catch {
        return respond({ status: 400, outcome: "invalid" });
      }
      if (!parsed) return respond({ status: 422, outcome: "invalid" });
      if (parsed.website) return respond({ status: 422, outcome: "spam" });
      const payload = parsed;
      const now = deps.now();
      for (const [key, entry] of attempts) if (entry.expires <= now) attempts.delete(key);
      const bytes = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(parsed.draft)),
      );
      const digest = Array.from(new Uint8Array(bytes), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      const previous = attempts.get(parsed.requestId);
      if (previous)
        return previous.digest === digest
          ? respond(await previous.task)
          : respond({ status: 409, outcome: "blocked" });
      if (now - rateStart >= 60000) {
        rateStart = now;
        count = 0;
      }
      if (count >= 5 || attempts.size >= 200)
        return respond({ status: 429, outcome: "rate" }, { "Retry-After": "60" });
      count++;
      const task = (async (): Promise<Result> => {
        try {
          const { draft } = payload;
          const topic = CONTACT_TOPICS.find((item) => item.id === draft.topic);
          if (!topic) return { status: 422, outcome: "invalid" };
          const response = await deps.fetcher(`https://formspree.io/f/${config.formId}`, {
            method: "POST",
            cache: "no-store",
            credentials: "omit",
            redirect: "error",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
              Referer: url.origin + "/contact",
              Origin: url.origin,
            },
            body: JSON.stringify({
              name: draft.name.trim(),
              email: draft.email.trim(),
              subject: "Career Alerts — " + (draft.subject.trim() || topic.title),
              message: draft.message.trim(),
              enquiry_type: topic.title,
              request_reference: payload.requestId,
              _gotcha: "",
            }),
            signal: AbortSignal.timeout(15000),
          });
          if (
            response.redirected ||
            (response.url && new URL(response.url).origin !== "https://formspree.io")
          )
            return { status: 502, outcome: "uncertain" };
          if (response.status === 429) return { status: 429, outcome: "rate" };
          if (response.status >= 500) return { status: 502, outcome: "uncertain" };
          if (!response.ok) return { status: 503, outcome: "unavailable" };
          if (!response.headers.get("content-type")?.includes("application/json"))
            return { status: 502, outcome: "uncertain" };
          const data = await boundedJson(response.body, 8192);
          if (data && typeof data === "object" && "next" in data && data.next !== undefined) {
            if (typeof data.next !== "string") return { status: 502, outcome: "uncertain" };
            const next = new URL(data.next, "https://formspree.io");
            if (next.origin !== "https://formspree.io" || !/^\/thanks\/?$/.test(next.pathname))
              return { status: 422, outcome: "spam" };
          }
          return data && typeof data === "object" && "ok" in data && data.ok === true
            ? { status: 200, outcome: "received" }
            : { status: 502, outcome: "uncertain" };
        } catch {
          return { status: 502, outcome: "uncertain" };
        }
      })();
      attempts.set(parsed.requestId, { digest, expires: now + 900000, task });
      return respond(await task);
    } catch {
      return respond({ status: 503, outcome: "unavailable" });
    }
  };
}

export const handleContact = createContactHandler({
  config: () => contactDeliveryConfig,
  environment: import.meta.env,
  fetcher: (input, init) => globalThis.fetch(input, init),
  now: () => Date.now(),
});
