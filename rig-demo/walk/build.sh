#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

command -v bun >/dev/null || { echo "Bun 1.4+ is required: https://bun.sh" >&2; exit 1; }

bun --version
bun x @rig-c/core build --rig rig.json --motion motion.json --out build
bun x @rig-c/core render --candidate build --fps 12 --sheet --hide plate --out render
"${PYTHON:-python3}" ../../scripts/rig_sheet.py render frames
