param([string]$Tag = '0.2.3-alpha.4')
$ErrorActionPreference = 'Continue'
$root = 'D:\D\deepseek-harness-2026-11-14-21-23-03'
$upDir = 'D:\D\_dsh-upstream-nm'
if (Test-Path $upDir) { Remove-Item -Recurse -Force $upDir }
New-Item -ItemType Directory -Path $upDir | Out-Null
$pkg = Get-Content "$root\package.json" -Raw | ConvertFrom-Json
$names = $pkg.dependencies.PSObject.Properties.Name | Where-Object { $_ -like '@deepseek-ai/*' }
# install upstream versions at a temp prefix (alpha tag line where it exists)
$spec = $names | ForEach-Object {
  $v = $pkg.dependencies.$_
  $ver = ($v -replace '^~','' -replace '\^','')
  if ($_ -eq '@deepseek-ai/dsh') { "$_@$Tag" } else { "$_@$ver" }
}
"installing: $($spec -join ' ')" | Out-Host
npm install --prefix $upDir --no-save --no-audit --no-fund --ignore-scripts --registry=https://registry.npmmirror.com @($spec) 2>&1 | Select-Object -Last 3 | Out-Host
"install done" | Out-Host
