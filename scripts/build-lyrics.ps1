$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$python = Join-Path $project '.build-venv\Scripts\python.exe'
if (!(Test-Path -LiteralPath $python)) { throw 'Create .build-venv using py -3.13 -m venv before packaging.' }
$work = Join-Path $project '.build\lyrics'
$output = Join-Path $project '.build\media'
& $python -m PyInstaller --noconfirm --log-level WARN --onedir --name BlueDream.NetEaseLyrics `
    --hidden-import netease_lyric.player --exclude-module tkinter --exclude-module PIL `
    --specpath $work --workpath $work --distpath $output (Join-Path $project 'native\netease_bridge.py')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$bundle = Join-Path $output 'BlueDream.NetEaseLyrics'
Copy-Item -LiteralPath (Join-Path $project 'native\LICENSE-netease-lyric-api') -Destination $bundle
$numpy = Get-ChildItem -Path (Join-Path $project '.build-venv\Lib\site-packages\numpy-*.dist-info\licenses\LICENSE.txt') |
    Select-Object -First 1
if ($numpy) { Copy-Item -LiteralPath $numpy.FullName -Destination (Join-Path $bundle 'LICENSE-numpy.txt') }
$pythonHome = & $python -c 'import sys; print(sys.base_prefix)'
$pythonLicense = Join-Path $pythonHome 'LICENSE.txt'
if (Test-Path -LiteralPath $pythonLicense) {
    Copy-Item -LiteralPath $pythonLicense -Destination (Join-Path $bundle 'LICENSE-python.txt')
}
