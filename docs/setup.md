# Setup

## Prerequisites

- Windows 10/11 (the demo was built on Windows)
- Git
- Node.js 22.18+ (26.x works; CI upstream tests 22.18/24)
- Python 3.10+
- FFmpeg + ffprobe on PATH
- Google Chrome
- Claude Code or Codex CLI for the full ReelMimic app
- Bun 1.4+ (optional: only for the rig-c skeletal path)

## 1. Bootstrap

From the repo root:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1
```

This will:

- clone `reelmimic` (and `toonflow` if you pass `-WithToonflow`)
- download Piper and Rhubarb Windows binaries
- download the `en_US-lessac-medium` voice model

It does **not** install ReelMimic's Python/npm dependencies.

### macOS / Linux

`scripts/bootstrap.ps1` downloads Windows binaries. On macOS/Linux:

1. Install Piper and Rhubarb from their releases (or build them) and put both
   executables on `PATH`.
2. Download `en_US-lessac-medium.onnx` and `.onnx.json` from
   [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices) into
   `voice/models/`.
3. Clone ReelMimic and run `./install.sh`, then `./start.sh`.
4. The Python and Node checks are the same.

The demo's renderer uses Chrome; set `CHROME_PATH` if it is not in a standard
location.

## 2. Install ReelMimic

```powershell
cd reelmimic
install.bat
```

Or manually:

```powershell
python -m pip install -r requirements.txt
cd app
npm install
npm run build
node scripts/doctor.mjs
```

Start it:

```powershell
cd ..
start.bat
```

Open <http://localhost:4318>.

## 2b. Optional: OpenCode director (DeepSeek V4.1 Flash)

ReelMimic upstream only supports Claude Code and Codex. To use OpenCode:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1 -WithOpenCode
```

Or apply the patch manually:

```powershell
cd reelmimic
git apply ../patches/reelmimic-opencode-agent.patch
cd app
npm run build
```

Restart the server. The header should show a green **OpenCode** pill, and the
composer should offer **OpenCode**.

### 2c. Use your own API key from the UI

Select **OpenCode** in the composer, click **API key**, and enter:

- API key
- Base URL (for example `https://api.deepseek.com/v1`)
- Model ID (for example `deepseek-chat`)

Click **Save**. The key stays in `~/.reelmimic/secrets.json`; the non-secret
provider settings go to `.opencode/opencode.json`. No server restart is needed.
Click **Remove** to return to the default OpenCode model.

Defaults:

```text
OPENCODE_MODEL=opencode-go/deepseek-v4.1-flash
OPENCODE_AGENT=build
```

Use your own DeepSeek API key by setting one of:

```text
deepseek/deepseek-flash     # faster / cheaper
deepseek/deepseek-v4-pro    # better code and planning
```

in `~/.reelmimic/secrets.json`, then restart ReelMimic. See
[`opencode-adapter.md`](opencode-adapter.md).

### 2d. Optional: skeletal 2D characters (rig-c)

```powershell
powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1 -WithOpenCode -WithRig
```

`-WithRig` installs Bun with npm if it is missing, then applies the rig-c and
art-direction patches (`patches/reelmimic-rig-art.diff` on a fresh checkout).
It also needs Pillow:

```powershell
python -m pip install Pillow
```

Verify and run the demo:

```powershell
python scripts/rig_check.py
cd rig-demo\walk
.\build.ps1
```

The app reports the toolchain at `http://localhost:4318/api/rig`. See
[`rig-c.md`](rig-c.md) for the pipeline, API and licensing boundary.

## 3. Run the standalone voice demo

Open `voice/demo/index.html` in Chrome and press **Play voice**.

The audio is embedded as a data URI, so no server is needed.

## 4. Render the anime-cel clip

```powershell
cd voice/anime-demo
npm install
npm run render
```

Output: `voice/anime-demo/out/video.mp4`.

## 5. Generate a new voice line

```powershell
cd voice
python tts_lipsync.py "Your line here" --out demo/line1
```

Outputs:

- `demo/line1.wav`
- `demo/line1.json` (Rhubarb cues)

For Tagalog/Filipino:

```powershell
python tts_lipsync.py "Kumusta! Ako si Hina." --out demo/line1 --phonetic
```

The included Piper voice is English; use a Filipino TTS voice for natural
Tagalog pronunciation.

## 6. Rebuild the anime-cel mouth track

After replacing `voice/assets/hina.json` with a new Rhubarb JSON:

```powershell
cd voice/anime-demo
python make_mouth.py
```

Then re-render the frames.

## Troubleshooting

| Problem | Fix |
|---|---|
| `piper.exe` missing | Run `scripts/bootstrap.ps1` or download the Piper Windows zip manually |
| `rhubarb.exe` missing | Run `scripts/bootstrap.ps1` or download Rhubarb 1.14.0 Windows zip |
| Chrome not found | Set `CHROME_PATH` or install Chrome |
| `node render.mjs` can't find `puppeteer-core` | `cd voice/anime-demo && npm install` |
| ReelMimic doctor fails | Install the missing item it names; see upstream `TROUBLESHOOTING.md` |
| Port 4318 already used | Open <http://localhost:4318> — the server is already running |
| OpenCode patch does not apply | Upstream changed; use `git apply -3 ../patches/reelmimic-opencode-agent.patch` and resolve conflicts |
| OpenCode not shown in ReelMimic | Run `opencode --version`, then click the agent pill to re-check |
| `Insufficient Balance` from DeepSeek | Top up the DeepSeek account, or set `OPENCODE_MODEL=opencode-go/deepseek-v4.1-flash` |

## File sizes

The repo intentionally does **not** commit:

- ReelMimic, Toonflow, Piper, or Rhubarb source clones
- Piper/Rhubarb binaries
- voice models
- `node_modules`
- rendered frame caches

The committed demo MP4 is about 3.4 MB.
