$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if(!(Test-Path '.audio/Scripts/python.exe')){
 py -3.12 -m venv .audio
 if($LASTEXITCODE){throw 'Python 3.12 x64 required'}
}
.audio/Scripts/python.exe -m pip install -r audio/requirements.txt
if($LASTEXITCODE){throw 'Python package installation failed'}
function Get-AudioDependency($file,$url,$sha){
 if(!(Test-Path $file)){
  curl.exe --retry 3 -fSL $url -o "$file.tmp"
  if($LASTEXITCODE -or (Get-FileHash "$file.tmp").Hash -ne $sha){throw "Download failed: $file"}
  Move-Item -LiteralPath "$file.tmp" -Destination $file
 }
 if((Get-FileHash $file).Hash -ne $sha){throw "Check file version: $file"}
}
Get-AudioDependency audio/python.zip 'https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip' 4ACBED6DD1C744B0376E3B1CF57CE906F9DC9E95E68824584C8099A63025A3C3
Get-AudioDependency audio/pitch.onnx 'https://raw.githubusercontent.com/spotify/basic-pitch/main/basic_pitch/saved_models/icassp_2022/nmp.onnx' 2C3C1D144BFA61AD236E92E169C13535C880469A12A047D4E73451F2C059A0EC
Get-AudioDependency audio/separate.onnx 'https://huggingface.co/arjune123/demucs-onnx/resolve/main/htdemucs_6s.onnx' B19CDF832EDEB50274B36D6928A8BF83202237C71A4836C4CCA45E843316EE17
$bankStale=!(Test-Path public/acoustic.sf2) -or (Get-Item audio/amps.py,audio/build_bank.py | Where-Object { $_.LastWriteTimeUtc -gt (Get-Item public/acoustic.sf2).LastWriteTimeUtc })
if($bankStale){
 .audio/Scripts/python.exe audio/build_bank.py
 if($LASTEXITCODE){throw 'Sound bank build failed'}
}
