param([switch]$SmokeTest,[switch]$RustDesktop)
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$stage='Desktop/obj/installer'
New-Item -ItemType Directory -Force $stage | Out-Null
function Get-SetupAsset($name,$url){
 $file=Join-Path $stage $name
 if(!(Test-Path $file)){
  curl.exe -fsSL --retry 3 $url -o "$file.tmp"
  if($LASTEXITCODE){throw "Failed to download $name"}
  Move-Item -LiteralPath "$file.tmp" -Destination $file
 }
 if($name.EndsWith('.exe')){
  $signature=Get-AuthenticodeSignature $file
  if($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '^CN=Microsoft Corporation,'){throw "Signature error for $name"}
 }
}
Get-SetupAsset inno.zip 'https://api.nuget.org/v3-flatcontainer/tools.innosetup/6.7.3/tools.innosetup.6.7.3.nupkg'
if((Get-FileHash "$stage/inno.zip").Hash -ne 'F780898E402FF80612CC8D9FCB8C6E02932BD1CB4C900FFDAA31F9341CFB49F4'){throw 'Compiler hash mismatch'}
Expand-Archive "$stage/inno.zip" "$stage/compiler" -Force
Get-SetupAsset vc.exe 'https://aka.ms/vs/17/release/vc_redist.x64.exe'
Get-SetupAsset boot.exe 'https://go.microsoft.com/fwlink/?linkid=2124703'
if(!(Test-Path 'GuitarNoobX-Desktop/audio/features.onnx')){throw 'Run the root build.ps1 first'}
Copy-Item audio/convert.py,audio/rhythm.py,audio/riff_pitch.py,audio/vk_pitch.py -Destination GuitarNoobX-Desktop/audio -Force
Copy-Item public/* GuitarNoobX-Desktop/www -Force
python tools/localize.py GuitarNoobX-Desktop
if($LASTEXITCODE){throw 'English localization failed'}
$options=@('/Qp')
if($RustDesktop){
 $options+='/DRustDesktop'
}else{
 dotnet publish Desktop -r win-x64 -c Release --self-contained true -o Desktop/obj/setupapp
 if($LASTEXITCODE){throw 'Publish failed'}
}
if($SmokeTest){$options+=@('/DSmokeTest','/Ftest-setup')}
& "$stage/compiler/tools/ISCC.exe" @options installer/setup.iss
if($LASTEXITCODE){throw 'Installer compilation failed'}
