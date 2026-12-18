#!/bin/bash
set -euo pipefail
if [[ $(uname -m) != x86_64 || $EUID == 0 ]]; then
    echo 'Run on Linux x86-64 as your regular desktop user, without sudo.' >&2
    exit 1
fi
base="$HOME/.local/opt"
mkdir -p "$base"
tmp=$(mktemp -d "$base/.gnx-XXXXXXXX")
trap 'if [[ "$tmp" == "$base"/.gnx-* && -d "$tmp" ]]; then rm -rf -- "$tmp"; fi' EXIT
echo 'Guitar Noob X 1.4.0 · Unpacking / Распаковка…'
line=$(awk '/^__ARCHIVE__$/ {print NR+1; exit}' "$0")
tail -n +"$line" "$0" | tar -xzf - --no-same-owner -C "$tmp"
export PYTHONPATH="$tmp/site" PYTHONNOUSERSITE=1 PYTHONDONTWRITEBYTECODE=1
unset PYTHONHOME
"$tmp/python/bin/python3" "$tmp/install.py" "$@"
exit 0
__ARCHIVE__
