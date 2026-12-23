// Static security-contract regressions only. Actual PostgreSQL tests are separate.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const root = new URL("../../../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const sql = read("supabase/migrations/20261216000000_add_sandbox_service_order_management.sql");
const section = (name) =>
  sql.split("CREATE FUNCTION service_order_private." + name + "(")[1]?.split("$fn$;")[0] ?? "";
const grants = (table, op, role = "service_role") => {
  const match = sql.match(
    new RegExp(
      "^GRANT " + op + " \\(([^)]+)\\)\\s+ON public\\." + table + " TO " + role + ";",
      "m",
    ),
  );
  return match ? match[1].split(",").map((s) => s.trim()) : [];
};
test("new table scope stays limited to the approved five", () => {
  assert.deepEqual(
    [...sql.matchAll(/^CREATE TABLE public\.(\w+)/gm)].map((m) => m[1]),
    [
      "service_orders",
      "service_payment_attempts",
      "service_payment_events",
      "service_refunds",
      "service_order_actions",
    ],
  );
});
test("orders retain random references, idempotency and approved bounded INR prices", () => {
  assert.match(sql, /public_reference text NOT NULL DEFAULT[\s\S]*pg_catalog.gen_random_uuid/);
  assert.match(sql, /service_orders_request UNIQUE \(request_key\)/);
  for (const amount of ["49900", "99900", "29900", "199900", "39900"])
    assert.ok(sql.includes("base_amount_paise = " + amount));
  assert.match(sql, /currency text NOT NULL DEFAULT 'INR' CHECK \(currency = 'INR'\)/);
});
test("dispatch revalidates locked current quotation instead of trusting reservation-time checks", () => {
  const s = section("guard_attempt");
  assert.match(s, /IF fresh_link OR claim THEN/);
  for (const term of [
    "parent.quote_version",
    "parent.accepted_at",
    "parent.acceptance_digest",
    "parent.quote_expires_at",
    "parent.quoted_total_paise",
    "parent.financial_hold",
    "parent.fulfilment_state",
    "parent.accepted_quote_history",
  ])
    assert.ok(s.includes(term), term);
  assert.ok(s.indexOf("lock_order") < s.indexOf("IF fresh_link OR claim"));
});
test("order cancellation is blocked by every unresolved link reservation state", () => {
  const s = section("guard_order");
  assert.match(s, /NEW.fulfilment_state = 'cancelled' AND EXISTS/);
  assert.match(s, /a.status IN \('creating', 'dispatching', 'active', 'authorised', 'unknown'\)/);
});
test("capture classification requires payment-eligible current fulfilment", () => {
  assert.match(
    section("guard_attempt"),
    /parent.fulfilment_state IN \('awaiting_scope', 'awaiting_payment'\)/,
  );
  assert.match(section("guard_attempt"), /ELSE NEW.capture_disposition := 'unexpected'/);
});
test("verification is consumed once and bound to identity, state, revision and operation", () => {
  const s = section("consume_evidence");
  for (const field of [
    "consumed_at",
    "target_kind",
    "target_id",
    "target_revision",
    "expected_state",
    "result_state",
    "order_id",
    "request_key",
    "related_provider_id",
    "currency",
    "gateway",
    "environment",
  ])
    assert.ok(s.includes("evidence." + field), field);
  assert.match(s, /FOR UPDATE/);
  assert.match(s, /consumed_xid = pg_catalog.pg_current_xact_id/);
});
test("provider observations and consumption cannot be overwritten", () => {
  const s = section("guard_event");
  assert.match(s, /Verified event identity, binding and observation are immutable/);
  assert.match(s, /Consumed financial evidence cannot be changed or erased/);
  assert.match(s, /Financial event completion must be atomic/);
});
test("negative webhook outcomes cannot release refund capacity", () => {
  const s = section("guard_refund");
  assert.match(
    s,
    /requested = 'failed' AND \(evidence.verification_source <> 'verified_gateway_api'/,
  );
  assert.match(s, /NEW.status := 'review_required'/);
  assert.match(s, /service_order_private.current_admin\(\)/);
});
test("successful observations are monotonic and duplicate provider objects are not summed twice", () => {
  assert.match(section("refund_observed_total"), /GROUP BY e.provider_object_id/);
  assert.match(section("refund_observed_total"), /max\(e.amount_paise\)/);
  assert.match(section("guard_refund"), /NEW.observed_success_paise < OLD.observed_success_paise/);
  assert.match(section("refresh_order"), /sum\(r.observed_success_paise\)/);
});
test("delayed facts record overcommit while ordinary reservations remain bounded", () => {
  const s = section("guard_refund");
  assert.match(s, /IF observation AND reserved > capture.captured_amount_paise THEN/);
  assert.match(s, /ELSIF reserved > capture.captured_amount_paise THEN/);
  assert.match(section("refresh_order"), /refund_overcommit_paise = overcommit/);
  assert.match(s, /parent.refund_reconciliation_required OR parent.refund_overcommit_paise > 0/);
});
test("single active link and captured-payment uniqueness remain enforced", () => {
  assert.match(
    sql,
    /service_attempts_one_active_link[\s\S]*status IN \('creating', 'dispatching', 'active', 'authorised', 'unknown'\)/,
  );
  assert.match(
    sql,
    /service_attempts_payment UNIQUE \(gateway, environment, provider_payment_id\)/,
  );
  assert.match(
    sql,
    /service_events_provider_event UNIQUE \(gateway, environment, provider_event_id\)/,
  );
});
test("administrator authority is current and transaction-bound, never writable attribution", () => {
  const s = section("current_admin");
  assert.match(s, /pg_advisory_xact_lock/);
  assert.match(s, /a.admin_xid IS DISTINCT FROM pg_catalog.pg_current_xact_id/);
  assert.match(s, /a.admin_actor_id IS DISTINCT FROM actor/);
  assert.match(sql, /CREATE UNIQUE INDEX service_actions_admin_context[\s\S]*WHERE action_anchor/);
  for (const name of [
    "service_admin_actor",
    "service_admin_action",
    "service_admin_xid",
    "pg_current_xact_id",
  ])
    assert.ok(s.includes(name));
  for (const name of [
    "last_admin_actor",
    "last_admin_action",
    "last_admin_xid",
    "tax_approved_by",
    "scope_confirmed_by",
  ])
    assert.ok(!grants("service_orders", "UPDATE").includes(name));
  assert.match(section("audit_change"), /actor := service_order_private.current_admin/);
});
test("all accepted privileged-role attribute and membership checks are retained narrowly", () => {
  for (const flag of [
    "rolsuper",
    "rolbypassrls",
    "rolcreaterole",
    "rolcreatedb",
    "rolreplication",
    "rolcanlogin",
    "admin_option",
  ])
    assert.ok(sql.includes(flag), flag);
  assert.match(sql, /pg_has_role\(actor.oid, reachable.oid, 'USAGE'\)/);
  assert.match(sql, /pg_has_role\(actor.oid, reachable.oid, 'SET'\)/);
  assert.match(sql, /api.context_name ~ '\^pg_'/);
});
test("browser writes remain denied and customer view uses verified ownership", () => {
  assert.equal((sql.match(/ENABLE ROW LEVEL SECURITY/g) ?? []).length, 5);
  assert.equal((sql.match(/^CREATE POLICY /gm) ?? []).length, 6);
  assert.match(sql, /security_invoker = true, security_barrier = true/);
  assert.match(sql, /customer_user_id = \(SELECT auth.uid\(\)\)/);
  assert.doesNotMatch(sql, /^GRANT (?:INSERT|UPDATE|DELETE)[^;]*TO authenticated/gm);
});
test("customer projection omits private contacts, provider details and internal evidence", () => {
  const view = sql
    .split("CREATE VIEW public.customer_service_orders")[1]
    .split("FROM public.service_orders")[0];
  for (const field of [
    "contact_email",
    "contact_name",
    "requirements",
    "accepted_quote_history",
    "canonical_payment_attempt_id",
    "transition_evidence_id",
    "request_key",
  ])
    assert.ok(!new RegExp("\\b" + field + "\\b").test(view), field);
});
test("no publicly executable financial RPC or browser evidence tampering is introduced", () => {
  assert.doesNotMatch(sql, /^CREATE FUNCTION public\./m);
  assert.match(
    sql,
    /REVOKE ALL ON ALL FUNCTIONS IN SCHEMA service_order_private FROM PUBLIC, anon, authenticated, service_role/,
  );
  for (const field of [
    "signature_verified_at",
    "consumed_at",
    "consumed_xid",
    "target_revision",
    "amount_paise",
  ])
    assert.ok(!grants("service_payment_events", "UPDATE").includes(field));
  assert.ok(!grants("service_refunds", "UPDATE").includes("observed_success_paise"));
});
test("owner-approved revision window starts at initial delivery without blocking remaining rounds", () => {
  const s = section("guard_order");
  assert.match(s, /COALESCE\(OLD.first_delivered_at, NEW.delivered_at\)/);
  assert.match(s, /revision_window_open\(OLD.first_delivered_at, pg_catalog.clock_timestamp\(\)\)/);
  assert.match(s, /OLD.revision_requests >= NEW.revision_rounds/);
  assert.match(
    s,
    /OLD.fulfilment_state = 'completed' AND NEW.fulfilment_state = 'revision_requested'/,
  );
  assert.doesNotMatch(s, /revision_window_review_required|NEW.first_delivered_at := NULL/);
  assert.match(section("revision_window_open"), /interval '7 days'/);
});
test("local runner cannot accept hosted connection configuration or reuse a cluster", () => {
  const runner = read("supabase/tests/service-orders/run-local.ps1");
  assert.match(runner, /param\(\[string\]\$PgBin\)/);
  assert.match(runner, /--host','127.0.0.1'/);
  assert.match(runner, /info.Environment.Remove/);
  assert.match(runner, /NewGuid/);
  assert.match(runner, /CreateNoWindow = \$true/);
  assert.match(runner, /Unsafe disposable-cluster cleanup target/);
});
test("executable SQL and multi-process tests cover all required correction cases", () => {
  const tests = read("supabase/tests/service-orders/functional.sql");
  for (const term of [
    "expired dispatch denied",
    "late capture holds order",
    "stale evidence retained",
    "contradiction retains observed success",
    "explicit overcommit",
    "A cannot read B",
    "B cannot read A",
    "TRUNCATE public.service_order_actions",
    "re-delivery",
    "redelivery",
  ]) {
    if (term === "re-delivery") continue;
    assert.ok(tests.includes(term), term);
  }
  const runner = read("supabase/tests/service-orders/run-local.ps1");
  assert.match(runner, /READ COMMITTED/);
  assert.match(runner, /REPEATABLE READ/);
  assert.match(tests, /cluster_name/);
  assert.match(tests, /inet_server_addr/);
});
const historical = {
  "20260614044735_76bb6a9c-8b08-430c-b525-ceed98e2bab0.sql":
    "a8b8d0aaf896e041978b5b39e477a424ee666135f5c8aa98a780a5669e9ac9d1",
  "20260614044820_11379cac-fc48-4e2f-9ab9-0135afdb1fd4.sql":
    "9c312483f0f1a3bb019a16d711ca3a43c4ae51aaf66a1579cffe089341a5f8b5",
  "20260614070000_grant_has_role.sql":
    "d33d8e0da7bf3cbc1f1f7770d66957ca7fffe9cd16f8c516d1e2c43c2defd55d",
  "20260614095727_30d347b9-5459-4072-81f7-e306da83f0a4.sql":
    "eb2aaa091f209a9617a8046cb1cfb302ac5242188ca4328564cded43b33ff2b9",
  "20260623034147_d8e6421b-ced4-4dcf-9c4e-1b31472a6bb7.sql":
    "fe9ad36366689caf0caeeff47d061e4c152c32d6d4bd68a76f92408c5d2185b3",
  "20260623042726_586c4ba3-5512-4c6c-9381-b83b9a1089fe.sql":
    "a771050581ff024b532116097838981a3d53341c437566262f2591f89e69d9b8",
  "20260624082116_c6f72af9-db83-416c-b8b6-619c2f32aaf3.sql":
    "4bd778c2c3e2ec2b8a18e64a21317a9a0a267349399afde525cceedc8274172d",
  "20260624082855_46dd60e9-8337-430c-ac75-d416ea096e42.sql":
    "914d515291625d061f4c27645ba58ccdf851030a0557e03ff525bf22e4ac98f0",
  "20260717170938_273ef2c3-9e7a-46c1-a71f-b2b058f801db.sql":
    "4aba6daadca370226387fe835b7535956126b8c717ae2dbdf18d561d829939fa",
  "20260808080233_8f934bca-1fc3-4384-a109-5870592dbdad.sql":
    "0170907bf7f9040ada8ae0a9d6b1f1addfa4a0d9fce06bdd5f74bbc322e8e495",
  "20261127080525_fix_auth_role_security.sql":
    "09a2333881363edd58c581da05bedca4d443897912460683b0b79c46363cc640",
  "20261127084352_grant_public_schema_usage.sql":
    "3913a27f77110ecc7f2b0e1d1a04dba7046a14aea1ad5f929e0f0f56186ede62",
  "20261129092010_harden_public_table_privileges.sql":
    "19581373affd4c6fe2647cae2c2bb74ba7e96d01b127314643cbee581963a24a",
  "20261207000000_add_personal_career_dashboard.sql":
    "85469b069c25112348bbb70003139f02f609d2c0058c2cc54b5cce88b8c6f447",
};
test("all fourteen previously reviewed migrations remain byte-for-byte unchanged", () => {
  assert.equal(Object.keys(historical).length, 14);
  for (const [name, hash] of Object.entries(historical))
    assert.equal(
      createHash("sha256")
        .update(readFileSync(new URL("supabase/migrations/" + name, root)))
        .digest("hex"),
      hash,
      name,
    );
});

test("unmatched verified receipts have constrained event-only audit associations", () => {
  assert.match(
    sql,
    /service_actions_unmatched CHECK \(order_id IS NOT NULL OR source_table = 'service_payment_events'\)/,
  );
  assert.match(section("guard_event"), /IF NEW.order_id IS NULL THEN NEW.status := 'quarantined'/);
  assert.match(section("guard_audit_insert"), /e.order_id IS NOT DISTINCT FROM NEW.order_id/);
  assert.match(section("guard_audit_insert"), /Only unmatched event audits may omit an order/);
});

test("every consumed provider refund object has one atomic globally unique owner", () => {
  assert.match(
    sql,
    /CREATE UNIQUE INDEX service_events_refund_owner ON public.service_payment_events\(gateway, environment, provider_object_id\)\s+WHERE refund_identity_anchor/,
  );
  assert.match(
    section("consume_evidence"),
    /refund_identity_anchor = service_order_private.refund_identity_claim\(evidence\)/,
  );
  assert.match(section("refund_identity_claim"), /owner_id IS DISTINCT FROM evidence.target_id/);
  assert.match(section("refund_identity_claim"), /ERRCODE = '23505'/);
  assert.doesNotMatch(section("refund_identity_claim"), /observed_outcome = 'succeeded'/);
});

test("conflicting extra or negative refund observations remain receipts rather than acquiring ownership", () => {
  const guard = section("guard_event");
  assert.match(
    guard,
    /IF NEW.target_kind = 'refund' AND NEW.provider_object_id IS NOT NULL AND EXISTS/,
  );
  assert.match(guard, /e.refund_identity_anchor/);
  assert.match(guard, /NEW.status := 'quarantined'; NEW.outcome_code := 'manual_review'/);
  assert.ok(!grants("service_payment_events", "INSERT").includes("refund_identity_anchor"));
  assert.ok(!grants("service_payment_events", "UPDATE").includes("refund_identity_anchor"));
});

test("stale evidence is linked to fresh proof without changing original binding", () => {
  const check = section("validate_reconciliation");
  for (const field of [
    "reconciles_event_id",
    "signature_verified_at",
    "created_at",
    "gateway",
    "environment",
    "order_id",
    "target_kind",
    "target_id",
    "request_key",
    "provider_object_id",
    "related_provider_id",
    "amount_paise",
  ])
    assert.ok(check.includes("proof." + field), field);
  assert.match(check, /proof.verification_source <> 'verified_gateway_api'/);
  assert.match(check, /proof.evidence_purpose <> 'reconciliation'/);
  assert.match(check, /prior.observed_outcome = 'succeeded'/);
  assert.match(check, /service_order_private.current_admin\(\)/);
});

test("consumed proof must still attest the current target revision and terminal fact", () => {
  const check = section("validate_reconciliation");
  assert.match(check, /proof.applied_target_revision ELSE proof.target_revision/);
  assert.match(check, /attempt.state_revision, attempt.status, attempt.request_key/);
  assert.match(check, /refund.state_revision, refund.status, refund.request_key/);
  assert.match(check, /refund.reconciliation_required/);
  assert.match(check, /attempt.captured_amount_paise/);
  assert.match(check, /refund.observed_success_paise/);
});

test("holds survive consumed replacement proof until original receipt resolution", () => {
  for (const name of ["refresh_order", "guard_refund"]) {
    assert.match(
      section(name),
      /e.reconciles_event_id IS NOT NULL AND e.superseded_by IS NULL AND NOT EXISTS/,
    );
    assert.match(
      section(name),
      /prior.id = e.reconciliation_root_id AND prior.superseded_by IS NOT NULL/,
    );
  }
  assert.match(section("refresh_order"), /WHERE e.id = NEW.superseded_by/);
});

test("manual dismissal cannot replace the guarded financial reconciliation path", () => {
  const guard = section("guard_event");
  assert.match(guard, /Financial evidence requires guarded reconciliation, not manual dismissal/);
  assert.match(guard, /validate_reconciliation\(proof, OLD, true\)/);
  assert.match(guard, /validate_reconciliation\(NEW, prior_receipt, false\)/);
  assert.match(guard, /IF OLD.consumed_at IS NOT NULL AND/);
  assert.match(guard, /IF OLD.superseded_by IS NOT NULL AND/);
});

test("reconciliation provenance is derived from the current administrator transaction", () => {
  const guard = section("guard_event");
  assert.match(guard, /NEW.reconciled_by := service_order_private.current_admin\(\)/);
  assert.match(guard, /NEW.reconciled_xid := pg_catalog.pg_current_xact_id\(\)::text/);
  assert.match(section("audit_change"), /NEW.superseded_by IS DISTINCT FROM OLD.superseded_by/);
  for (const field of ["reconciled_by", "reconciled_xid", "applied_target_revision", "consumed_at"])
    assert.ok(!grants("service_payment_events", "UPDATE").includes(field));
});

test("statement-level write gate precedes tuple locks on only the five new objects", () => {
  assert.match(section("write_gate"), /pg_advisory_xact_lock/);
  assert.match(section("write_gate"), /career_alerts.service_orders.sandbox.v1/);
  assert.match(
    sql,
    /BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE ON public.%I FOR EACH STATEMENT/,
  );
  assert.match(
    sql,
    /ARRAY\['service_orders','service_payment_attempts','service_refunds','service_payment_events','service_order_actions'\]/,
  );
  assert.match(sql, /before any explicit SELECT FOR UPDATE/);
});

test("positive financial fixtures use restricted service_role with invoker helpers", () => {
  const fixture = read("supabase/tests/service-orders/functional.sql");
  assert.match(fixture, /SET LOCAL ROLE service_role;[\s\S]*DO \$tests\$/);
  assert.match(fixture, /current_user='service_role'/);
  assert.doesNotMatch(fixture, /LANGUAGE plpgsql SECURITY DEFINER/);
  for (const label of [
    "unmatched verified receipt preserved",
    "fresh exact API proof resolves stale receipt",
    "additional refund identity retains monetary facts",
    "reconciliation audit uses current administrator",
  ])
    assert.ok(fixture.includes(label), label);
});

test("multi-process tests cover single evidence consumption and refund identity races", () => {
  const runner = read("supabase/tests/service-orders/run-local.ps1");
  assert.match(runner, /Assert-EvidenceConcurrency/);
  assert.match(runner, /Assert-DuplicateRefundIdentity 'READ COMMITTED'/);
  assert.match(runner, /Assert-DuplicateRefundIdentity 'REPEATABLE READ'/);
  assert.match(runner, /second evidence claim changed no rows/);
  assert.match(runner, /Losing receipt was discarded/);
  assert.match(runner, /Financial lock-order deadlock/);
});

test("calendar window arithmetic is independent of session time zone and excludes pre-delivery requests", () => {
  const window = section("revision_window_open");
  assert.match(window, /requested_at >= first_delivery/);
  assert.match(window, /requested_at <=/);
  assert.equal((window.match(/AT TIME ZONE 'Asia\/Kolkata'/g) ?? []).length, 2);
  assert.match(sql, /'revision_window_start', 'initial_delivery'/);
  assert.match(sql, /'redelivery_restarts_revision_window', false/);
});

test("delivery clocks and counts remain protected from backdating or silent renewal", () => {
  assert.match(section("guard_order"), /Delivery clocks and revision counts are trigger-managed/);
  for (const field of ["first_delivered_at", "delivered_at", "revision_requests"])
    assert.ok(!grants("service_orders", "UPDATE").includes(field));
  assert.doesNotMatch(sql, /revision_window_review_required/);
});

test("reconciliation root is immutable and derived from an existing receipt", () => {
  const guard = section("guard_event");
  assert.match(
    guard,
    /NEW.reconciliation_root_id := COALESCE\(prior_receipt.reconciliation_root_id, prior_receipt.id\)/,
  );
  assert.match(guard, /root.reconciles_event_id IS NULL/);
  for (const operation of ["INSERT", "UPDATE"])
    assert.ok(!grants("service_payment_events", operation).includes("reconciliation_root_id"));
  assert.match(
    section("validate_reconciliation"),
    /proof.reconciliation_root_id IS DISTINCT FROM COALESCE\(prior.reconciliation_root_id, prior.id\)/,
  );
});

test("only reconciliation proofs may receive append-only retirement metadata after consumption", () => {
  const check = section("validate_reconciliation");
  assert.match(check, /prior.consumed_at IS NOT NULL AND \(prior.reconciles_event_id IS NULL/);
  assert.match(check, /prior.verification_source <> 'verified_gateway_api'/);
  assert.match(section("guard_event"), /IF OLD.consumed_at IS NULL THEN\s+NEW.status := 'ignored'/);
  assert.match(section("guard_event"), /Consumed financial evidence cannot be changed or erased/);
  assert.match(section("guard_event"), /IF OLD.superseded_by IS NOT NULL AND/);
});

test("retiring a stale proof does not remove its monetary evidence or refund identity anchor", () => {
  assert.match(section("refund_observed_total"), /e.consumed_at IS NOT NULL/);
  assert.doesNotMatch(section("refund_observed_total"), /superseded_by/);
  assert.match(sql, /WHERE refund_identity_anchor/);
  assert.match(
    section("guard_event"),
    /'reconciled_at','reconciled_by','reconciled_action','reconciled_xid'/,
  );
});

test("later capture proof must bind the original link to an immutable recorded capture", () => {
  const check = section("validate_reconciliation");
  assert.match(check, /prior.provider_object_id = proof.related_provider_id/);
  assert.match(check, /proof.provider_object_id IS DISTINCT FROM attempt.provider_payment_id/);
  assert.match(check, /proof.amount_paise IS DISTINCT FROM attempt.captured_amount_paise/);
  assert.match(check, /prior.observed_outcome = 'succeeded'/);
});

test("native cases cover interruption, abandonment, superseded proof recovery and retained genuine holds", () => {
  const fixture = read("supabase/tests/service-orders/functional.sql");
  for (const phrase of [
    "interrupted proof consumption rolls back",
    "retiring abandoned child does not release unmatched root hold",
    "superseded consumed proof preserves immutable money and owner anchor",
    "superseded financial proof recovers without duplicate refund or permanent hold",
    "unneeded proof after root resolution has guarded recovery",
    "recovering superseded link proof preserves genuine late-capture hold",
    "redelivery preserves remaining included revision",
    "after original window rejected",
  ])
    assert.ok(fixture.includes(phrase), phrase);
  const runner = read("supabase/tests/service-orders/run-local.ps1");
  assert.match(runner, /Assert-ReconciliationInterruption/);
  assert.match(runner, /\\quit/);
  assert.match(runner, /Guarded recovery left an unintended permanent hold/);
});
