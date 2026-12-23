# Service-order migration correction tests

These tests are **not hosted Supabase commands**. They use a newly created, disposable native PostgreSQL 17+ cluster, loopback TCP, synthetic identities and `.invalid` contact addresses. Never run either SQL fixture manually against Supabase or an existing database. No payment requests, credentials, real accounts, files or application dependencies are involved.

Run with PowerShell 7.4+ (including the owner's 7.7.1) and an already-installed PostgreSQL 17+ binary directory:

```powershell
pwsh -NoProfile -NonInteractive -File ./supabase/tests/service-orders/run-local.ps1 -PgBin 'C:\Program Files\PostgreSQL\17\bin'
```

The runner accepts no host, URL or existing-database parameter. It strips inherited `PG*` connection overrides, uses a random loopback port and fresh temporary data directory, checks the cluster name/database/address in SQL fixtures, and stops/removes only its own verified temporary cluster. Temporary trust authentication is confined to this synthetic loopback cluster, never recommended for application or production configuration. Exit 2 means binaries are unavailable and **no PostgreSQL tests ran**. Native processes use `CreateNoWindow`.

## Native process bounds and recovery

The original runner bounded `WaitForExit`, then waited without a deadline for redirected-output tasks. Process exit and pipe EOF are distinct events: a surviving child can retain a write handle. That unbounded wait and the late startup-cleanup flag are confirmed source defects; the exact held stream/handle in the reported 30-minute run was not captured. See Microsoft's [process waiting](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.process.waitforexit), [asynchronous stream reading](https://learn.microsoft.com/en-us/dotnet/api/system.io.streamreader.readtoendasync) and [bounded task waiting](https://learn.microsoft.com/en-us/dotnet/api/system.threading.tasks.task.waitasync) documentation.

Both streams now drain concurrently with cancellation, and completion has a separate maximum three-second wait within the command deadline. Only an exited `pg_ctl` may return incomplete optional controller output; its exit code, postmaster identity and shutdown checks remain mandatory. SQL/test output must be complete, and every existing authorization, concurrency and completion-marker assertion remains enforced. Standard input is closed, password prompts are disabled, and child-only `PG*` overrides are removed. No application authentication setting changes.

Visible stage messages identify initialization, startup, bootstrap, migration, functional assertions, each race/recovery/privilege case and cleanup. Long commands print five-second heartbeats. Limits are 10 seconds for version checking, 60 for initialization, 45 for the startup controller (`pg_ctl -t 30`), 120 each for migration and functional SQL, and 30 for ordinary helpers. A ten-minute test lifecycle and separate 60-second cleanup budget apply; killing an unresponsive helper has a further bounded three-second wait. These are operational test limits, not relaxed SQL assertions.

Cleanup is armed before startup is invoked. It closes tracked test helpers and verifies the new directory's ownership marker, data path, loopback port and postmaster executable before stopping that exact cluster. Fast shutdown has a 15-second PostgreSQL limit, with an identity-checked immediate fallback when needed. Server exit, missing PID file and `pg_ctl status=3` are independently required before removal. Recursive removal runs in a bounded hidden PowerShell child, repeating absolute-path, ownership-marker, PID-file and reparse-point checks. A failed run keeps its synthetic diagnostics after verified shutdown. Unknown partial startup, incomplete shutdown or cleanup failure retains the directory and reports the problem; it never guesses, touches a previous cluster or reports full success. Forced termination of the PowerShell host can still prevent `finally` from running and requires manual verification.

Database-free helper tests exercise incomplete stdout/stderr, delayed controller EOF, process timeout, output faults, nonzero exits and cleanup budget expiry. They extract only function definitions and use fake processes; they never execute the runner entry point or start PostgreSQL:

```powershell
pwsh -NoProfile -NonInteractive -File ./supabase/tests/service-orders/runner-process.test.ps1
```

A fresh full local run is still required to validate PostgreSQL 17.12/PowerShell 7.7.1 behavior. Do not reuse the old directory or port. No hosted migration execution is authorized by either command.

`bootstrap.sql` creates minimal local Supabase-like roles and synthetic identity sources. It does not reproduce hosted platform configuration. `functional.sql` tests migration execution, expiry at dispatch, cancellation, late captures, stale proof rejection, contradictory refunds, monotonic success accounting, fresh reconciliation, the initial-delivery revision window, current administrator attribution, customer isolation and audit immutability. Functional records are rolled back. Separate psql processes then test READ COMMITTED refund/link competition and REPEATABLE READ serialization, with independent readback. Committed concurrency records disappear with the disposable cluster.

SQL `SET ROLE` and synthetic JWT-sub settings test database authorization. They do **not** prove genuine browser authentication, gateway signatures, production privileges or commercial readiness. Static source tests and actual PostgreSQL runs must be reported separately. Passing these fixtures does not authorise hosted migration execution.

## Disposable target identity checks

The bootstrap and functional guards require the literal `ca2_service_orders_` database prefix, the exact `ca2-service-orders-disposable` cluster name and a non-NULL server address whose `host()` is exactly `127.0.0.1` or `::1`. No address range, alternate loopback host or socket/NULL address is accepted. Literal prefix matching avoids the underscore wildcards in SQL `LIKE`; cluster comparison also fails closed for NULL.

The old `inet_server_addr()::text` comparison retained a `/32` or `/128` network mask, rejecting a valid loopback address. PostgreSQL's [`host(inet)`](https://www.postgresql.org/docs/17/functions-net.html) removes the mask; [`inet_server_addr()`](https://www.postgresql.org/docs/17/functions-info.html) may be NULL for socket connections. Both copies now use `host()` plus explicit NULL rejection. Every statement after each guard remains unchanged.

Before bootstrap, the runner executes `identity.test.sql`: 14 read-only valid/invalid target predicates, with an identical guard protecting that test itself. The cases include IPv4/IPv6 host masks, NULL values, incorrect cluster/database identities, prefix lookalikes, another loopback host and non-loopback addresses. Invalid targets are fixture values inside the verified disposable database; the tests never connect to another database or host. Static regressions require the matrix predicate and all three SQL guards to match exactly. These identity checks do not establish migration, RLS or financial-workflow correctness.

## Future trusted-server boundary

For each administrator action, verify the real session outside SQL and derive the actor from that verified identity. Open one transaction and set `career_alerts.service_admin_actor`, a fresh `career_alerts.service_admin_action` UUID and `career_alerts.service_admin_xid = pg_current_xact_id()::text` using transaction-local `set_config(..., true)`. Perform guarded DML and commit or roll back. Never accept these values from customer form fields, infer them from a stored administrator UUID, reuse pooled session settings or set context in a separate PostgREST request.

Verified provider observations are stored without raw bodies. Their immutable target, request key, previous state, row revision, result, amount and provider-object binding are consumed once by financial triggers, atomically with the effect. A digest alone is not cryptographic verification: the future adapter must verify signatures/API responses before recording an observation. No adapter or context-setting RPC exists here.

Refund successes are retained even when later observations disagree. Ordinary new reservations/dispatch stay bounded by captured funds. Delayed facts that expose overcommit are recorded and hold the order; unsubmitted reservations may be cancelled, but submitted/unknown refunds require fresh gateway reconciliation. Only a current admin transaction plus fresh API evidence can clear a reconciliable refund hold. Multiple provider refund objects, inconsistent amounts or actual over-refunds remain on hold for explicit operational investigation; immutable financial facts are not deleted to make totals fit.

The owner-approved revision policy is seven calendar days from initial delivery. Re-delivery never restarts the clock and does not block remaining included revisions or clarifications within that original window. The existing two revision rounds (or one clarification for resume review) are unchanged. The initial clock and request count are trigger-managed. Deadline arithmetic uses Asia/Kolkata consistently, including weekends, independent of the session time zone; it adds no working-day exclusion or end-of-day extension. Pure boundary tests run as the disposable database owner because private helpers are deliberately non-executable by service_role. Positive financial workflow tests still run with restricted service_role grants.

Retention, account deletion, guest claiming, real customer processing, tax/invoicing, secure documents, gateway onboarding and production activation remain separately gated.

## Final payment-reconciliation correction cases

Positive financial fixtures now execute under `SET LOCAL ROLE service_role` with the migration's actual column grants and non-elevating test helpers. Only disposable cluster setup, catalog probes and independent readback use postgres. This distinguishes restricted server-capability testing from genuine administrator authentication, which still requires future trusted-server verification.

Unmatched verified receipts are quarantined without an order association and retain event-only audit entries. Reconciliation never rebinds the original receipt: insert fresh verified API evidence with `reconciles_event_id`, consume it through guarded financial DML (or attest an exact already-recorded terminal fact using `UPDATE ... SET status='processed'`), then set the original receipt's `superseded_by` to that proof in the same trusted administrator transaction. The database validates exact identities, amounts, current target revision and outcomes. It derives reconciliation attribution and keeps the hold until both sides are linked. Positive financial facts cannot be dismissed by negative evidence. Disputes, unknown economic identity, amount disagreement or unresolved refund contradictions remain blocked for separate investigation.

Every consumed provider refund object, including additional objects and negative observations, has a globally unique immutable ownership anchor in the event ledger. A competing effect is rejected; its previously committed verified receipt remains available for reconciliation. The index is authoritative even with stale higher-isolation snapshots. Do not discard the receipt or retry an external refund after a database ownership conflict.

All writes to the five new tables take one sandbox-specific advisory transaction gate in a BEFORE STATEMENT trigger, before tuple locks. This intentionally serializes service-order writes across orders, limiting throughput. Before any explicit locking SELECT, the future server must first execute `SELECT pg_advisory_xact_lock(hashtextextended('career_alerts.service_orders.sandbox.v1', 0));` in that transaction. Do not take unrelated locks first or hold the transaction across a gateway request. This design follows PostgreSQL 17's [statement-trigger timing](https://www.postgresql.org/docs/17/trigger-definition.html) and [transaction lock behavior](https://www.postgresql.org/docs/17/explicit-locking.html); runtime tests remain necessary.

The runner adds concurrent conditional consumers of one capture proof, mixed evidence/attempt entry ordering, and competing refund-object ownership at READ COMMITTED and REPEATABLE READ. It verifies one owner/effect, retained losing evidence and financial holds, and rejects deadlocks. The SQL cases cover unmatched auditing, stale-proof resolution, no-op capture attestation without double counting, additional refund identities and current administrator attribution. These are executable test definitions, not claims that PostgreSQL ran in the authoring environment.

## Interrupted, abandoned and superseded reconciliation recovery

Every recovery proof derives an immutable `reconciliation_root_id` from its existing source receipt. Roots are original receipts, not mutable links; reference chains cannot redirect a proof into another receipt group. Ingestion is committed before any effect, and observations, consumption, monetary facts and refund-identity anchors are never erased.

- If an effect transaction is interrupted, its consumption rolls back. A durable unconsumed proof can be retried only while it still satisfies the current target-state/revision checks and current administrator transaction context.
- If a proof was abandoned or became stale, store a new verified API proof for the current target and the same immutable root/economic identity. Consume it through guarded DML or exact no-op financial attestation. Set each abandoned proof's `superseded_by` to that proof, then resolve the original root using that proof. The root hold remains until the original receipt is explicitly resolved; retiring a descendant alone cannot release an unmatched root's hold.
- A consumed reconciliation proof may receive its one-time supersession attribution only. Its verified body, original binding, amounts, outcome, consumed timestamps/xid and ownership anchor remain unchanged and continue contributing to financial accounting. Ordinary consumed financial receipts cannot be retired through this exception.
- If the original root was already resolved, leave that resolution unchanged. New unnecessary proofs can still be retired using fresh same-root proof, without rewriting the original result or creating a permanent dangling-proof hold.
- Unrelated roots, amount/provider mismatches, unrecorded successes, uncertain refunds, disputes, overcommit and unexpected captures do not become safe merely because a proof is retired. Those genuine financial holds remain until their separate guarded reconciliation succeeds.

The SQL fixtures cover subtransaction interruption, abandoned descendants of an unmatched receipt, stale consumed refund proofs, unnecessary proofs after resolution, retained refund totals/identity anchors, and a late capture that must remain on hold. The runner also closes a psql connection with an open consumed-proof transaction, verifies rollback independently, and completes recovery across separate restricted-role transactions. These tests remain unexecuted until a disposable local PostgreSQL 17+ installation is available.
