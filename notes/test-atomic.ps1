param([int[]]$Points = @(1100,26, 500,26, 900,55, 1100,55, 500,60, 1300,20, 200,20))
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class AT {
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RR r);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool c);
  public struct RR { public int L, T, R, B; }
}
"@
$root = 'D:\D\deepseek-harness-2026-11-14-21-23-03'
$proc = Get-Process | Where-Object { $_.MainWindowTitle -like '*DeepSeek Harness*' -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $proc) { Write-Output 'NO_WINDOW'; exit }
$hwnd = $proc.MainWindowHandle
$fg = [AT]::GetForegroundWindow()
if ($fg -ne $hwnd) {
  $fgPid = [uint32]0
  $fgThread = [AT]::GetWindowThreadProcessId($fg, [ref]$fgPid)
  $myThread = [AT]::GetCurrentThreadId()
  [AT]::AttachThreadInput($myThread, [uint32]$fgThread, $true) | Out-Null
  [AT]::SetForegroundWindow($hwnd) | Out-Null
  [AT]::AttachThreadInput($myThread, [uint32]$fgThread, $false) | Out-Null
  Start-Sleep -Milliseconds 300
}
$r = New-Object AT+RR
[AT]::GetWindowRect($hwnd, [ref]$r) | Out-Null

for ($i = 0; $i -lt $Points.Count; $i += 2) {
  $x = $Points[$i]; $y = $Points[$i + 1]
  # 1) DOM element at the point
  $insp = node "$root\notes\inspect-point.mjs" $x $y 2>$null | ConvertFrom-Json
  $top = $insp[0]
  $domDesc = if ($top) { "$($top.tag).$($top.cls)/$($top.region)" } else { '?' }
  # 2) native hit-test
  $lparam = [IntPtr](($r.L + $x) -bor (($r.T + $y) -shl 16))
  $ht = [AT]::SendMessage($hwnd, 0x0084, [IntPtr]::Zero, $lparam).ToInt64()
  $htDesc = if ($ht -eq 2) { 'CAPTION' } elseif ($ht -eq 1) { 'CLIENT' } else { "HT$ht" }
  # 3) synthetic drag
  $origL = $r.L; $origT = $r.T
  $sx = $r.L + $x; $sy = $r.T + $y
  [AT]::SetCursorPos($sx, $sy) | Out-Null
  Start-Sleep -Milliseconds 200
  [AT]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 120
  for ($k = 1; $k -le 12; $k++) {
    [AT]::SetCursorPos($sx - $k * 10, $sy + $k * 10) | Out-Null
    Start-Sleep -Milliseconds 25
  }
  Start-Sleep -Milliseconds 120
  [AT]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 500
  [AT]::GetWindowRect($hwnd, [ref]$r) | Out-Null
  $moved = if ($r.L -ne $origL) { "MOVED($($r.L - $origL),$($r.T - $origT))" } else { 'still' }
  Write-Output "($x,$y) dom=$domDesc native=$htDesc drag=$moved"
}
