[CmdletBinding()]
param(
  [string]$Destination = (Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) '.tools/kicad-pns-build/deps'),
  [string]$ArchiveDirectory
)
$ErrorActionPreference = 'Stop'
$repositoryRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$metadata = Get-Content -LiteralPath (Join-Path $repositoryRoot 'third_party/kicad-pns/dependencies.json') -Raw | ConvertFrom-Json
if ($metadata.wxWidgetsVersion -ne '3.3.3' -or $metadata.boostVersion -ne '1.90.0') { throw 'Unsupported KiCad PNS dependency versions.' }
$Destination = [IO.Path]::GetFullPath($Destination)
if (!$ArchiveDirectory) { $ArchiveDirectory = Join-Path $Destination 'archives' }
$ArchiveDirectory = [IO.Path]::GetFullPath($ArchiveDirectory)
New-Item -ItemType Directory -Path $Destination,$ArchiveDirectory -Force | Out-Null
$curl = Join-Path $env:SystemRoot 'System32/curl.exe'
$tar = Join-Path $env:SystemRoot 'System32/tar.exe'
$archives = @{}
foreach ($asset in $metadata.artifacts) {
  $expectedUrl = if ($asset.component -eq 'wx') { 'https://github.com/wxWidgets/wxWidgets/releases/download/v3.3.3/' + $asset.name } elseif ($asset.component -eq 'boost') { 'https://archives.boost.io/release/1.90.0/source/' + $asset.name } else { throw 'Unknown dependency component.' }
  if ($asset.name -notmatch '^(wxWidgets-3\.3\.3-headers|wxMSW-3\.3\.3_vc14x_x64_(Dev|ReleaseDLL)|boost_1_90_0)\.7z$' -or $asset.url -ne $expectedUrl -or $asset.sha256 -notmatch '^[a-f0-9]{64}$') { throw 'Invalid pinned dependency metadata.' }
  $archive = Join-Path $ArchiveDirectory $asset.name
  if (!(Test-Path -LiteralPath $archive -PathType Leaf) -or (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $asset.sha256) {
    $partial = $archive + '.part'
    Write-Host "Downloading $($asset.name)"
    & $curl --fail --location --silent --show-error --retry 2 --connect-timeout 20 --max-time 300 --output $partial $asset.url
    if ($LASTEXITCODE -ne 0) { throw "Download failed: $($asset.name)" }
    if ((Get-FileHash -LiteralPath $partial -Algorithm SHA256).Hash.ToLowerInvariant() -ne $asset.sha256) { throw "SHA256 mismatch: $($asset.name)" }
    Move-Item -LiteralPath $partial -Destination $archive -Force
  }
  if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $asset.sha256) { throw "SHA256 mismatch: $($asset.name)" }
  $archives[$asset.name] = $archive
  Write-Host "Verified $($asset.name)"
}

$wxRoot = Join-Path $Destination 'wx-3.3.3'
$boostRoot = Join-Path $Destination 'boost_1_90_0'
$groups = @(
  @{ component='wx'; root=$wxRoot; sentinels=@('include/wx/version.h','lib/vc14x_x64_dll/mswu/wx/setup.h','lib/vc14x_x64_dll/wxbase33u.lib','lib/vc14x_x64_dll/wxmsw33u_core.lib','lib/vc14x_x64_dll/wxbase333u_vc14x_x64.dll','lib/vc14x_x64_dll/wxmsw333u_core_vc14x_x64.dll') },
  @{ component='boost'; root=$boostRoot; sentinels=@('boost/version.hpp','boost/uuid/uuid.hpp','LICENSE_1_0.txt') }
)
foreach ($group in $groups) {
  $assets = @($metadata.artifacts | Where-Object { $_.component -eq $group.component })
  $signature = ($assets | ForEach-Object { $_.name + ':' + $_.sha256 }) -join ';'
  $stamp = Join-Path $group.root '.verified-archives'
  $complete = (Test-Path -LiteralPath $stamp -PathType Leaf) -and (Get-Content -LiteralPath $stamp -Raw).Trim() -eq $signature
  foreach ($sentinel in $group.sentinels) { if (!(Test-Path -LiteralPath (Join-Path $group.root $sentinel) -PathType Leaf)) { $complete = $false } }
  if ($complete) { continue }
  New-Item -ItemType Directory -Path $group.root -Force | Out-Null
  foreach ($asset in $assets) {
    if ($group.component -eq 'wx') { & $tar -xf $archives[$asset.name] -C $wxRoot }
    else { & $tar -xf $archives[$asset.name] -C $Destination 'boost_1_90_0/boost' 'boost_1_90_0/LICENSE_1_0.txt' }
    if ($LASTEXITCODE -ne 0) { throw "Extraction failed: $($asset.name)" }
  }
  foreach ($sentinel in $group.sentinels) { if (!(Test-Path -LiteralPath (Join-Path $group.root $sentinel) -PathType Leaf)) { throw "Missing extracted dependency file: $sentinel" } }
  Set-Content -LiteralPath $stamp -Value $signature -Encoding ASCII
}
[pscustomobject]@{ WxRoot=$wxRoot; BoostRoot=$boostRoot }
