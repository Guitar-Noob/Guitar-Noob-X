param([switch]$Installer)
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
if (!(Test-Path node_modules/@coderline/alphatab)) {
    npm.cmd ci
    if ($LASTEXITCODE) {throw 'Editor dependencies failed'}
}
if (!(Test-Path public/acoustic.sf2)) { & ./prepare.ps1 }
npm.cmd --prefix native ci --no-audit --no-fund
if ($LASTEXITCODE) {throw 'React dependencies failed'}
node native/build-ui.cjs
if ($LASTEXITCODE) {throw 'UI build failed'}
cargo build --locked --release --manifest-path native/Cargo.toml
if ($LASTEXITCODE) {throw 'Rust build failed'}
$target='native/target/release'
New-Item -ItemType Directory -Force "$target/www" | Out-Null
Copy-Item public/acoustic.sf2 "$target/www" -Force
if (!(Test-Path GuitarNoobX-Desktop/audio/python.exe)) { & ./bundle-audio.ps1 }
python tools/localize.py GuitarNoobX-Desktop
if ($LASTEXITCODE) {throw 'Localization failed'}
Copy-Item GuitarNoobX-Desktop/audio "$target/" -Recurse -Force
if ($Installer) {
    & ./installer/build.ps1 -RustDesktop
    if ($LASTEXITCODE) {throw 'Installer failed'}
}
