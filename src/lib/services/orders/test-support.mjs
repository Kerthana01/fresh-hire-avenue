import { loadBlog, development, production } from "../../blog/test-support.mjs";
export { production };
export const A = "88546175-0109-481f-b04e-b3da1a296152";
export const B = "0520d4f6-11b8-4496-86d4-f3fc03ffe87b";
export const key = "11111111-1111-4111-8111-111111111111";
export const load = (file, options = {}) =>
  loadBlog("lib/services/orders/" + file, {
    env: development,
    globals: {
      TextDecoder,
      AbortController,
      setTimeout,
      clearTimeout,
      process: { env: {} },
      fetch: () => {
        throw Error("Offline tests forbid network");
      },
    },
    ...options,
  });
export const plain = (value) => JSON.parse(JSON.stringify(value));
export const owner = (id = A) => ({
  id,
  token: id === A ? "synthetic-A" : "synthetic-B",
  verifiedAt: "2026-12-01T00:00:00Z",
});
export function submission(offering, overrides = {}) {
  return {
    requestKey: key,
    offering: offering.key,
    catalogueVersion: offering.catalogueVersion,
    policyVersion: offering.policyVersion,
    name: "Alex Example",
    email: "alex@example.invalid",
    requirements: "Fictional service scope.",
    acceptance: true,
    fictional: true,
    ...overrides,
  };
}
export function fakeTransport() {
  const records = new Map(),
    calls = [];
  let sequence = 1;
  const transport = {
    calls,
    records,
    failReadback: false,
    alterReadback: null,
    async verify(token) {
      if (!["synthetic-A", "synthetic-B"].includes(token)) throw Error("SENSITIVE_ERROR");
      return { id: token === "synthetic-A" ? A : B, email_confirmed_at: owner().verifiedAt };
    },
    async request(path, init = {}, token) {
      calls.push({ path, method: init.method ?? "GET", body: init.body, token });
      if (path.startsWith("customer_service_orders?"))
        return {
          status: 200,
          data: [...records.values()].filter(
            (r) => r.customer_user_id === (token === "synthetic-A" ? A : B),
          ),
        };
      const url = new URL("http://offline/" + path);
      if (init.method === "POST") {
        const input = JSON.parse(init.body);
        if (records.has(input.request_key)) return { status: 409, data: { code: "23505" } };
        const row = {
          ...input,
          id: "22222222-2222-4222-8222-" + String(sequence).padStart(12, "0"),
          public_reference: "CA-" + String(sequence++).padStart(32, "a"),
          currency: "INR",
          quote_version: 1,
          quote_state: "draft",
          tax_treatment: "pending",
          quoted_total_paise: null,
          accepted_at: null,
          payment_state: "unpaid",
          fulfilment_state: "awaiting_scope",
          environment: "sandbox",
          synthetic_only: true,
          created_at: "2026-12-19T00:00:00Z",
        };
        records.set(input.request_key, row);
        return { status: 201, data: [row] };
      }
      const id = url.searchParams.get("request_key")?.slice(3),
        userId = url.searchParams.get("customer_user_id")?.slice(3);
      const row = records.get(id);
      if (transport.failReadback && row) return { status: 200, data: [] };
      if (!row || row.customer_user_id !== userId) return { status: 200, data: [] };
      return {
        status: 200,
        data: [transport.alterReadback ? { ...row, ...transport.alterReadback } : row],
      };
    },
  };
  return transport;
}
