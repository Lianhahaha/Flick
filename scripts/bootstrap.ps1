<#
.SYNOPSIS
  Fetch the local voice tools for the older 2D demos. Flick's films do not need them.

.DESCRIPTION
  Downloads the Windows Piper + Rhubarb binaries and an English voice model.
  Optionally installs Bun for the rig demo and clones Toonflow (MIT) as a reference.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1 -WithToonflow

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1 -WithRig
#>

param(
  [switch]$WithToonflow,
  [switch]$WithRig
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Write-Step([string]$Text) {
  Write-Host "`n== $Text" -ForegroundColor Cyan
}

function Download([string]$Url, [string]$OutFile) {
  $dir = Split-Path -Parent $OutFile
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  if (Test-Path $OutFile) {
    Write-Host "  exists: $OutFile"
    return
  }
  Write-Host "  downloading: $Url"
  if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
    & curl.exe -L --retry 3 --silent --show-error -o $OutFile $Url
    if ($LASTEXITCODE -ne 0) { throw "curl failed: $Url" }
  } else {
    Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $OutFile
  }
}

function Expand-Zip([string]$Zip, [string]$Dest) {
  New-Item -ItemType Directory -Force -Path $Dest | Out-Null
  Expand-Archive -Force -Path $Zip -DestinationPath $Dest
}

Write-Step "Folders"
foreach ($d in @("voice\bin", "voice\models", "voice\downloads")) {
  New-Item -ItemType Directory -Force -Path (Join-Path $Root $d) | Out-Null
}

if ($WithRig) {
  Write-Step "Bun + rig-c"
  if (Get-Command bun -ErrorAction SilentlyContinue) {
    & bun --version
  } elseif (Get-Command npm -ErrorAction SilentlyContinue) {
    Write-Host "  installing Bun 1.4+ with npm"
    & npm install -g bun
    if ($LASTEXITCODE -ne 0) { Write-Warning "npm install -g bun failed; install from https://bun.sh" }
  } else {
    Write-Warning "Bun is missing. Install Node.js first, then: npm install -g bun"
  }

  Write-Host "  rig demo: cd rig-demo\walk; .\build.ps1"
  Write-Host "  art check: python scripts\art_check.py --comfy http://127.0.0.1:8188"
}

if ($WithToonflow) {
  Write-Step "Toonflow (reference)"
  if (Test-Path (Join-Path $Root "toonflow\.git")) {
    Write-Host "  exists: toonflow"
  } else {
    & git clone --depth 1 https://github.com/HBAI-Ltd/Toonflow-app.git (Join-Path $Root "toonflow")
    if ($LASTEXITCODE -ne 0) { throw "git clone toonflow failed" }
  }
}

Write-Step "Piper"
$piperZip = Join-Path $Root "voice\downloads\piper.zip"
Download "https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip" $piperZip
if (-not (Test-Path (Join-Path $Root "voice\bin\piper\piper\piper.exe"))) {
  Expand-Zip $piperZip (Join-Path $Root "voice\bin\piper")
}

Write-Step "Rhubarb Lip Sync"
$rhubarbZip = Join-Path $Root "voice\downloads\rhubarb.zip"
Download "https://github.com/DanielSWolf/rhubarb-lip-sync/releases/download/v1.14.0/Rhubarb-Lip-Sync-1.14.0-Windows.zip" $rhubarbZip
if (-not (Test-Path (Join-Path $Root "voice\bin\rhubarb\Rhubarb-Lip-Sync-1.14.0-Windows\rhubarb.exe"))) {
  Expand-Zip $rhubarbZip (Join-Path $Root "voice\bin\rhubarb")
}

Write-Step "Voice model (en_US-lessac-medium)"
$voiceBase = "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium"
Download "$voiceBase/en_US-lessac-medium.onnx" (Join-Path $Root "voice\models\en_US-lessac-medium.onnx")
Download "$voiceBase/en_US-lessac-medium.onnx.json" (Join-Path $Root "voice\models\en_US-lessac-medium.onnx.json")

Write-Step "Done"
Write-Host @"
Next:
  1. Build the skeletal rig demo:
       cd rig-demo\walk
       .\build.ps1
  2. Generate a voice line:
       cd voice
       python tts_lipsync.py "Your line here" --out out/line1
"@ -ForegroundColor Green
