$ErrorActionPreference = 'Continue'
$reg = 'https://registry.npmmirror.com'
$pkgPath = 'D:\D\deepseek-harness-2026-11-14-21-23-03\package.json'
$raw = Get-Content $pkgPath -Raw
$pkg = $raw | ConvertFrom-Json
$changes = @()
foreach ($prop in $pkg.dependencies.PSObject.Properties) {
  if ($prop.Name -notlike '@deepseek-ai/*') { continue }
  $cur = $prop.Value -replace '^~','' -replace '\^',''
  $latest = npm view $prop.Name version --registry=$reg 2>$null
  if (-not $latest) { $changes += "$($prop.Name): registry lookup FAILED, keeping $cur"; continue }
  $latest = $latest.Trim()
  if ($latest -ne $cur) {
    $changes += "$($prop.Name): $cur -> $latest"
    $raw = $raw -replace [regex]::Escape("`"$($prop.Name)`": `"$($prop.Value)`""), "`"$($prop.Name)`": `"$latest`""
  } else {
    $changes += "$($prop.Name): up-to-date $cur"
  }
}
$changes | Out-Host
[System.IO.File]::WriteAllText($pkgPath, $raw)
