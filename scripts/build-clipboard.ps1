$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$arguments = @('/nologo', '/optimize+', '/platform:x64', '/codepage:65001')
$arguments += '/reference:' + (Join-Path $framework 'System.Windows.Forms.dll')
$arguments += '/reference:' + (Join-Path $framework 'System.Web.Extensions.dll')
$arguments += '/out:' + (Join-Path $project 'native\BlueDream.Clipboard.exe')
$arguments += Join-Path $project 'native\ClipboardBridge.cs'
& (Join-Path $framework 'csc.exe') $arguments
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
