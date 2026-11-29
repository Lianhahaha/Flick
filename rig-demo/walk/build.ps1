$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Get-Command bun -ErrorAction SilentlyContinue)) {
  throw "Bun 1.4+ is required: https://bun.sh"
}

bun --version
bun x @rig-c/core build --rig rig.json --motion motion.json --out build
bun x @rig-c/core render --candidate build --fps 12 --sheet --hide plate --out render
python ..\..\scripts\rig_sheet.py render frames
