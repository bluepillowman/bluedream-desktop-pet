$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$kit = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\UnionMetadata'
$metadata = Get-ChildItem -LiteralPath $kit -Directory |
    Where-Object Name -Match '^\d+\.\d+\.\d+\.\d+$' |
    Sort-Object { [version]$_.Name } -Descending |
    ForEach-Object { Join-Path $_.FullName 'Windows.winmd' } |
    Where-Object { Test-Path -LiteralPath $_ } |
    Select-Object -First 1
if (!$metadata) { throw 'Install the Windows 10 or 11 SDK with WinRT metadata to build the media reader.' }

$runtime = Join-Path $env:WINDIR 'Microsoft.NET\assembly\GAC_MSIL\System.Runtime\v4.0_4.0.0.0__b03f5f7f11d50a3a\System.Runtime.dll'
$reference = @(
    $runtime
    $metadata
    (Join-Path $framework 'System.Runtime.WindowsRuntime.dll')
    (Join-Path $framework 'System.Web.Extensions.dll')
)
$arguments = @('/nologo', '/optimize+', '/platform:x64', '/codepage:65001')
$arguments += $reference | ForEach-Object { '/reference:' + $_ }
$arguments += '/out:' + (Join-Path $project 'native\BlueDream.MediaSession.exe')
$arguments += Join-Path $project 'native\MediaSession.cs'
& (Join-Path $framework 'csc.exe') $arguments
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
