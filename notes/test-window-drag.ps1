param([int]$XOff = 700, [int]$YOff = 26, [switch]$Click)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinDrag {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtra);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

# Target the real Electron desktop window, not a Chrome tab with the same title
# (title '...- Google Chrome' is the browser). Prefer process name 'electron';
# fall back to exact-title match, excluding ' - Google Chrome'.
$proc = Get-Process -Name electron -ErrorAction SilentlyContinue |
  Where-Object { $_.MainWindowTitle -like '*DeepSeek Harness*' -and $_.MainWindowHandle -ne 0 } |
  Select-Object -First 1
if (-not $proc) {
  $proc = Get-Process | Where-Object { $_.MainWindowTitle -eq 'DeepSeek Harness' -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1
}
if (-not $proc) { Write-Output 'NO_WINDOW'; exit }
Write-Output "target pid=$($proc.Id) name=$($proc.ProcessName) hwnd=$($proc.MainWindowHandle)"
$hwnd = $proc.MainWindowHandle
# SetForegroundWindow is silently rejected for background processes — attach to
# the foreground thread first so the switch is allowed.
$fg = [WinDrag]::GetForegroundWindow()
$fgPid = 0
$fgThread = [WinDrag]::GetWindowThreadProcessId($fg, [ref]$fgPid)
$myThread = [WinDrag]::GetCurrentThreadId()
[WinDrag]::AttachThreadInput($myThread, $fgThread, $true) | Out-Null
[WinDrag]::SetForegroundWindow($hwnd) | Out-Null
[WinDrag]::AttachThreadInput($myThread, $fgThread, $false) | Out-Null
Start-Sleep -Milliseconds 400

$rect = New-Object WinDrag+RECT
[WinDrag]::GetWindowRect($hwnd, [ref]$rect) | Out-Null
$origL = $rect.Left; $origT = $rect.Top

$sx = $rect.Left + $XOff
$sy = $rect.Top + $YOff

[WinDrag]::SetCursorPos($sx, $sy) | Out-Null
Start-Sleep -Milliseconds 250
[WinDrag]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)  # LEFTDOWN

if ($Click) {
  Start-Sleep -Milliseconds 80
  [WinDrag]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)  # LEFTUP
} else {
  Start-Sleep -Milliseconds 150
  $ex = $sx - 120; $ey = $sy + 120
  for ($i = 1; $i -le 16; $i++) {
    $nx = $sx + [int](($ex - $sx) * $i / 16)
    $ny = $sy + [int](($ey - $sy) * $i / 16)
    [WinDrag]::SetCursorPos($nx, $ny) | Out-Null
    Start-Sleep -Milliseconds 25
  }
  Start-Sleep -Milliseconds 150
  [WinDrag]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)  # LEFTUP
}
Start-Sleep -Milliseconds 600

[WinDrag]::GetWindowRect($hwnd, [ref]$rect) | Out-Null
$dx = $rect.Left - $origL; $dy = $rect.Top - $origT
$kind = if ($Click) { 'click' } else { 'drag' }
Write-Output "${kind}(x=+$XOff,y=+$YOff): moved dx=$dx dy=$dy"
