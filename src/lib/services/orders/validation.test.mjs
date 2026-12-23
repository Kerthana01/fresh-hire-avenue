import assert from "node:assert/strict";
import { test } from "node:test";
import { load, plain, submission, production } from "./test-support.mjs";
const catalogue = await load("catalogue.server.ts");
const validation = await load("validation.ts");
const offerings = catalogue.serverCatalogue();
test("server catalogue preserves all six prices, scope and approval-sensitive offerings", () => {
  assert.deepEqual(
    plain(offerings.map((o) => o.basePaise)),
    [49900, 99900, 29900, 49900, 199900, 39900],
  );
  for (const o of offerings) {
    assert.ok(o.deliverables.length);
    assert.ok(o.scope);
    assert.ok(o.policySnapshot.includes("initial_delivery"));
    assert.ok(o.policySnapshot.length < 7000);
  }
  assert.equal(offerings[5].sessionMinutes, 30);
  assert.equal(offerings[5].revisions, null);
});
test("production server catalogue cannot expose a payable catalogue", async () => {
  const prod = await load("catalogue.server.ts", { env: production });
  assert.throws(() => prod.serverCatalogue(), /unavailable/);
});
for (const o of offerings)
  test("canonical fictional submission validates: " + o.key, () => {
    const d = validation.validateSubmission(
      submission(o, {
        name: " Alex Example ",
        email: "ALEX@EXAMPLE.INVALID",
        requirements: " Fictional scope. ",
      }),
    );
    assert.equal(d.email, "alex@example.invalid");
    assert.equal(d.name, "Alex Example");
  });
for (const [field, value] of Object.entries({
  name: "a".repeat(101),
  email: "real@example.com",
  requirements: "x".repeat(1001),
  requestKey: "not-a-uuid",
  catalogueVersion: "x".repeat(81),
  policyVersion: "",
  acceptance: false,
  fictional: false,
  offering: "unknown",
}))
  test("reject invalid " + field, () =>
    assert.throws(
      () => validation.validateSubmission(submission(offerings[0], { [field]: value })),
      /invalid/,
    ),
  );
for (const field of [
  "customer_user_id",
  "customer_verified_at",
  "base_amount_paise",
  "tax_amount_paise",
  "quote_state",
  "accepted_at",
  "scope_confirmed_at",
  "last_admin_actor",
  "payment_state",
])
  test("reject client authority field " + field, () =>
    assert.throws(
      () => validation.validateSubmission({ ...submission(offerings[0]), [field]: "forged" }),
      /invalid/,
    ),
  );
test("wrong types, nulls, arrays and controls are rejected without reflecting private input", () => {
  for (const v of [
    null,
    [],
    {},
    "private",
    { ...submission(offerings[0]), name: "PRIVATE\0VALUE" },
    { ...submission(offerings[0]), email: null },
  ])
    assert.throws(() => validation.validateSubmission(v), /^Error: invalid$/);
});
test("safe auth returns preserve dashboard routes and only the two service documents", async () => {
  const m = await load("auth-return.ts");
  for (const p of ["/career-services/checkout", "/career-services/orders", "/dashboard"])
    assert.equal(m.safeAuthReturn(p), p);
  for (const p of [
    "https://outside.invalid",
    "//outside.invalid",
    "/admin",
    "/career-services/orders?id=private",
    "/career-services/checkout#private",
  ])
    assert.equal(m.safeAuthReturn(p), null);
});
