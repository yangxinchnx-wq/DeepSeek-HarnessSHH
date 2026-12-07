# Prints "<label> <pid> <cpu_seconds_total> <workingset_mb>" for the app's processes.
# Labels come from the Electron --type= switch (main / renderer / gpu / network / utility)
# or from the command line (server = tsx server.ts, dsh = @deepseek-ai\dsh).
$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='electron.exe'"
foreach ($p in $procs) {
  $cmd = [string]$p.CommandLine
  $label = $null
  if ($p.Name -eq 'electron.exe') {
    if ($cmd -match '--type=renderer') { $label = 'renderer' }
    elseif ($cmd -match '--type=gpu-process') { $label = 'gpu' }
    elseif ($cmd -match '--type=utility') { $label = 'utility' }
    else { $label = 'electron-main' }
  } else {
    if ($cmd -match 'deepseek-harness-2026-11-14-21-23-03.*tsx.*server\.ts') { $label = 'server' }
    elseif ($cmd -match '@deepseek-ai\\dsh\\lib') { $label = 'dsh-web' }
  }
  if (-not $label) { continue }
  $gp = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue
  if (-not $gp) { continue }
  $ws = [math]::Round($gp.WorkingSet64 / 1MB)
  $cpu = [math]::Round($gp.TotalProcessorTime.TotalSeconds, 3)
  "$label $($p.ProcessId) $cpu $ws"
}
