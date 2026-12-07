$ErrorActionPreference = 'Continue'
$L = 'D:\D\deepseek-harness-2026-11-14-21-23-03\node_modules\@deepseek-ai\dsh'
$U = 'D:\D\_dsh-upstream-nm\node_modules\@deepseek-ai\dsh'
function Get-Rel($root) {
  Get-ChildItem $root -Recurse -File -Force -ErrorAction SilentlyContinue |
    ForEach-Object { $_.FullName.Substring($root.Length + 1).Replace('\','/') }
}
$lf = Get-Rel $L; $uf = Get-Rel $U
$lset = [System.Collections.Generic.HashSet[string]]::new([string[]]$lf)
$uset = [System.Collections.Generic.HashSet[string]]::new([string[]]$uf)
$onlyU = $uf | Where-Object { -not $lset.Contains($_) }
$onlyL = $lf | Where-Object { -not $uset.Contains($_) }
$both  = $uf | Where-Object { $lset.Contains($_) }
"local files: $($lf.Count)  upstream files: $($uf.Count)"
"only-in-upstream: $($onlyU.Count)  only-in-local: $($onlyL.Count)  in-both: $($both.Count)"
'--- only-in-upstream by top dirs ---'
$onlyU | ForEach-Object { ($_ -split '/')[0..1] -join '/' } | Group-Object | Sort-Object Count -Descending | Select-Object -First 12 Count, Name | Format-Table -AutoSize
'--- only-in-local by top dirs ---'
$onlyL | ForEach-Object { ($_ -split '/')[0..1] -join '/' } | Group-Object | Sort-Object Count -Descending | Select-Object -First 8 Count, Name | Format-Table -AutoSize
'--- changed-in-both by top dirs (sample via hash compare) ---'
$diff = @()
$i = 0
foreach ($f in $both) {
  $i++
  if ($i -gt 4000) { break }
  $a = Join-Path $L ($f -replace '/','\')
  $b = Join-Path $U ($f -replace '/','\')
  if ((Get-Item $a).Length -ne (Get-Item $b).Length) { $diff += $f; continue }
  $ha = (Get-FileHash $a -Algorithm MD5).Hash
  $hb = (Get-FileHash $b -Algorithm MD5).Hash
  if ($ha -ne $hb) { $diff += $f }
}
"changed-in-both (first $($i-1) checked): $($diff.Count)"
$diff | ForEach-Object { ($_ -split '/')[0..1] -join '/' } | Group-Object | Sort-Object Count -Descending | Select-Object -First 15 Count, Name | Format-Table -AutoSize
