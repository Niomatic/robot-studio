param(
    [switch]$Acquire,
    [switch]$BuildOnly,
    [string]$SourceDirectory,
    [string]$DependencyDirectory,
    [string]$ArchiveDirectory
)
$ErrorActionPreference = 'Stop'
$repository = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$buildRoot = Join-Path $repository '.tools/kicad-pns-build'
if (!$SourceDirectory) { $SourceDirectory = Join-Path $buildRoot 'source' }
if (!$DependencyDirectory) { $DependencyDirectory = Join-Path $buildRoot 'deps' }
$SourceDirectory = [IO.Path]::GetFullPath($SourceDirectory)
$DependencyDirectory = [IO.Path]::GetFullPath($DependencyDirectory)
New-Item -ItemType Directory -Path $buildRoot -Force | Out-Null
if (!(Test-Path -LiteralPath (Join-Path $SourceDirectory '.git'))) {
    if (!$Acquire) { throw 'Pinned KiCad source is missing. Run build.ps1 -Acquire once to fetch build dependencies.' }
    & git clone --depth 1 --filter=blob:none --sparse --branch 10.0.8 'https://github.com/KiCad/kicad-source-mirror.git' $SourceDirectory
    if ($LASTEXITCODE) { throw 'Could not fetch official KiCad 10.0.8.' }
    & git -C $SourceDirectory sparse-checkout set pcbnew libs/kimath libs/core include common thirdparty
    if ($LASTEXITCODE) { throw 'Could not fetch the official PNS dependency sources.' }
}
$sourceCommit = (& git -C $SourceDirectory rev-parse HEAD).Trim()
if ($sourceCommit -ne 'e432beac2668303194ba2040274f9e5efe773fc0') { throw 'KiCad source is not the verified 10.0.8 commit.' }
if (& git -C $SourceDirectory status --porcelain) { throw 'The pinned upstream source has local changes; use a clean source checkout.' }
$wxRoot = Join-Path $DependencyDirectory 'wx-3.3.3'
$boostRoot = Join-Path $DependencyDirectory 'boost_1_90_0'
if ($Acquire) {
    $arguments = @{Destination=$DependencyDirectory}
    if ($ArchiveDirectory) { $arguments.ArchiveDirectory = $ArchiveDirectory }
    $dependencies = & (Join-Path $PSScriptRoot 'acquire-deps.ps1') @arguments
    $wxRoot = $dependencies.WxRoot; $boostRoot = $dependencies.BoostRoot
}
if (!(Test-Path -LiteralPath (Join-Path $wxRoot 'include/wx/version.h')) -or !(Test-Path -LiteralPath (Join-Path $boostRoot 'boost/version.hpp'))) { throw 'Verified wxWidgets/Boost build dependencies are missing. Run build.ps1 -Acquire.' }
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
if (!(Test-Path -LiteralPath $vswhere)) { throw 'Install Visual Studio C++ Build Tools with the Windows SDK.' }
$visualStudio = (& $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath).Trim()
if (!$visualStudio) { throw 'MSVC x64 build tools were not found.' }
$vcvars = Join-Path $visualStudio 'VC/Auxiliary/Build/vcvars64.bat'
$cmake = Join-Path $visualStudio 'Common7/IDE/CommonExtensions/Microsoft/CMake/CMake/bin/cmake.exe'
$ninja = Join-Path $visualStudio 'Common7/IDE/CommonExtensions/Microsoft/CMake/Ninja/ninja.exe'
if (!(Test-Path -LiteralPath $cmake) -or !(Test-Path -LiteralPath $ninja)) { throw 'Install the Visual Studio C++ CMake tools component.' }
$buildDirectory = Join-Path $buildRoot 'build'
$commandFile = Join-Path $buildRoot 'compile.cmd'
@"
@echo off
call "$vcvars"
if errorlevel 1 exit /b %errorlevel%
"$cmake" -S "$PSScriptRoot" -B "$buildDirectory" -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_MAKE_PROGRAM="$ninja" -DKICAD_SOURCE="$SourceDirectory" -DWX_ROOT="$wxRoot" -DBOOST_ROOT="$boostRoot"
if errorlevel 1 exit /b %errorlevel%
"$cmake" --build "$buildDirectory" --parallel 4
exit /b %errorlevel%
"@ | Set-Content -LiteralPath $commandFile -Encoding ascii
& $env:ComSpec /d /c $commandFile
if ($LASTEXITCODE) { throw 'Native KiCad PNS compilation failed.' }
if ($BuildOnly) { Write-Output "Built native KiCad PNS executable: $(Join-Path $buildDirectory 'robot-pns.exe')"; return }
$runtime = Join-Path $repository '.tools/kicad-pns'
New-Item -ItemType Directory -Path $runtime -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $buildDirectory 'robot-pns.exe') -Destination (Join-Path $runtime 'robot-pns.exe') -Force
foreach ($name in @('wxbase333u_vc14x_x64.dll','wxmsw333u_core_vc14x_x64.dll')) { Copy-Item -LiteralPath (Join-Path $wxRoot "lib/vc14x_x64_dll/$name") -Destination (Join-Path $runtime $name) -Force }
$files = @{}
foreach ($name in @('robot-pns.exe','wxbase333u_vc14x_x64.dll','wxmsw333u_core_vc14x_x64.dll')) { $files[$name] = (Get-FileHash -LiteralPath (Join-Path $runtime $name) -Algorithm SHA256).Hash.ToLowerInvariant() }
$manifest = @{engine='kicad-pns';version='10.0.8';sourceCommit=$sourceCommit;platform='win32-x64';executable='robot-pns.exe';files=$files}
# Without a byte-order mark: Windows PowerShell's -Encoding utf8 writes one, and the server's JSON reader refuses it.
[IO.File]::WriteAllText((Join-Path $runtime 'manifest.json'), ($manifest | ConvertTo-Json -Depth 4), [Text.UTF8Encoding]::new($false))
Copy-Item -Path (Join-Path $repository 'third_party/kicad-pns/LICENSE*') -Destination $runtime -Force
Copy-Item -LiteralPath (Join-Path $repository 'third_party/kicad-pns/AUTHORS.txt'),(Join-Path $repository 'third_party/kicad-pns/NOTICE.txt') -Destination $runtime -Force
Write-Output "Built verified native KiCad PNS runtime: $runtime"
