Add-Type @"
using System;
using System.Runtime.InteropServices;
public class RectGetter {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out WR r);
  public struct WR { public int L; public int T; public int Rt; public int B; }
}
"@
$p = Get-Process | Where-Object { $_.MainWindowTitle -like '*DeepSeek Harness*' -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $p) { Write-Output 'NO_WINDOW'; exit }
$r = New-Object RectGetter+WR
[RectGetter]::GetWindowRect($p.MainWindowHandle, [ref]$r) | Out-Null
Write-Output "$($r.L),$($r.T)"
