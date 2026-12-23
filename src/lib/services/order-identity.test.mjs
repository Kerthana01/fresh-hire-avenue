// Source contracts only. PostgreSQL identity cases are executed separately.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const read = (file) =>
  readFileSync(new URL("../../../supabase/tests/service-orders/" + file, import.meta.url), "utf8");
const guard = (source) =>
  source
    .match(/\bIF\s+([\s\S]*?)\s+THEN\s+RAISE EXCEPTION/)[1]
    .replace(/\s+/g, " ")
    .trim();
const bootstrap = guard(read("bootstrap.sql"));

test("bootstrap, functional and identity fixtures enforce the identical target guard", () => {
  assert.equal(guard(read("functional.sql")), bootstrap);
  assert.equal(guard(read("identity.test.sql")), bootstrap);
});
test("all three target conditions fail closed without accepting address ranges or LIKE lookalikes", () => {
  assert.match(bootstrap, /starts_with\(current_database\(\), 'ca2_service_orders_'\) IS NOT TRUE/);
  assert.match(
    bootstrap,
    /current_setting\('cluster_name'\) IS DISTINCT FROM 'ca2-service-orders-disposable'/,
  );
  assert.match(bootstrap, /inet_server_addr\(\) IS NULL/);
  assert.match(bootstrap, /host\(inet_server_addr\(\)\) NOT IN \('127.0.0.1','::1'\)/);
  assert.doesNotMatch(bootstrap, /::text|LIKE|<<|127\.0\.0\.0/);
});
test("native matrix evaluates the actual guard predicate with substituted fixture values", () => {
  const source = read("identity.test.sql");
  const predicate = source
    .match(/reject := ([\s\S]*?);/)[1]
    .replace(/\s+/g, " ")
    .trim();
  assert.equal(
    predicate,
    bootstrap
      .replaceAll("current_database()", "probe.database_name")
      .replaceAll("current_setting('cluster_name')", "probe.cluster_name")
      .replaceAll("inet_server_addr()", "probe.address"),
  );
  for (const label of [
    "ipv4",
    "ipv4-mask",
    "ipv6",
    "ipv6-mask",
    "null-address",
    "other-loopback-host",
    "private-network",
    "public-network",
    "mapped-ipv6",
    "wrong-database",
    "lookalike-database",
    "null-database",
    "wrong-cluster",
    "null-cluster",
  ])
    assert.ok(source.includes("'" + label + "'"), label);
  assert.match(source, /IF tested <> 14/);
});
test("fresh native runner checks identity predicates before bootstrap or migration", () => {
  const runner = read("run-local.ps1");
  const identity = runner.indexOf("'identity.test.sql'");
  assert.ok(identity > 0 && identity < runner.indexOf("'bootstrap.sql'"));
  assert.match(runner, /Identity guard test completion marker missing/);
});
