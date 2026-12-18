#!/bin/sh
set -eu
dir=$(dirname "$(readlink -f "$0")")
export PYTHONPATH="$dir/site" PYTHONNOUSERSITE=1 PYTHONDONTWRITEBYTECODE=1
unset PYTHONHOME
exec "$dir/python/bin/python3" "$dir/main.py" "$@"
