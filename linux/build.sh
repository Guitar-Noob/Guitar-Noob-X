#!/bin/bash
# Run from Linux x86-64 with uv, Node dependencies and the prepared model files.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $(uname -m) == x86_64 ]]
export UV_PYTHON_INSTALL_DIR="${UV_PYTHON_INSTALL_DIR:-$HOME/.cache/gnx14/python}"
uv python install 3.12 --no-bin
py=$(uv python find --managed-python 3.12)
stage=$(mktemp -d "$HOME/.cache/gnx-build-XXXXXXXX")
trap 'if [[ "$stage" == "$HOME"/.cache/gnx-build-* ]];then rm -rf -- "$stage";fi' EXIT
out=dist/Guitar-Noob-X-Setup-1.6.3-linux-x86_64.run
mkdir -p "$stage/www/lib" "$stage/audio" dist
cp -a "$(realpath "$(dirname "$(dirname "$py")")")" "$stage/python"
uv pip install --python "$py" --target "$stage/site" PySide6==6.9.3 numpy==2.2.6 onnxruntime==1.24.4 imageio-ffmpeg==0.6.0
uv pip install --python "$py" --target "$stage/site" --no-deps ncnn==1.0.20261020
mv "$stage"/site/imageio_ffmpeg/binaries/ffmpeg-linux* "$stage/audio/ffmpeg"
chmod +x "$stage/audio/ffmpeg"
cp audio/{convert.py,vk_pitch.py,rhythm.py,riff_pitch.py,head.bin,head.param,features.onnx,pitch.onnx,separate.onnx} "$stage/audio"
if [[ ! -f public/acoustic.sf2 || audio/amps.py -nt public/acoustic.sf2 || audio/build_bank.py -nt public/acoustic.sf2 ]]; then
  echo "Rebuild public/acoustic.sf2 with audio/build_bank.py before packaging" >&2
  exit 1
fi
cp public/* "$stage/www/"
"$py" tools/localize.py "$stage"
lib=node_modules/@coderline/alphatab
cp -r "$lib"/dist/{alphaTab.min.js,font,soundfont} "$lib"/LICENSE* "$stage/www/lib/"
cp linux/{main.py,install.py,README.md} "$stage/"
cp icon-preview.png "$stage/icon.png"
install -m755 linux/launcher.sh "$stage/guitar-noob-x"
# Keep the shared Qt libraries, WebEngine resources and third-party notices.
cat linux/setup.sh > "$out.tmp"
tar -C "$stage" --exclude=__pycache__ --exclude='./site/PySide6/Qt/qml' --exclude='./site/PySide6/examples' -cf - . | gzip -3 >> "$out.tmp"
chmod +x "$out.tmp"
mv "$out.tmp" "$out"
(cd dist && sha256sum "$(basename "$out")" > "$(basename "$out").sha256")
