param([int]$XOff = 600, [int]$YOff = 25)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Diag {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, System.Text.StringBuilder text, int count);
  public struct RECT { public int Left, Top, Right, Bottom; }
  public struct POINT { public int X, Y; }
}
"@
$proc = Get-Process | Where-Object { $_.MainWindowTitle -like '*DeepSeek Harness*' -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $proc) { Write-Output 'NO_WINDOW'; exit }
$hwnd = $proc.MainWindowHandle
$rect = New-Object Diag+RECT
[Diag]::GetWindowRect($hwnd, [ref]$rect) | Out-Null
$pt = New-Object Diag+POINT
$pt.X = $rect.Left + $XOff; $pt.Y = $rect.Top + $YOff
$hit = [Diag]::WindowFromPoint($pt)
$hitPid = 0
[Diag]::GetWindowThreadProcessId($hit, [ref]$hitPid) | Out-Null
$hitProc = Get-Process -Id $hitPid -ErrorAction SilentlyContinue
$fg = [Diag]::GetForegroundWindow()
$fgPid = 0
[Diag]::GetWindowThreadProcessId($fg, [ref]$fgPid) | Out-Null
$fgProc = Get-Process -Id $fgPid -ErrorAction SilentlyContinue
$sb = New-Object System.Text.StringBuilder 256
[Diag]::GetWindowText($hit, $sb, 256) | Out-Null
Write-Output "win=$($proc.Id) rect=($($rect.Left),$($rect.Top))-($($rect.Right),$($rect.Bottom)) pt=($($pt.X),$($pt.Y))"
Write-Output "hit hwnd=$hit pid=$hitPid proc=$($hitProc.ProcessName) title=$($sb.ToString())"
Write-Output "fg pid=$fgPid proc=$($fgProc.ProcessName)"
