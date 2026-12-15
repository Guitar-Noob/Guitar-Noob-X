$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$target='GuitarNoobX-Desktop/audio'
$site='.audio/Lib/site-packages'
if(!(Test-Path "$target/python.exe")){
 Expand-Archive -LiteralPath audio/python.zip -DestinationPath $target -Force
 foreach($item in 'numpy','numpy.libs','onnxruntime','packaging','flatbuffers','google'){
  Copy-Item -LiteralPath "$site/$item" -Destination $target -Recurse -Force
 }
 Copy-Item "$site/imageio_ffmpeg/binaries/ffmpeg*.exe" "$target/ffmpeg.exe"
}
Copy-Item audio/*.onnx,audio/convert.py -Destination $target -Force
if(!(Test-Path 'audio/separate_dml.onnx')){
 .audio/Scripts/python.exe audio/prepare_dml.py
 if($LASTEXITCODE){throw 'Failed to prepare DirectML model'}
}
if(!(Test-Path 'Desktop/obj/dml/onnxruntime')){
 .audio/Scripts/python.exe -m pip install --no-deps --target Desktop/obj/dml onnxruntime-directml==1.24.4
 if($LASTEXITCODE){throw 'DirectML package unavailable'}
}
New-Item -ItemType Directory -Force "$target/dml" | Out-Null
Copy-Item Desktop/obj/dml/onnxruntime "$target/dml" -Recurse -Force
Copy-Item audio/separate_dml.onnx $target -Force

if(!(Test-Path 'Desktop/obj/vk/ncnn')){
 .audio/Scripts/python.exe -m pip install --no-deps --target Desktop/obj/vk ncnn==1.0.20261020
 if($LASTEXITCODE){throw 'ncnn install failed'}
}
.audio/Scripts/python.exe audio/prepare_vk.py
if($LASTEXITCODE){throw 'Failed to prepare Vulkan model'}
Copy-Item Desktop/obj/vk/* $target -Recurse -Force
Copy-Item audio/features.onnx,audio/head.*,audio/vk_pitch.py,audio/rhythm.py,audio/riff_pitch.py $target -Force
