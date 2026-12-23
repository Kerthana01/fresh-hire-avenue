import assert from "node:assert/strict";
import { test } from "node:test";
import { load, plain, submission, fakeTransport, owner, key, A, B } from "./test-support.mjs";
const { serverCatalogue } = await load("catalogue.server.ts");
const { createDraft, listOrders } = await load("repository.server.ts");
const offerings = serverCatalogue();
for (const o of offerings)
  test("confirmed draft creation and readback: " + o.key, async () => {
    const t = fakeTransport(),
      data = submission(o);
    const result = await createDraft(t, owner(), data, offerings);
    assert.equal(result.paymentState, "unpaid");
    assert.equal(result.quoteState, "draft");
    assert.equal(result.basePaise, o.basePaise);
    const payload = JSON.parse(t.calls.find((c) => c.method === "POST").body);
    assert.equal(payload.customer_user_id, A);
    assert.equal(payload.customer_verified_at, owner().verifiedAt);
    assert.ok(!("accepted_at" in payload));
    assert.ok(!("scope_confirmed_at" in payload));
    assert.ok(!("availability_confirmed_at" in payload));
    assert.ok(!("tax_amount_paise" in payload));
    const stored = t.records.get(key);
    assert.equal(stored.tax_treatment, "pending");
    assert.equal(stored.quoted_total_paise, null);
    const ack = JSON.parse(payload.policy_snapshot).submissionAcknowledgement;
    assert.equal(ack.scopeAcknowledged, true);
    assert.equal(ack.finalQuotationAccepted, false);
    assert.equal(t.calls.filter((c) => c.method === "POST").length, 1);
    assert.match(t.calls.at(-1).path, new RegExp("customer_user_id=eq." + A));
    assert.doesNotMatch(
      JSON.stringify(result),
      /Alex|example.invalid|requirements|customer_user_id|verifiedAt|provider/,
    );
    if (o.key === "career-guidance:standard") {
      assert.equal(payload.revision_kind, null);
      assert.equal(payload.revision_rounds, null);
    }
  });
test("same-key replay confirms one existing owner draft without another INSERT", async () => {
  const t = fakeTransport(),
    d = submission(offerings[0]);
  const a = await createDraft(t, owner(), d, offerings),
    b = await createDraft(t, owner(), d, offerings);
  assert.equal(a.id, b.id);
  assert.equal(t.calls.filter((c) => c.method === "POST").length, 1);
});
test("concurrent same-key submissions converge on one confirmed draft", async () => {
  const t = fakeTransport(),
    d = submission(offerings[0]);
  const [a, b] = await Promise.all([
    createDraft(t, owner(), d, offerings),
    createDraft(t, owner(), d, offerings),
  ]);
  assert.equal(a.id, b.id);
  assert.equal(t.records.size, 1);
});
test("cross-owner idempotency-key collision reveals no other customer record", async () => {
  const t = fakeTransport(),
    d = submission(offerings[0]);
  await createDraft(t, owner(), d, offerings);
  await assert.rejects(createDraft(t, owner(B), d, offerings), /conflict/);
  assert.equal(t.records.size, 1);
});
test("changed content cannot reuse an accepted submission key", async () => {
  const t = fakeTransport(),
    d = submission(offerings[0]);
  await createDraft(t, owner(), d, offerings);
  await assert.rejects(
    createDraft(t, owner(), { ...d, requirements: "Different fictional scope" }, offerings),
    /conflict/,
  );
  assert.equal(t.calls.filter((c) => c.method === "POST").length, 1);
});
test("stale catalogue or policy rejects before insertion", async () => {
  for (const field of ["catalogueVersion", "policyVersion"]) {
    const t = fakeTransport();
    await assert.rejects(
      createDraft(t, owner(), submission(offerings[0], { [field]: "old" }), offerings),
      /stale/,
    );
    assert.equal(t.records.size, 0);
  }
});
test("201 alone is never success when subsequent readback is empty", async () => {
  const t = fakeTransport();
  t.failReadback = true;
  await assert.rejects(createDraft(t, owner(), submission(offerings[0]), offerings), /uncertain/);
  assert.equal(t.records.size, 1);
  assert.equal(t.calls.filter((c) => c.method === "POST").length, 1);
});
for (const [field, value] of Object.entries({
  contact_name: "Changed",
  base_amount_paise: 1,
  scope_summary: "Wrong scope",
  accepted_at: "2026-12-19",
  customer_user_id: B,
  quote_version: 2,
  customer_verified_at: null,
}))
  test("readback rejects mismatched " + field, async () => {
    const t = fakeTransport();
    t.alterReadback = { [field]: value };
    await assert.rejects(createDraft(t, owner(), submission(offerings[0]), offerings), /conflict/);
  });
test("PostgREST timezone formatting does not break verified timestamp readback", async () => {
  const t = fakeTransport();
  t.alterReadback = { customer_verified_at: "2026-12-01T00:00:00+00:00" };
  assert.ok((await createDraft(t, owner(), submission(offerings[0]), offerings)).reference);
});
test("network exceptions cause no automatic second INSERT", async () => {
  const t = fakeTransport();
  const request = t.request;
  t.request = async (...args) => {
    if (args[1]?.method === "POST") throw Error("private network detail");
    return request(...args);
  };
  await assert.rejects(createDraft(t, owner(), submission(offerings[0]), offerings));
  assert.equal(t.records.size, 0);
});
test("My Orders uses owner RLS token and safe projection, with honest empty state", async () => {
  const t = fakeTransport();
  assert.deepEqual(plain(await listOrders(t, owner())), { orders: [], hasMore: false });
  await createDraft(t, owner(), submission(offerings[0]), offerings);
  assert.equal((await listOrders(t, owner())).orders.length, 1);
  assert.equal((await listOrders(t, owner(B))).orders.length, 0);
  assert.equal(t.calls.at(-1).token, "synthetic-B");
  assert.match(t.calls.at(-1).path, /^customer_service_orders\?select=/);
  assert.doesNotMatch(t.calls.at(-1).path, /contact_email|requirements|provider/);
});
test("malformed lists and query errors are never presented as empty success", async () => {
  for (const r of [
    { status: 500, data: [] },
    { status: 200, data: {} },
  ])
    await assert.rejects(listOrders({ request: async () => r }, owner()));
});
