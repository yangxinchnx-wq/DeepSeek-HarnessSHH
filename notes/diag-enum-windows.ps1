Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class WinEnum2 {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  public struct RECT { public int Left, Top, Right, Bottom; }
}
"@
$proc = Get-Process | Where-Object { $_.MainWindowTitle -like '*DeepSeek Harness*' } | Select-Object -First 1
$targetPid = $proc.Id
Write-Output "electron pid=$targetPid mainHwnd=$($proc.MainWindowHandle) mainTitle='$($proc.MainWindowTitle)'"
$rows = New-Object System.Collections.ArrayList
$cb = {
  param($hWnd, $lParam)
  $p = 0
  [WinEnum2]::GetWindowThreadProcessId($hWnd, [ref]$p) | Out-Null
  if ([WinEnum2]::IsWindowVisible($hWnd)) {
    $sb = New-Object System.Text.StringBuilder 256
    [WinEnum2]::GetWindowText($hWnd, $sb, 256) | Out-Null
    $cn = New-Object System.Text.StringBuilder 256
    [WinEnum2]::GetClassName($hWnd, $cn, 256) | Out-Null
    $r = New-Object WinEnum2+RECT
    [WinEnum2]::GetWindowRect($hWnd, [ref]$r) | Out-Null
    $script:rows.Add([pscustomobject]@{ Pid = $p; Hwnd = $hWnd; Class = $cn.ToString(); Title = $sb.ToString(); L = $r.Left; T = $r.Top; R = $r.Right; B = $r.Bottom }) | Out-Null
  }
  return $true
}
[WinEnum2]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null
Write-Output "--- visible top-level windows of pid $targetPid ---"
$rows | Where-Object { $_.Pid -eq $targetPid } | ForEach-Object { Write-Output ("hwnd={0} class={1} title='{2}' rect=({3},{4})-({5},{6})" -f $_.Hwnd, $_.Class, $_.Title, $_.L, $_.T, $_.R, $_.B) }
Write-Output "--- any visible window with DeepSeek/DevTools in title ---"
$rows | Where-Object { $_.Title -match 'DeepSeek|DevTools' } | ForEach-Object { Write-Output ("pid={0} hwnd={1} class={2} title='{3}' rect=({4},{5})-({6},{7})" -f $_.Pid, $_.Hwnd, $_.Class, $_.Title, $_.L, $_.T, $_.R, $_.B) }
