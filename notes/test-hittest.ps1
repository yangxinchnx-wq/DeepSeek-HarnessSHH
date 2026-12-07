// Probe WM_NCHITTEST across the top strip of the Electron window.
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class HitTest {
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

$proc = Get-Process | Where-Object { $_.MainWindowTitle -like '*DeepSeek Harness*' -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $proc) { Write-Output 'NO_WINDOW'; exit }
$hwnd = $proc.MainWindowHandle
$rect = New-Object HitTest+RECT
[HitTest]::GetWindowRect($hwnd, [ref]$rect) | Out-Null
Write-Output "window: L=$($rect.Left) T=$($rect.Top) R=$($rect.Right) B=$($rect.Bottom) W=$($rect.Right - $rect.Left)"

$WM_NCHITTEST = 0x0084
# scan x from 0..width step 50, y at 5,15,25,35,45
$lines = @()
foreach ($y in 5,15,25,35,45,55,65) {
  $row = "y=$y".PadRight(6)
  for ($x = 0; $x -lt ($rect.Right - $rect.Left); $x += 100) {
    $lparam = [IntPtr](($rect.Left + $x) -bor (($rect.Top + $y) -shl 16))
    $r = [HitTest]::SendMessage($hwnd, $WM_NCHITTEST, [IntPtr]::Zero, $lparam)
    $ht = $r.ToInt64()
    $sym = switch ($ht) {
      1 { 'C' }   # HTCLIENT
      2 { 'D' }   # HTCAPTION
      default { [string]$ht }
    }
    $row += "$sym"
  }
  $lines += $row
}
$lines
Write-Output "(columns: x = 0,100,200,... C=HTCLIENT D=HTCAPTION)"
