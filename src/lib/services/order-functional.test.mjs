// Static PL/pgSQL fixture contracts; native database execution is separate.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const sql = readFileSync(
  new URL("../../../supabase/tests/service-orders/functional.sql", import.meta.url),
  "utf8",
);

test("both financial snapshots use an unambiguous row alias and qualified fields", () => {
  assert.equal((sql.match(/to_jsonb\(event_row\)/g) ?? []).length, 2);
  assert.equal(
    (
      sql.match(
        /FROM public\.service_payment_events AS event_row WHERE event_row\.id=abandoned/g,
      ) ?? []
    ).length,
    2,
  );
  assert.match(
    sql,
    /event_row\.consumed_at IS NOT NULL AND event_row\.refund_identity_anchor AND event_row\.status='processed'/,
  );
  assert.doesNotMatch(sql, /to_jsonb\(e\)|FROM public\.service_payment_events e\b/);
  const expectedKeys =
    "ARRAY['updated_at','superseded_by','reconciled_at','reconciled_by','reconciled_action','reconciled_xid']";
  assert.equal(sql.split(expectedKeys).length - 1, 2);
  assert.match(sql, /\)=snapshot/);
});

test("helper and DO scopes do not reuse PL variables as table aliases", () => {
  const clean = (text) => text.replace(/--[^\r\n]*/g, " ").replace(/'(?:[^']|'')*'/g, "''");
  const scopes = [
    ...[
      ...sql.matchAll(
        /CREATE FUNCTION service_order_test\.(\w+)\(([\s\S]*?)\)\s*RETURNS[\s\S]*?AS \$\$([\s\S]*?)\$\$;/g,
      ),
    ].map((m) => ({ name: m[1], parameters: m[2], body: m[3] })),
    ...[...sql.matchAll(/DO \$(\w+)\$([\s\S]*?)\$\1\$;/g)].map((m) => ({
      name: m[1],
      parameters: "",
      body: m[2],
    })),
  ];
  assert.equal(scopes.length, 13);
  const keywords = new Set([
    "where",
    "join",
    "on",
    "group",
    "order",
    "limit",
    "returning",
    "for",
    "union",
  ]);
  for (const scope of scopes) {
    const body = clean(scope.body);
    const declarations = body.match(/\bDECLARE\s+([\s\S]*?)\bBEGIN\b/i)?.[1] ?? "";
    const locals = new Set(
      [
        ...clean(scope.parameters + ";" + declarations).matchAll(
          /\b([a-z_]\w*)\s+(?:uuid|text|integer|bigint|boolean|jsonb|timestamptz|record)\b/gi,
        ),
      ].map((m) => m[1].toLowerCase()),
    );
    const aliases = [
      ...body.matchAll(/\b(?:FROM|JOIN)\s+[a-z_]\w*(?:\.[a-z_]\w*)*(?:\s+AS)?\s+([a-z_]\w*)/gi),
    ]
      .map((m) => m[1].toLowerCase())
      .filter((alias) => !keywords.has(alias));
    for (const alias of aliases)
      assert.ok(!locals.has(alias), scope.name + ": alias conflicts with variable " + alias);
  }
});

test("ambiguity remains an error and rejection helpers rethrow unexpected SQL failures", () => {
  assert.doesNotMatch(sql, /#variable_conflict|SET\s+plpgsql\.variable_conflict|42702/i);
  assert.match(sql, /IF SQLSTATE = ANY\(states\) THEN failed := true; ELSE RAISE; END IF;/);
  assert.match(sql, /IF NOT failed THEN RAISE EXCEPTION/);
});

test("post-resolution retry reconciles the pending proof while retaining the original root and holds", () => {
  const scenario = sql
    .split("-- Even an unnecessary new proof after root resolution can be retired safely.")[1]
    .split("o:=service_order_test.make_order('late capture while recovering proof');")[0];
  assert.match(
    scenario,
    /abandoned:=service_order_test\.evidence\('refund',r,'succeeded','succeeded','verified_gateway_api','reconciliation',provider,original\);/,
  );
  assert.match(
    scenario,
    /retry:=service_order_test\.evidence\('refund',r,'succeeded','succeeded','verified_gateway_api','reconciliation',provider,abandoned\);/,
  );
  assert.doesNotMatch(scenario, /retry:=.*provider,original\)/);
  assert.doesNotMatch(scenario, /UPDATE[^;]*WHERE id=original/);
  const consumed = scenario.indexOf(
    "UPDATE public.service_payment_events SET status='processed' WHERE id=retry;",
  );
  const held = scenario.indexOf("'abandoned proof still holds despite already resolved root'");
  const retired = scenario.indexOf(
    "UPDATE public.service_payment_events SET superseded_by=retry WHERE id=abandoned;",
  );
  const resolved = scenario.indexOf("'unneeded proof after root resolution has guarded recovery'");
  assert.ok(consumed >= 0 && consumed < held && held < retired && retired < resolved);
});
