# Stamps the version and file hashes. Run this last, after every change under app\.
# Example: powershell -ExecutionPolicy Bypass -File tools\release.ps1 -Version 0.4.0
param([Parameter(Mandatory = $true)][ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version)
$ErrorActionPreference = 'Stop'
$app = Join-Path (Split-Path $PSScriptRoot -Parent) 'app'
$utf8 = New-Object Text.UTF8Encoding $false

function Set-Value($path, $pattern, $value) {
  $text = [IO.File]::ReadAllText($path)
  if ([regex]::Matches($text, $pattern).Count -ne 1) { throw "Expected exactly one match in ${path}: $pattern" }
  $text = [regex]::Replace($text, $pattern, { param($m) $m.Groups[1].Value + $value + $m.Groups[2].Value })
  [IO.File]::WriteAllText($path, $text, $utf8)
}

$sw = Join-Path $app 'sw.js'
Set-Value (Join-Path $app 'js\update.js') "(const APP_VERSION = ')[^']*(')" $Version
Set-Value $sw "(const VERSION = ')[^']*(')" $Version

$listed = @([regex]::Matches([IO.File]::ReadAllText($sw), "(?m)^  '([^']+)': '[^']*',") | ForEach-Object { $_.Groups[1].Value })
foreach ($name in $listed) {
  $file = if ($name -eq './') { 'index.html' } else { $name }
  $hash = (Get-FileHash -Algorithm SHA256 (Join-Path $app $file)).Hash.ToLower()
  Set-Value $sw ("(?m)(^  '" + [regex]::Escape($name) + "': ')[^']*(',)") $hash
}

# Every file under app\ except sw.js must be listed, or it would be missing offline.
# splash\ is not: iOS keeps its own copy of the startup images.
$actual = Get-ChildItem $app -Recurse -File | ForEach-Object { $_.FullName.Substring($app.Length + 1).Replace('\', '/') }
$missing = $actual | Where-Object { $_ -ne 'sw.js' -and $_ -notlike 'splash/*' -and $_ -ne 'index.html' -and $listed -notcontains $_ }
if ($missing) { throw "Not listed in sw.js: $($missing -join ', ')" }
Write-Host "Version $Version, $($listed.Count) files stamped."
