// Runner contracts and database-free PowerShell helper tests. No PostgreSQL launch.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = new URL("../../../", import.meta.url);
const read = (file) => readFileSync(new URL(file, root), "utf8");
const runner = read("supabase/tests/service-orders/run-local.ps1");

test("both output pipes are drained concurrently with cancellable bounded completion", () => {
  assert.match(runner, /StandardOutput.ReadToEndAsync\(\$readCancellation.Token\)/);
  assert.match(runner, /StandardError.ReadToEndAsync\(\$readCancellation.Token\)/);
  assert.match(runner, /WhenAll\(/);
  assert.match(runner, /WaitAsync\(\[TimeSpan\]::FromMilliseconds\(\$drainBudget\)\)/);
  assert.match(runner, /\$Task.Out.IsCompletedSuccessfully/);
  assert.match(runner, /\$Task.Err.IsCompletedSuccessfully/);
});

test("only exited controller output may be incomplete, never SQL test output", () => {
  assert.match(runner, /\$Task.Name -ne 'pg_ctl' -or -not \$Task.Process.HasExited/);
  assert.match(runner, /LOCAL_FUNCTIONAL_TESTS_PASSED/);
  assert.match(runner, /finally \{ Close-LocalTask \$Task \}/);
  assert.match(runner, /\$Task.Process.Kill\(\$Task.Name -ne 'pg_ctl'\)/);
});

test("startup and cleanup have independent lifecycle budgets and visible stages", () => {
  assert.match(runner, /Total=600000; Cleanup=60000/);
  assert.match(runner, /\$startupAttempted = \$true[\s\S]*'30','start'/);
  assert.match(runner, /Write-Stage 'Running restricted-role functional assertions/);
  assert.match(runner, /Write-Stage 'Cleanup started/);
  assert.match(runner, /Waiting for \$\(\$Task.Name\)/);
  assert.doesNotMatch(runner, /\$started/);
});

test("shutdown requires exact cluster, postmaster identity, exit and absent PID file", () => {
  for (const token of [
    ".runner-owner",
    "Get-OwnedServerIdentity",
    "$lines[3]",
    "$lines[5]",
    "$candidate.Path",
    "$serverIdentity.WaitForExit(1000)",
  ])
    assert.ok(runner.includes(token), token);
  assert.match(runner, /\$verify.Code -ne 3/);
  assert.match(runner, /Shutdown not independently confirmed/);
  assert.match(runner, /if \(-not \$startupAttempted\)/);
});

test("cleanup removes only a verified stopped directory through a bounded hidden helper", () => {
  assert.match(runner, /\$resolved = Assert-OwnedDirectory/);
  assert.match(runner, /Start-LocalProcess 'cleanup'[\s\S]*\$limits.Delete \$shell/);
  assert.match(runner, /ReparsePoint/);
  assert.match(runner, /if \(\$null -eq \$failure\) \{ Remove-OwnedDirectory \}/);
  assert.match(runner, /directory retained|Directory retained/);
});

test("connections remain loopback-only, noninteractive and free from inherited PG overrides", () => {
  assert.match(runner, /--host','127.0.0.1'/);
  assert.match(runner, /StandardInput.Close/);
  assert.match(runner, /--no-password/);
  assert.match(runner, /OrdinalIgnoreCase\)\) \{ \[void\]\$info.Environment.Remove/);
  assert.match(runner, /param\(\[string\]\$PgBin\)/);
});

test("migration and functional assertion contracts stay pinned after approved fixture corrections", () => {
  const preserved = {
    "supabase/migrations/20261216000000_add_sandbox_service_order_management.sql":
      "f9e3318dc7acbd9eb8a3cd78937da878f0027ac92fc9f48c702170d2603d27ec",
  };
  for (const [file, hash] of Object.entries(preserved))
    assert.equal(
      createHash("sha256")
        .update(readFileSync(new URL(file, root)))
        .digest("hex"),
      hash,
    );
  const bodies = {
    "functional.sql": "96567d42ad2b200f0691009ffaa6a6a5f54b2dd15f2e77a49338655f044415eb",
    "bootstrap.sql": "3f672d21f407563cea09f0bb3faf3b09d5064856740b34ab7035e1481bab8393",
  };
  for (const [file, hash] of Object.entries(bodies)) {
    const contents = readFileSync(new URL("supabase/tests/service-orders/" + file, root));
    const marker = Buffer.from("$local$;");
    const offset = contents.indexOf(marker);
    assert.ok(offset >= 0);
    let body = contents.subarray(offset + marker.length).toString("utf8");
    if (file === "functional.sql") {
      // Normalize ONLY the approved snapshot alias/qualification correction and
      // the one retry reference in the already-resolved-root scenario.
      // The original digest continues to pin every assertion and comparison.
      body = body
        .replaceAll("to_jsonb(event_row)", "to_jsonb(e)")
        .replaceAll(
          "FROM public.service_payment_events AS event_row WHERE event_row.id=abandoned",
          "FROM public.service_payment_events e WHERE id=abandoned",
        )
        .replaceAll(
          "event_row.consumed_at IS NOT NULL AND event_row.refund_identity_anchor AND event_row.status='processed'",
          "consumed_at IS NOT NULL AND refund_identity_anchor AND status='processed'",
        );
      const scenarioStart = body.indexOf(
        "-- Even an unnecessary new proof after root resolution can be retired safely.",
      );
      assert.ok(scenarioStart >= 0);
      const correctedCall =
        "retry:=service_order_test.evidence('refund',r,'succeeded','succeeded','verified_gateway_api','reconciliation',provider,abandoned);";
      const remainder = body.slice(scenarioStart);
      assert.equal(remainder.split(correctedCall).length - 1, 1);
      body =
        body.slice(0, scenarioStart) +
        remainder.replace(
          correctedCall,
          correctedCall.replace("provider,abandoned", "provider,original"),
        );
    }
    assert.equal(createHash("sha256").update(body).digest("hex"), hash);
  }
});

test("PowerShell helpers handle missing EOF, timeouts and faults without database execution", (t) => {
  const script = fileURLToPath(
    new URL("supabase/tests/service-orders/runner-process.test.ps1", root),
  );
  const result = spawnSync("pwsh", ["-NoProfile", "-NonInteractive", "-File", script], {
    encoding: "utf8",
    timeout: 10000,
    maxBuffer: 1024 * 1024,
    windowsHide: true,
  });
  if (result.error?.code === "ENOENT")
    return t.skip("PowerShell unavailable; parsing and helper execution pending");
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /RUNNER_PROCESS_SELF_TESTS_PASSED/);
});
