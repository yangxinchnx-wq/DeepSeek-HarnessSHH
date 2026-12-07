$ErrorActionPreference = 'Continue'
$local = 'D:\D\deepseek-harness-2026-11-14-21-23-03\node_modules\@deepseek-ai'
$up    = 'D:\D\_dsh-upstream-nm\node_modules\@deepseek-ai'
$names = Get-ChildItem $up -Directory | Select-Object -ExpandProperty Name | Sort-Object
foreach ($n in $names) {
  $lp = Join-Path $local $n
  $upp = Join-Path $up $n
  $uv = ''
  try { $uv = (Get-Content (Join-Path $upp 'package.json') -Raw | ConvertFrom-Json).version } catch {}
  if (-not (Test-Path $lp)) { "MISSING-LOCALLY  $n@$uv"; continue }
  $lv = ''
  try { $lv = (Get-Content (Join-Path $lp 'package.json') -Raw | ConvertFrom-Json).version } catch {}
  $stat = & git diff --no-index --shortstat $lp $upp 2>$null
  $statStr = if ($stat) { ($stat -join ' ').Trim() } else { '' }
  $tag = if ($lv -ne $uv) { "VER $lv -> $uv" } else { "same-ver $lv" }
  if ($statStr) { "$n  [$tag]  $statStr" } else { "$n  [$tag]  identical" }
}
