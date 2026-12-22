#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export MACOSX_DEPLOYMENT_TARGET=13.0
cache="${HOME}/.cache/gnx-mac"
export UV_PYTHON_INSTALL_DIR="$cache/python"
mkdir -p "$cache" dist
uv python install --no-bin cpython-3.12.16-macos-aarch64-none cpython-3.12.16-macos-x86_64-none
uv pip install --target "$cache/tools" ziglang==0.14.1 pillow==12.2.0
for arch in aarch64 x86_64; do
  uv pip install --target "$cache/$arch/site" --python-version 3.12 --python-platform "$arch-apple-darwin" \
    PySide6==6.9.3 numpy==2.2.6 onnxruntime==1.20.1 imageio-ffmpeg==0.6.0
  "$cache/tools/ziglang/zig" cc -target "$arch-macos.13.0" -Os macos/launcher.c -o "$cache/$arch/GuitarNoobX"
done
PYTHONPATH="$cache/tools" python3 macos/package_app.py
