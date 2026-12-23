#requires -Version 7.4
[CmdletBinding()]
param([string]$Runner = (Join-Path $PSScriptRoot 'run-local.ps1'))
$ErrorActionPreference = 'Stop'

# Extract function definitions only. Never dot-source the runner entry point,
# create a cluster or launch PostgreSQL. Process objects and streams below are fakes.
$tokens = $null; $parseErrors = $null
$ast = [Management.Automation.Language.Parser]::ParseFile($Runner,[ref]$tokens,[ref]$parseErrors)
if ($parseErrors.Count) { throw 'Runner PowerShell parsing failed' }
$names = @('Write-Stage','Get-TimeBudget','Close-LocalTask','Finish-LocalProcess')
$functions = @($ast.FindAll({ param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -in $names }, $true))
if ($functions.Count -ne $names.Count) { throw 'Bounded process helper definitions missing' }
foreach ($definition in $functions) { . ([scriptblock]::Create($definition.Extent.Text)) }
$runClock = [Diagnostics.Stopwatch]::StartNew()
$cleanupClock = $null
$limits = @{ Command=200; Drain=75; Kill=100; Total=10000; Cleanup=1000; Heartbeat=1000 }
$activeProcesses = [Collections.Generic.List[object]]::new()

function Assert-True([bool]$Condition,[string]$Label) { if (-not $Condition) { throw ('FAIL: ' + $Label) } }
function New-FakeTask([string]$Name, $Out, $Err, [bool]$Running=$false) {
  $process = [pscustomobject]@{ HasExited=(-not $Running); ExitCode=0; Id=42; Disposed=$false; Killed=$false; KillTree=$false }
  $process | Add-Member ScriptMethod WaitForExit { param($Milliseconds)
    if (-not $this.HasExited) { [Threading.Thread]::Sleep([Math]::Min(5,$Milliseconds)) }
    return $this.HasExited
  }
  $process | Add-Member ScriptMethod Kill { param($Tree) $this.Killed=$true; $this.KillTree=$Tree; $this.HasExited=$true }
  $process | Add-Member ScriptMethod Dispose { $this.Disposed=$true }
  $task = @{ Name=$Name; Process=$process; Out=$Out; Err=$Err; Closed=$false;
    Clock=[Diagnostics.Stopwatch]::StartNew(); TimeoutMilliseconds=200;
    ReadCancellation=[Threading.CancellationTokenSource]::new() }
  $activeProcesses.Add($task)
  return $task
}
function Assert-ReadTimeout([bool]$Stderr) {
  $never = [Threading.Tasks.TaskCompletionSource[string]]::new()
  $done = [Threading.Tasks.Task]::FromResult[string]('complete')
  $task = if ($Stderr) { New-FakeTask 'psql' $done $never.Task } else { New-FakeTask 'psql' $never.Task $done }
  $clock = [Diagnostics.Stopwatch]::StartNew(); $failed=$false
  try { $null = Finish-LocalProcess $task } catch { $failed=$true }
  Assert-True ($failed -and $clock.ElapsedMilliseconds -lt 2000) 'incomplete client output must fail within its deadline'
  Assert-True ($task.Closed -and $task.Process.Disposed) 'timed-out stream process handles disposed'
}
$normal = New-FakeTask 'psql' ([Threading.Tasks.Task]::FromResult[string]('ok')) ([Threading.Tasks.Task]::FromResult[string](''))
$result = Finish-LocalProcess $normal
Assert-True ($result.Out -eq 'ok' -and $result.StreamsComplete -and $normal.Closed) 'completed concurrent reads'
Assert-ReadTimeout $false
Assert-ReadTimeout $true

$never = [Threading.Tasks.TaskCompletionSource[string]]::new()
$controller = New-FakeTask 'pg_ctl' $never.Task $never.Task
$result = Finish-LocalProcess $controller
Assert-True ($result.Code -eq 0 -and -not $result.StreamsComplete -and $controller.Closed) 'controller EOF never blocks indefinitely'

$running = New-FakeTask 'psql' ([Threading.Tasks.Task]::FromResult[string]('')) ([Threading.Tasks.Task]::FromResult[string]('')) $true
$failed=$false
try { $null = Finish-LocalProcess $running } catch { $failed=$true }
Assert-True ($failed -and $running.Process.Killed -and $running.Closed) 'running helper timeout kills and disposes only its process tree'

$badRead = New-FakeTask 'pg_ctl' ([Threading.Tasks.Task]::FromException[string]([IO.IOException]::new('Synthetic read fault'))) ([Threading.Tasks.Task]::FromResult[string](''))
$failed=$false
try { $null = Finish-LocalProcess $badRead } catch { $failed=$true }
Assert-True ($failed -and $badRead.Closed) 'controller exception other than EOF timeout is not ignored'

$badExit = New-FakeTask 'psql' ([Threading.Tasks.Task]::FromResult[string]('')) ([Threading.Tasks.Task]::FromResult[string]('Synthetic expected failure'))
$badExit.Process.ExitCode=7; $failed=$false
try { $null = Finish-LocalProcess $badExit } catch { $failed=$true }
Assert-True ($failed -and $badExit.Closed) 'native command failure remains a failure'

$cleanupClock = [Diagnostics.Stopwatch]::StartNew(); $limits.Cleanup=1
[Threading.Thread]::Sleep(5); $failed=$false
try { $null = Get-TimeBudget 100 } catch { $failed=$true }
Assert-True $failed 'cleanup lifecycle deadline enforced'
Assert-True ($activeProcesses.Count -eq 0) 'no process handles retained'
Write-Output 'RUNNER_PROCESS_SELF_TESTS_PASSED (mock processes only; no PostgreSQL execution)'
