#requires -Version 7.4
[CmdletBinding()]
param([string]$PgBin)
$ErrorActionPreference = 'Stop'

# No connection-string/host/database argument exists. Only a NEW local cluster is allowed.
if (-not $PgBin) {
  $found = Get-Command initdb -ErrorAction SilentlyContinue
  if ($found) { $PgBin = Split-Path -Parent $found.Source }
}
if (-not $PgBin -or -not (Test-Path -LiteralPath (Join-Path $PgBin 'initdb.exe'))) {
  Write-Output 'SKIP: PostgreSQL 17+ native binaries unavailable. No database was created or contacted.'
  exit 2
}
foreach ($name in @('initdb','pg_ctl','psql','createdb')) {
  if (-not (Test-Path -LiteralPath (Join-Path $PgBin ($name + '.exe')))) { throw 'Incomplete local PostgreSQL installation' }
}
$limits = @{ Command=30000; Drain=3000; Kill=3000; Init=60000; Startup=45000; Sql=120000; Total=600000; Cleanup=60000; Delete=10000; Heartbeat=5000 }
$runClock = [Diagnostics.Stopwatch]::StartNew()
$runStartedUtc = [DateTime]::UtcNow
$cleanupClock = $null
$activeProcesses = [Collections.Generic.List[object]]::new()
$listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
try { $listener.Start(); $port = $listener.LocalEndpoint.Port } finally { $listener.Stop() }
$cluster = Join-Path $env:TEMP ('ca2-service-orders-' + [guid]::NewGuid().ToString('N'))
$data = Join-Path $cluster 'data'
$database = 'ca2_service_orders_' + [guid]::NewGuid().ToString('N')
$ownerTag = [guid]::NewGuid().ToString('N')
$clusterCreated = $false
$startupAttempted = $false
$serverIdentity = $null
$failure = $null
$cleanupOkay = $false
$allPassed = $false

function Write-Stage([string]$Message) {
  # Host output is visible immediately, but never contaminates .Out/UUID results.
  Write-Host ('[{0,6:N1}s] {1}' -f $runClock.Elapsed.TotalSeconds, $Message)
}
function Get-TimeBudget([int]$Requested) {
  $remaining = if ($null -ne $cleanupClock) {
    $limits.Cleanup - $cleanupClock.ElapsedMilliseconds
  } else { $limits.Total - $runClock.ElapsedMilliseconds }
  if ($remaining -le 0) { throw 'Runner lifecycle deadline exceeded' }
  return [int][Math]::Min($Requested, $remaining)
}
function Close-LocalTask($Task) {
  if ($Task.Closed) { return }
  # Cancellation and kill waits are bounded separately; pg_ctl's background
  # postmaster is stopped by data-directory identity checks, never Kill(tree).
  try { $Task.ReadCancellation.Cancel() } catch {}
  $exited = $false
  try {
    $exited = $Task.Process.HasExited
    if (-not $exited) {
      $Task.Process.Kill($Task.Name -ne 'pg_ctl')
      $exited = $Task.Process.WaitForExit($limits.Kill)
    }
  } catch { Write-Warning ('Could not confirm native helper exit: ' + $Task.Name) }
  if ($exited) {
    try { $Task.Process.Dispose() } catch {}
    $Task.ReadCancellation.Dispose()
    $Task.Closed = $true
    [void]$activeProcesses.Remove($Task)
  } else { Write-Warning ('Native helper still needs cleanup: ' + $Task.Name) }
}
function Start-LocalProcess([string]$Name, [string[]]$NativeArguments,
  [int]$TimeoutMilliseconds = $limits.Command, [string]$ExecutableOverride = '') {
  $budget = Get-TimeBudget $TimeoutMilliseconds
  $info = [Diagnostics.ProcessStartInfo]::new()
  $info.FileName = if ($ExecutableOverride) { $ExecutableOverride } else { Join-Path $PgBin ($Name + '.exe') }
  $info.UseShellExecute = $false; $info.CreateNoWindow = $true
  $info.RedirectStandardOutput = $true; $info.RedirectStandardError = $true
  $info.RedirectStandardInput = $true
  foreach ($arg in $NativeArguments) { [void]$info.ArgumentList.Add($arg) }
  # Do not inherit PGHOST/PGSERVICE/PGPASSWORD/PGOPTIONS or case variants.
  foreach ($key in @($info.Environment.Keys)) {
    if ($key.StartsWith('PG',[StringComparison]::OrdinalIgnoreCase)) { [void]$info.Environment.Remove($key) }
  }
  $info.Environment['PGCONNECT_TIMEOUT'] = '5'
  $readCancellation = [Threading.CancellationTokenSource]::new()
  $clock = [Diagnostics.Stopwatch]::StartNew()
  $process = [Diagnostics.Process]::Start($info)
  $task = @{ Name=$Name; Process=$process; ReadCancellation=$readCancellation; Clock=$clock;
    TimeoutMilliseconds=$budget; Out=$null; Err=$null; Closed=$false }
  $activeProcesses.Add($task)
  try {
    $process.StandardInput.Close() # Native tools cannot wait for an interactive prompt.
    $readCancellation.CancelAfter($budget)
    # Drain BOTH streams concurrently; serial synchronous reads can fill a pipe.
    $task.Out = $process.StandardOutput.ReadToEndAsync($readCancellation.Token)
    $task.Err = $process.StandardError.ReadToEndAsync($readCancellation.Token)
    if ($Name -ne 'psql') { Write-Stage ("Started $Name (PID $($process.Id), limit $([int]($budget/1000))s)") }
    return $task
  } catch { Close-LocalTask $task; throw }
}
function Finish-LocalProcess($Task, [switch]$AllowFailure) {
  try {
    $nextHeartbeat = $Task.Clock.ElapsedMilliseconds + $limits.Heartbeat
    while (-not $Task.Process.WaitForExit(100)) {
      if ($Task.Clock.ElapsedMilliseconds -ge $Task.TimeoutMilliseconds) { throw ("Native command timed out: " + $Task.Name) }
      $null = Get-TimeBudget 1
      if ($Task.Clock.ElapsedMilliseconds -ge $nextHeartbeat) {
        Write-Stage ("Waiting for $($Task.Name) (PID $($Task.Process.Id), $([int]($Task.Clock.Elapsed.TotalSeconds))s)")
        $nextHeartbeat += $limits.Heartbeat
      }
    }
    $code = $Task.Process.ExitCode
    $remaining = [int]($Task.TimeoutMilliseconds - $Task.Clock.ElapsedMilliseconds)
    if ($remaining -le 0) { throw ("Native command deadline exceeded: " + $Task.Name) }
    $drainBudget = Get-TimeBudget ([Math]::Min($limits.Drain, $remaining))
    $streams = [Threading.Tasks.Task]::WhenAll([Threading.Tasks.Task[]]@($Task.Out,$Task.Err))
    $streamsComplete = $true
    try {
      # Process exit does NOT imply pipe EOF. Bound the async read itself.
      $streams.WaitAsync([TimeSpan]::FromMilliseconds($drainBudget)).GetAwaiter().GetResult()
    } catch {
      $Task.ReadCancellation.Cancel()
      if ($Task.Name -ne 'pg_ctl' -or -not $Task.Process.HasExited -or
        ($_.Exception.GetBaseException() -isnot [TimeoutException] -and
         $_.Exception.GetBaseException() -isnot [OperationCanceledException])) { throw }
      # Only controller output is optional. Its exit code, postmaster identity and
      # shutdown status are still required. Never accept incomplete SQL/test output.
      $streamsComplete = $false
      Write-Stage 'pg_ctl exited; redirected pipe EOF is delayed. Continuing with exit-code and server-identity verification.'
    }
    # GetResult only after successful completion; no unbounded stream wait.
    $stdout = if ($Task.Out.IsCompletedSuccessfully) { $Task.Out.GetAwaiter().GetResult() } else { '' }
    $stderr = if ($Task.Err.IsCompletedSuccessfully) { $Task.Err.GetAwaiter().GetResult() } else { '' }
    $result = @{ Code=$code; Out=$stdout; Err=$stderr; StreamsComplete=$streamsComplete }
    if ($code -ne 0 -and -not $AllowFailure) { throw ("Local $($Task.Name) failed (exit $code): " + $stderr) }
    return $result
  } finally { Close-LocalTask $Task }
}
function Invoke-Local([string]$Name, [string[]]$NativeArguments,
  [int]$TimeoutMilliseconds = $limits.Command) {
  return Finish-LocalProcess (Start-LocalProcess $Name $NativeArguments $TimeoutMilliseconds)
}
function Assert-OwnedDirectory {
  $resolved = [IO.Path]::GetFullPath($cluster)
  $tempRoot = [IO.Path]::GetFullPath($env:TEMP).TrimEnd('\') + '\'
  if (-not $clusterCreated -or -not $resolved.StartsWith($tempRoot,[StringComparison]::OrdinalIgnoreCase) -or
    [IO.Path]::GetFileName($resolved) -notmatch '^ca2-service-orders-[0-9a-f]{32}$' -or
    ((Get-Item -LiteralPath $resolved).Attributes -band [IO.FileAttributes]::ReparsePoint) -or
    [IO.File]::ReadAllText((Join-Path $resolved '.runner-owner')) -cne $ownerTag) {
    throw 'Unsafe disposable-cluster cleanup target'
  }
  return $resolved
}
function Get-OwnedServerIdentity {
  $null = Assert-OwnedDirectory
  $pidFile = Join-Path $data 'postmaster.pid'
  if (-not (Test-Path -LiteralPath $pidFile)) { return $null }
  $lines = [IO.File]::ReadAllLines($pidFile)
  if ($lines.Count -lt 6 -or $lines[0] -notmatch '^\d+$' -or $lines[2] -notmatch '^\d+$' -or $lines[3] -ne "$port" -or
    [IO.Path]::GetFullPath($lines[1]) -ine [IO.Path]::GetFullPath($data) -or $lines[5] -ne '127.0.0.1') {
    throw 'Postmaster identity is incomplete or does not match this disposable cluster'
  }
  $candidate = Get-Process -Id ([int]$lines[0]) -ErrorAction SilentlyContinue
  if (-not $candidate) { return $null }
  $expected = [IO.Path]::GetFullPath((Join-Path $PgBin 'postgres.exe'))
  if ([IO.Path]::GetFullPath($candidate.Path) -ine $expected) { $candidate.Dispose(); throw 'Unexpected postmaster executable' }
  $recordedStart = [DateTimeOffset]::FromUnixTimeSeconds([long]$lines[2]).UtcDateTime
  if ($recordedStart -lt $runStartedUtc.AddSeconds(-5) -or
    [Math]::Abs(($candidate.StartTime.ToUniversalTime() - $recordedStart).TotalSeconds) -gt 10) {
    $candidate.Dispose(); throw 'Postmaster start time does not match this disposable run'
  }
  return $candidate
}
function Stop-OwnedCluster {
  $null = Assert-OwnedDirectory
  if (-not $startupAttempted) { return $true }
  $status = Finish-LocalProcess (Start-LocalProcess 'pg_ctl' @('-D',$data,'status') 5000) -AllowFailure
  if ($status.Code -eq 0) {
    if ($null -eq $serverIdentity) { $script:serverIdentity = Get-OwnedServerIdentity }
    $current = Get-OwnedServerIdentity
    if ($null -eq $current -or $null -eq $serverIdentity -or $serverIdentity.HasExited -or
      $current.Id -ne $serverIdentity.Id -or $current.StartTime -ne $serverIdentity.StartTime) {
      if ($null -ne $current) { $current.Dispose() }
      throw 'Cannot verify the owned postmaster before shutdown'
    }
    $current.Dispose()
    Write-Stage 'Stopping the verified disposable cluster (fast shutdown, 15s PostgreSQL limit)'
    try { $stop = Finish-LocalProcess (Start-LocalProcess 'pg_ctl' @('-D',$data,'-m','fast','-w','-t','15','stop') 20000) -AllowFailure }
    catch { Write-Warning 'Fast shutdown controller failed or timed out'; $stop = @{Code=1} }
    if ($stop.Code -ne 0 -and -not $serverIdentity.HasExited) {
      $current = Get-OwnedServerIdentity
      if ($null -eq $current -or $current.Id -ne $serverIdentity.Id -or
        $current.StartTime -ne $serverIdentity.StartTime) { throw 'Postmaster identity changed during shutdown' }
      $current.Dispose()
      Write-Stage 'Fast shutdown incomplete; stopping only the verified disposable cluster immediately (10s limit)'
      $null = Finish-LocalProcess (Start-LocalProcess 'pg_ctl' @('-D',$data,'-m','immediate','-w','-t','10','stop') 15000)
    }
  } elseif ($status.Code -ne 3) { throw 'Disposable cluster shutdown status is uncertain' }
  $verify = Finish-LocalProcess (Start-LocalProcess 'pg_ctl' @('-D',$data,'status') 5000) -AllowFailure
  if ($verify.Code -ne 3 -or (Test-Path -LiteralPath (Join-Path $data 'postmaster.pid')) -or
    $null -eq $serverIdentity -or -not $serverIdentity.WaitForExit(1000)) {
    # A failed startup can continue in the background after pg_ctl exits.
    # Without an observed owned postmaster exit, retain the directory, never guess.
    throw 'Shutdown not independently confirmed; retain the disposable directory for manual inspection'
  }
  Write-Stage 'Verified postmaster exit, missing PID file and pg_ctl status=3'
  return $true
}
function Remove-OwnedDirectory {
  $resolved = Assert-OwnedDirectory # Verify the absolute target BEFORE recursive removal.
  $tempRoot = [IO.Path]::GetFullPath($env:TEMP).TrimEnd('\') + '\'
  $escaped = $resolved.Replace("'","''")
  $escapedRoot = $tempRoot.Replace("'","''")
  $removeScript = @"
`$ErrorActionPreference='Stop'
`$target=[IO.Path]::GetFullPath('$escaped')
if (-not `$target.StartsWith('$escapedRoot',[StringComparison]::OrdinalIgnoreCase) -or
    [IO.Path]::GetFileName(`$target) -notmatch '^ca2-service-orders-[0-9a-f]{32}$' -or
    [IO.File]::ReadAllText((Join-Path `$target '.runner-owner')) -cne '$ownerTag' -or
    ((Get-Item -LiteralPath `$target).Attributes -band [IO.FileAttributes]::ReparsePoint) -or
    (Test-Path -LiteralPath (Join-Path `$target 'data/postmaster.pid'))) { throw 'Unsafe disposable-cluster cleanup target' }
if (Get-ChildItem -LiteralPath `$target -Force -Recurse | Where-Object { `$_.Attributes -band [IO.FileAttributes]::ReparsePoint }) { throw 'Cleanup reparse point refused' }
Remove-Item -LiteralPath `$target -Recurse -Force
"@
  $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($removeScript))
  $shell = (Get-Process -Id $PID).Path
  $null = Finish-LocalProcess (Start-LocalProcess 'cleanup' @('-NoProfile','-NonInteractive','-EncodedCommand',$encoded) $limits.Delete $shell)
  if (Test-Path -LiteralPath $resolved) { throw 'Disposable directory removal incomplete' }
  Write-Stage 'Removed only the verified disposable directory'
}
function Get-PsqlArguments([string]$File) {
  return @('--no-psqlrc','--host','127.0.0.1','--port',"$port",'--username','postgres',
    '--dbname',$database,'--set','ON_ERROR_STOP=1','--no-password','--tuples-only','--no-align','--quiet','--file',$File)
}
function Local-Sql([string]$Sql) {
  $file = Join-Path $cluster ([guid]::NewGuid().ToString('N') + '.sql')
  [IO.File]::WriteAllText($file, $Sql)
  return Invoke-Local 'psql' (Get-PsqlArguments $file)
}
function Assert-Concurrent([string]$Isolation, [string]$Kind) {
  $fixture = (Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.paid_order('concurrent'); COMMIT;").Out.Trim()
  if ($fixture -notmatch '^[0-9a-f-]{36}$') { throw 'Unexpected synthetic fixture identifier' }
  if ($Kind -eq 'link') {
    $fixture = (Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.make_order('concurrent-link'); COMMIT;").Out.Trim()
    $operation = "SELECT service_order_test.reserve_link('$fixture');"
    $countSql = "SELECT count(*) FROM public.service_payment_attempts WHERE order_id='$fixture';"
  } else {
    $capture = (Local-Sql "SELECT canonical_payment_attempt_id FROM public.service_orders WHERE id='$fixture';").Out.Trim()
    if ($capture -notmatch '^[0-9a-f-]{36}$') { throw 'Unexpected synthetic capture identifier' }
    $operation = "SELECT service_order_test.reserve_refund('$capture',30000);"
    $countSql = "SELECT count(*) FROM public.service_refunds WHERE payment_attempt_id='$capture';"
  }
  $aFile = Join-Path $cluster 'concurrency-a.sql'
  $bFile = Join-Path $cluster 'concurrency-b.sql'
  [IO.File]::WriteAllText($aFile, "SET application_name='ca2-reservation-a'; BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.admin_context(); $operation SELECT pg_sleep(3); COMMIT;")
  [IO.File]::WriteAllText($bFile, "\set VERBOSITY sqlstate`nBEGIN ISOLATION LEVEL $Isolation; SET LOCAL ROLE service_role; SELECT service_order_test.admin_context(); SELECT count(*) FROM public.service_orders; $operation COMMIT;")
  $a = Start-LocalProcess 'psql' (Get-PsqlArguments $aFile)
  $barrier = $false
  for ($i=0; $i -lt 20; $i++) {
    $ready = (Local-Sql "SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='ca2-reservation-a' AND state='active' AND query LIKE '%pg_sleep(3)%');").Out.Trim()
    if ($ready -eq 't') { $barrier = $true; break }
    Start-Sleep -Milliseconds 100
  }
  if (-not $barrier) { $null = Finish-LocalProcess $a; throw 'Concurrency barrier was not reached' }
  $b = Start-LocalProcess 'psql' (Get-PsqlArguments $bFile)
  $null = Finish-LocalProcess $a
  $resultB = Finish-LocalProcess $b -AllowFailure
  if ($resultB.Code -eq 0) { throw 'Both competing reservations unexpectedly succeeded' }
  if ($Isolation -eq 'REPEATABLE READ') {
    if ($resultB.Err -notmatch '40001') { throw 'Expected a serialization failure' }
  } elseif ($resultB.Err -notmatch '23514|P0001|23505') { throw 'Unexpected reservation rejection' }
  if ((Local-Sql $countSql).Out.Trim() -ne '1') { throw 'Reservation integrity readback failed' }
  Write-Output "PASS: $Isolation / $Kind concurrent reservation"
}
function Run-FinancialRace([string]$SqlA, [string]$SqlB, [string]$ExpectedFailure) {
  $aFile = Join-Path $cluster 'financial-race-a.sql'
  $bFile = Join-Path $cluster 'financial-race-b.sql'
  [IO.File]::WriteAllText($aFile, "SET application_name='ca2-financial-race-a'; BEGIN; SET LOCAL ROLE service_role; $SqlA SELECT pg_sleep(3); COMMIT;")
  [IO.File]::WriteAllText($bFile, "\set VERBOSITY sqlstate`n$SqlB")
  $a = Start-LocalProcess 'psql' (Get-PsqlArguments $aFile)
  $barrier = $false
  for ($i=0; $i -lt 20; $i++) {
    if ((Local-Sql "SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='ca2-financial-race-a' AND state='active' AND query LIKE '%pg_sleep(3)%');").Out.Trim() -eq 't') { $barrier=$true; break }
    Start-Sleep -Milliseconds 100
  }
  if (-not $barrier) { $null = Finish-LocalProcess $a; throw 'Financial race barrier was not reached' }
  $b = Start-LocalProcess 'psql' (Get-PsqlArguments $bFile)
  $null = Finish-LocalProcess $a
  $outcome = Finish-LocalProcess $b -AllowFailure
  if ($ExpectedFailure) {
    if ($outcome.Code -eq 0 -or $outcome.Err -notmatch $ExpectedFailure) { throw 'Unexpected financial race rejection' }
  } elseif ($outcome.Code -ne 0) { throw 'Conditional evidence consumer failed' }
  if ($outcome.Err -match '40P01') { throw 'Financial lock-order deadlock' }
}
function Assert-EvidenceConcurrency {
  $fixture = (Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.make_order('evidence-race'); COMMIT;").Out.Trim()
  $attempt = (Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.reserve_link('$fixture'); COMMIT;").Out.Trim()
  $null = Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.activate_link('$attempt'); COMMIT;"
  $provider = 'pay_race_' + [guid]::NewGuid().ToString('N')
  $evidence = (Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.evidence('attempt','$attempt','captured','succeeded','verified_webhook','observation','$provider'); COMMIT;").Out.Trim()
  foreach ($id in @($fixture,$attempt,$evidence)) { if ($id -notmatch '^[0-9a-f-]{36}$') { throw 'Invalid evidence race fixture' } }
  $update = "UPDATE public.service_payment_attempts SET status='captured',provider_payment_id='$provider',captured_amount_paise=49900,transition_evidence_id='$evidence' WHERE id='$attempt' AND status='active'"
  # Worker A starts at the evidence table; B starts at the attempt table. Both get
  # the statement gate before a tuple lock, rather than reverse-locking each other.
  Run-FinancialRace "UPDATE public.service_payment_events SET status='processing' WHERE id='$evidence'; $update;" `
    "BEGIN; SET LOCAL ROLE service_role; WITH changed AS ($update RETURNING id) SELECT service_order_test.ok(count(*)=0,'second evidence claim changed no rows') FROM changed; COMMIT;" ''
  $check = (Local-Sql "SELECT count(*)=1 AND bool_and(consumed_at IS NOT NULL AND applied_target_revision IS NOT NULL) FROM public.service_payment_events WHERE id='$evidence';").Out.Trim()
  if ($check -ne 't' -or (Local-Sql "SELECT captured_paise=49900 AND NOT financial_hold FROM public.service_orders WHERE id='$fixture';").Out.Trim() -ne 't') { throw 'Evidence consumption integrity failed' }
  Write-Output 'PASS: concurrent evidence consumption once, mixed entry-table lock ordering'
}
function Assert-DuplicateRefundIdentity([string]$Isolation) {
  $refunds = @(); $events = @()
  $provider = 'rfnd_race_' + [guid]::NewGuid().ToString('N')
  for ($i=0; $i -lt 2; $i++) {
    $order = (Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.paid_order('refund-owner-race'); COMMIT;").Out.Trim()
    $capture = (Local-Sql "SELECT canonical_payment_attempt_id FROM public.service_orders WHERE id='$order';").Out.Trim()
    $refund = (Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.reserve_refund('$capture',10000); COMMIT;").Out.Trim()
    foreach ($id in @($order,$capture,$refund)) { if ($id -notmatch '^[0-9a-f-]{36}$') { throw 'Invalid refund race fixture' } }
    $null = Local-Sql "BEGIN; SET LOCAL ROLE service_role; UPDATE public.service_refunds SET status='submitted' WHERE id='$refund'; COMMIT;"
    $event = (Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.evidence('refund','$refund','succeeded','succeeded','verified_webhook','observation','$provider'); COMMIT;").Out.Trim()
    if ($event -notmatch '^[0-9a-f-]{36}$') { throw 'Invalid refund evidence fixture' }
    $refunds += $refund; $events += $event
  }
  $sqlA = "UPDATE public.service_refunds SET status='succeeded',provider_refund_id='$provider',transition_evidence_id='$($events[0])' WHERE id='$($refunds[0])';"
  $sqlB = "BEGIN ISOLATION LEVEL $Isolation; SET LOCAL ROLE service_role; SELECT count(*) FROM public.service_payment_events; UPDATE public.service_refunds SET status='succeeded',provider_refund_id='$provider',transition_evidence_id='$($events[1])' WHERE id='$($refunds[1])'; COMMIT;"
  Run-FinancialRace $sqlA $sqlB '23505'
  if ((Local-Sql "SELECT count(*)=1 AND bool_and(target_id='$($refunds[0])') FROM public.service_payment_events WHERE provider_object_id='$provider' AND refund_identity_anchor;").Out.Trim() -ne 't') { throw 'Provider refund ownership is not unique' }
  if ((Local-Sql "SELECT consumed_at IS NULL FROM public.service_payment_events WHERE id='$($events[1])';").Out.Trim() -ne 't') { throw 'Losing receipt was discarded' }
  if ((Local-Sql "SELECT r.status='submitted' AND r.observed_success_paise=0 AND o.financial_hold FROM public.service_refunds r JOIN public.service_orders o ON o.id=r.order_id WHERE r.id='$($refunds[1])';").Out.Trim() -ne 't') { throw 'Losing refund state or hold changed' }
  Write-Output "PASS: $Isolation / globally unique provider refund owner"
}
function Assert-ReconciliationInterruption {
  $fixture = (Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.paid_order('interrupted-recovery'); COMMIT;").Out.Trim()
  $attempt = (Local-Sql "SELECT canonical_payment_attempt_id FROM public.service_orders WHERE id='$fixture';").Out.Trim()
  foreach ($id in @($fixture,$attempt)) { if ($id -notmatch '^[0-9a-f-]{36}$') { throw 'Invalid recovery fixture' } }
  $provider = (Local-Sql "SELECT provider_payment_id FROM public.service_payment_attempts WHERE id='$attempt';").Out.Trim()
  if ($provider -notmatch '^pay_[0-9a-f]{32}$') { throw 'Invalid synthetic recovery provider identifier' }
  $original = (Local-Sql "BEGIN; SET LOCAL ROLE service_role; INSERT INTO public.service_payment_events(provider_event_id,event_type,payload_sha256,signature_verified_at,provider_object_id,related_provider_id,amount_paise,observed_outcome) SELECT 'evt_'||gen_random_uuid(),'payment_captured',repeat('d',64),clock_timestamp(),provider_payment_id,provider_link_id,49900,'succeeded' FROM public.service_payment_attempts WHERE id='$attempt' RETURNING id; COMMIT;").Out.Trim()
  $abandoned = (Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.evidence('attempt','$attempt','captured','succeeded','verified_gateway_api','reconciliation','$provider','$original'); COMMIT;").Out.Trim()
  foreach ($id in @($original,$abandoned)) { if ($id -notmatch '^[0-9a-f-]{36}$') { throw 'Invalid recovery receipt identifier' } }
  # End the connection with an open transaction after consumption. The database
  # must roll back its effect, not silently mark the durable receipt as complete.
  $interrupted = Join-Path $cluster 'interrupted-recovery.sql'
  [IO.File]::WriteAllText($interrupted, "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.admin_context(); UPDATE public.service_payment_events SET status='processed' WHERE id='$abandoned';`n\quit`n")
  $null = Invoke-Local 'psql' (Get-PsqlArguments $interrupted)
  if ((Local-Sql "SELECT consumed_at IS NULL AND superseded_by IS NULL FROM public.service_payment_events WHERE id='$abandoned';").Out.Trim() -ne 't') { throw 'Interrupted transaction consumed evidence' }
  $replacement = (Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.evidence('attempt','$attempt','captured','succeeded','verified_gateway_api','reconciliation','$provider','$abandoned'); COMMIT;").Out.Trim()
  if ($replacement -notmatch '^[0-9a-f-]{36}$') { throw 'Invalid replacement proof' }
  $null = Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.admin_context(); UPDATE public.service_payment_events SET status='processed' WHERE id='$replacement'; UPDATE public.service_payment_events SET superseded_by='$replacement' WHERE id='$abandoned'; COMMIT;"
  if ((Local-Sql "SELECT financial_hold AND captured_paise=49900 FROM public.service_orders WHERE id='$fixture';").Out.Trim() -ne 't') { throw 'Unresolved root hold released prematurely' }
  $null = Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.admin_context(); UPDATE public.service_payment_events SET superseded_by='$replacement' WHERE id='$original'; COMMIT;"
  if ((Local-Sql "SELECT NOT financial_hold AND captured_paise=49900 FROM public.service_orders WHERE id='$fixture';").Out.Trim() -ne 't') { throw 'Guarded recovery left an unintended permanent hold' }
  Write-Output 'PASS: disconnected transaction rollback, abandoned proof recovery and original-root hold'
}
function Assert-RoleContexts([string]$MigrationFile) {
  $text = [IO.File]::ReadAllText($MigrationFile)
  $verifyBlock = [regex]::Match($text, '(?s)DO \$verify\$.*?\$verify\$;').Value
  if (-not $verifyBlock) { throw 'Migration privilege assertions not found' }
  foreach ($capability in @('BYPASSRLS','CREATEROLE','CREATEDB','REPLICATION')) {
    $probe = Join-Path $cluster ('role-probe-' + $capability + '.sql')
    [IO.File]::WriteAllText($probe, "\set VERBOSITY sqlstate`nBEGIN; CREATE ROLE ca2_test_escalation NOLOGIN $capability; GRANT ca2_test_escalation TO authenticated WITH INHERIT FALSE; GRANT ca2_test_escalation TO authenticated WITH SET TRUE; $verifyBlock ROLLBACK;")
    $result = Finish-LocalProcess (Start-LocalProcess 'psql' (Get-PsqlArguments $probe)) -AllowFailure
    if ($result.Code -eq 0 -or $result.Err -notmatch 'P0001') { throw 'Privileged SET ROLE context was not rejected' }
    # ON_ERROR_STOP closes the connection and rolls back the role/membership.
    if ((Local-Sql "SELECT count(*) FROM pg_roles WHERE rolname='ca2_test_escalation';").Out.Trim() -ne '0') { throw 'Role-probe rollback failed' }
    Write-Output "PASS: rejected $capability through SET ROLE without inheritance"
  }
}
function Assert-AdminReplay {
  $fixture = (Local-Sql "BEGIN; SET LOCAL ROLE service_role; SELECT service_order_test.make_order('admin-replay'); COMMIT;").Out.Trim()
  if ($fixture -notmatch '^[0-9a-f-]{36}$') { throw 'Unexpected replay fixture' }
  $nonce = (Local-Sql "SELECT last_admin_action FROM public.service_orders WHERE id='$fixture';").Out.Trim()
  if ($nonce -notmatch '^[0-9a-f-]{36}$') { throw 'Unexpected action nonce' }
  $probe = Join-Path $cluster 'admin-replay.sql'
  [IO.File]::WriteAllText($probe, "\set VERBOSITY sqlstate`nBEGIN; SET LOCAL ROLE service_role; SELECT set_config('career_alerts.service_admin_actor','10000000-0000-4000-8000-000000000001',true),set_config('career_alerts.service_admin_action','$nonce',true),set_config('career_alerts.service_admin_xid',pg_current_xact_id()::text,true); UPDATE public.service_orders SET requirements='Fictional replay' WHERE id='$fixture'; COMMIT;")
  $result = Finish-LocalProcess (Start-LocalProcess 'psql' (Get-PsqlArguments $probe)) -AllowFailure
  if ($result.Code -eq 0 -or $result.Err -notmatch '42501') { throw 'Old administrator action nonce was accepted' }
  Write-Output 'PASS: committed administrator action cannot be replayed in a new transaction'
}


try {
  Write-Stage 'Validating local PostgreSQL binaries (10s limit)'
  $version = (Invoke-Local 'initdb' @('--version') 10000).Out
  if ($version -notmatch 'PostgreSQL\)\s+(\d+)' -or [int]$Matches[1] -lt 17) { throw 'PostgreSQL 17+ is required' }
  Write-Stage ("Creating NEW disposable cluster: $cluster (loopback port $port)")
  $null = New-Item -ItemType Directory -Path $cluster
  $clusterCreated = $true
  [IO.File]::WriteAllText((Join-Path $cluster '.runner-owner'), $ownerTag)
  Write-Stage 'Initializing synthetic-only cluster (60s limit)'
  $null = Invoke-Local 'initdb' @('-D',$data,'--username=postgres','--auth-local=trust','--auth-host=trust','--no-locale') $limits.Init
  Write-Stage 'Starting loopback PostgreSQL (30s PostgreSQL / 45s native limit)'
  $startupAttempted = $true # Set BEFORE pg_ctl: failure/EOF timeout can leave a running server.
  $null = Invoke-Local 'pg_ctl' @('-D',$data,'-l',(Join-Path $cluster 'postgres.log'),'-w','-t','30','start','-o',
    "-h 127.0.0.1 -p $port -c cluster_name=ca2-service-orders-disposable -c log_statement=none -c log_min_error_statement=panic") $limits.Startup
  $serverIdentity = Get-OwnedServerIdentity
  if ($null -eq $serverIdentity) { throw 'Started postmaster identity could not be verified' }
  Write-Stage 'Creating disposable database (30s limit)'
  $null = Invoke-Local 'createdb' @('--no-password','--host','127.0.0.1','--port',"$port",'--username','postgres',$database)
  Write-Stage 'Checking disposable database, cluster identity and exact loopback predicates'
  $identity = Invoke-Local 'psql' (Get-PsqlArguments (Join-Path $PSScriptRoot 'identity.test.sql'))
  if ($identity.Out -notmatch 'IDENTITY_GUARD_TESTS_PASSED') { throw 'Identity guard test completion marker missing' }
  Write-Stage 'PASS: 14 read-only identity guard cases'
  Write-Stage 'Applying synthetic local bootstrap (30s limit)'
  $null = Invoke-Local 'psql' (Get-PsqlArguments (Join-Path $PSScriptRoot 'bootstrap.sql'))
  $migration = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../migrations/20261216000000_add_sandbox_service_order_management.sql'))
  Write-Stage 'Executing migration ONLY in the new disposable cluster (120s limit)'
  $null = Invoke-Local 'psql' (Get-PsqlArguments $migration) $limits.Sql
  Write-Stage 'Running restricted-role functional assertions (120s limit)'
  $functional = Invoke-Local 'psql' (Get-PsqlArguments (Join-Path $PSScriptRoot 'functional.sql')) $limits.Sql
  if ($functional.Out -notmatch 'LOCAL_FUNCTIONAL_TESTS_PASSED') { throw 'Functional test completion marker missing' }
  Write-Stage 'PASS: local functional PostgreSQL assertions'
  Write-Stage 'Testing READ COMMITTED refund reservation race'
  Assert-Concurrent 'READ COMMITTED' 'refund'
  Write-Stage 'Testing REPEATABLE READ refund reservation race'
  Assert-Concurrent 'REPEATABLE READ' 'refund'
  Write-Stage 'Testing READ COMMITTED link reservation race'
  Assert-Concurrent 'READ COMMITTED' 'link'
  Write-Stage 'Testing concurrent evidence consumption and lock ordering'
  Assert-EvidenceConcurrency
  Write-Stage 'Testing READ COMMITTED duplicate refund identities'
  Assert-DuplicateRefundIdentity 'READ COMMITTED'
  Write-Stage 'Testing REPEATABLE READ duplicate refund identities'
  Assert-DuplicateRefundIdentity 'REPEATABLE READ'
  Write-Stage 'Testing interrupted reconciliation and guarded recovery'
  Assert-ReconciliationInterruption
  Write-Stage 'Testing privileged role-context rejection'
  Assert-RoleContexts $migration
  Write-Stage 'Testing stale administrator-action replay rejection'
  Assert-AdminReplay
  $allPassed = $true
} catch {
  $failure = $_
  Write-Stage ('FAIL: ' + $_.Exception.Message)
} finally {
  $cleanupClock = [Diagnostics.Stopwatch]::StartNew()
  Write-Stage 'Cleanup started (60s lifecycle limit)'
  try {
    foreach ($task in @($activeProcesses.ToArray())) { Close-LocalTask $task }
    if ($activeProcesses.Count -gt 0) { throw 'Native helper exit is uncertain; directory retained' }
    if ($clusterCreated) {
      $stopped = Stop-OwnedCluster
      if (-not $stopped) { throw 'Disposable cluster shutdown not confirmed' }
      if ($null -eq $failure) { Remove-OwnedDirectory }
      else { Write-Stage ("Shutdown verified. Retained failure diagnostics at $cluster") }
    }
    $cleanupOkay = $true
  } catch {
    Write-Warning ('Cleanup incomplete: ' + $_.Exception.Message)
    Write-Warning ("Directory retained; do not delete until the exact postmaster is independently confirmed stopped: $cluster")
  } finally {
    if ($null -ne $serverIdentity) { $serverIdentity.Dispose() }
  }
}
if ($null -ne $failure) { throw $failure }
if (-not $cleanupOkay -or -not $allPassed) { throw 'Local test run or cleanup did not complete successfully' }
Write-Stage 'LOCAL_POSTGRESQL_TESTS_PASSED (synthetic disposable environment only; shutdown and cleanup verified)'
