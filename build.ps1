$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if(!(Test-Path node_modules/@coderline/alphatab)){npm.cmd ci}
$bankStale=!(Test-Path public/acoustic.sf2) -or (Get-Item audio/amps.py,audio/build_bank.py | Where-Object { $_.LastWriteTimeUtc -gt (Get-Item public/acoustic.sf2).LastWriteTimeUtc })
if($bankStale -or !(Test-Path audio/separate.onnx) -or !(Test-Path .audio/Scripts/python.exe)){ & "$PSScriptRoot/prepare.ps1" }
dotnet publish Desktop -c Release -o GuitarNoobX-Desktop --no-self-contained
if($LASTEXITCODE){throw 'Build failed'}
New-Item -ItemType Directory -Force GuitarNoobX-Desktop/www/lib | Out-Null
Copy-Item public/* GuitarNoobX-Desktop/www -Force
python tools/localize.py GuitarNoobX-Desktop
if($LASTEXITCODE){throw 'English localization failed'}
$lib='node_modules/@coderline/alphatab'
Copy-Item "$lib/dist/alphaTab.min.js","$lib/dist/font","$lib/dist/soundfont" GuitarNoobX-Desktop/www/lib -Recurse -Force
Copy-Item "$lib/LICENSE*" GuitarNoobX-Desktop/www/lib

& "$PSScriptRoot/bundle-audio.ps1"

Copy-Item README.md,Desktop/GuitarNoob.ico GuitarNoobX-Desktop -Force
