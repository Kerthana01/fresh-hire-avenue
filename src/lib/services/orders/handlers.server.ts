import { checkoutDocumentAllowed, checkoutPreviewHeaders } from "../checkout-document";
import { serverCatalogue } from "./catalogue.server";
import { verifyOrderCustomer } from "./auth.server";
import { hasOrderServerSecret, orderTransport, type OrderTransport } from "./database.server";
import { createDraft, listOrders } from "./repository.server";
import { ORDER_API, OrderError } from "./types";
import { validateSubmission } from "./validation";
import { careerServicesAvailable } from "../release";

const rate = new Map<string, { start: number; count: number }>();
const errorMessages = {
  invalid: "Check the required fields and use fictional .invalid contact details only.",
  auth: "Sign in with an existing verified development account.",
  stale: "The catalogue changed. Reload and review the scope again.",
  conflict:
    "This request cannot be confirmed with these details. Check My Orders before starting another request.",
  unavailable: "Service requests are not available. No payment is enabled.",
  uncertain:
    "The request outcome could not be confirmed. Retry confirmation with the same request or check My Orders.",
  rate: "Too many requests. Wait a minute before trying again.",
};
export interface OrderHandlerDependencies {
  transport: () => OrderTransport;
  enabled: () => boolean;
  now: () => number;
}
export function createOrderHandler(deps: OrderHandlerDependencies) {
  return async (request: Request) => {
    const respond = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
      Response.json(body, { status, headers: { ...checkoutPreviewHeaders(), ...extra } });
    try {
      const url = new URL(request.url);
      if (
        !checkoutDocumentAllowed(import.meta.env, url) ||
        ![ORDER_API, ORDER_API + "/catalogue"].includes(url.pathname) ||
        url.search
      )
        return respond({ error: "Not found." }, 404);
      if (
        !["GET", "POST"].includes(request.method) ||
        (url.pathname.endsWith("/catalogue") && request.method !== "GET")
      )
        return respond({ error: "Method unavailable." }, 405, {
          Allow: url.pathname.endsWith("/catalogue") ? "GET" : "GET, POST",
        });
      if (
        (request.headers.get("origin") !== null && request.headers.get("origin") !== url.origin) ||
        (request.method === "POST" && request.headers.get("origin") !== url.origin) ||
        request.headers.get("sec-fetch-site") === "cross-site"
      )
        return respond({ error: "Request origin rejected." }, 403);
      if (
        request.method === "POST" &&
        request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
          "application/json"
      )
        return respond({ error: "JSON is required." }, 415);
      // Disabled-by-default write gate is checked before initializing privileged transport.
      if (request.method === "POST" && !deps.enabled()) throw new OrderError("unavailable");
      const transport = deps.transport();
      const owner = await verifyOrderCustomer(request, transport);
      const now = deps.now();
      for (const [key, entry] of rate) if (now - entry.start >= 60000) rate.delete(key);
      const key = owner.id + ":" + request.method;
      const entry = rate.get(key) ?? { start: now, count: 0 };
      if (rate.size >= 500 && !rate.has(key)) throw new OrderError("rate");
      if (++entry.count > (request.method === "POST" ? 10 : 60)) throw new OrderError("rate");
      rate.set(key, entry);
      if (request.method === "GET") {
        const fixtureAccountAllowed =
          process.env.SERVICE_ORDER_APPROVED_FIXTURE === undefined ||
          (process.env.SERVICE_ORDER_APPROVED_FIXTURE === "fresher-s1" &&
            owner.id === "88546175-0109-481f-b04e-b3da1a296152");
        return url.pathname.endsWith("/catalogue")
          ? respond({
              offerings: serverCatalogue(),
              creationEnabled: deps.enabled() && fixtureAccountAllowed,
              testAccountRequired: !fixtureAccountAllowed,
              // Authenticated caller's own pseudonymous test label only.
              // No UUID, contact details, token or environment value is exposed.
              testIdentity: owner.id === "88546175-0109-481f-b04e-b3da1a296152" ? "A" : "B",
              fixtureConfiguration:
                process.env.SERVICE_ORDER_APPROVED_FIXTURE === undefined
                  ? "not_restricted"
                  : process.env.SERVICE_ORDER_APPROVED_FIXTURE === "fresher-s1"
                    ? "approved"
                    : "invalid",
            })
          : respond(await listOrders(transport, owner));
      }
      let bytes = 0;
      const chunks: Uint8Array[] = [];
      const reader = request.body?.getReader();
      if (!reader) throw new OrderError("invalid");
      let timedOut = false;
      const timeout = setTimeout(() => {
        timedOut = true;
        void reader.cancel().catch(() => {});
      }, 5000);
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          if (bytes > 16384) {
            await reader.cancel();
            return respond({ error: "Request too large." }, 413);
          }
          chunks.push(value);
        }
        if (timedOut) throw new OrderError("invalid");
      } finally {
        clearTimeout(timeout);
        reader.releaseLock();
      }
      const body = new Uint8Array(bytes);
      let offset = 0;
      for (const chunk of chunks) {
        body.set(chunk, offset);
        offset += chunk.byteLength;
      }
      let value: unknown;
      try {
        value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
      } catch {
        throw new OrderError("invalid");
      }
      const input = validateSubmission(value);
      // Optional operator-only scope for the single approved hosted fixture.
      // This is never client-controlled and cannot broaden the normal write gate.
      const fixture = process.env.SERVICE_ORDER_APPROVED_FIXTURE;
      if (
        fixture !== undefined &&
        (fixture !== "fresher-s1" ||
          owner.id !== "88546175-0109-481f-b04e-b3da1a296152" ||
          input.offering !== "resume-creation:fresher" ||
          input.name !== "CA2 Test Customer" ||
          input.email !== "ca2.fresher.s1@example.invalid" ||
          input.requirements !== "Fictional resume creation test for a software fresher.")
      )
        return respond(
          {
            error: "This test accepts only Account A's approved Fresher Resume Creation details.",
            code: "fixture",
            submissionAttempted: false,
          },
          400,
        );
      const order = await createDraft(transport, owner, input, serverCatalogue());
      return respond({ order, confirmed: true }, 200);
    } catch (error) {
      const code = error instanceof OrderError ? error.code : "uncertain";
      const status = {
        invalid: 400,
        auth: 401,
        stale: 409,
        conflict: 409,
        unavailable: 503,
        uncertain: 503,
        rate: 429,
      }[code];
      return respond({ error: errorMessages[code], code }, status);
    }
  };
}
const developmentOrderHandler = createOrderHandler({
  transport: orderTransport,
  enabled: () => process.env.SERVICE_ORDER_CREATION_ENABLED === "true" && hasOrderServerSecret(),
  now: () => Date.now(),
});
export const handleServiceOrders = (request: Request) => {
  if (!careerServicesAvailable())
    return Promise.resolve(
      Response.json(
        { error: "Career Services are temporarily unavailable." },
        {
          status: 404,
          headers: checkoutPreviewHeaders(),
        },
      ),
    );
  return developmentOrderHandler(request);
};
