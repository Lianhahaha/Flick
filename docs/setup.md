# Setup

## The film engine

You need Python 3.10+, Node.js 22+, FFmpeg, espeak-ng, Chrome or Chromium, and one agent: Claude Code, OpenCode or Codex.

```bash
pip install -r requirements.txt
python -m flick setup      # voice models, about 950 MB, resumable
python -m flick doctor     # says what is missing
python -m flick web        # the studio in your browser
```

Signing in, API keys and choosing a model: [the web studio](web.md).

Rhubarb is optional and improves lip-sync. Unpack its release into `voice/bin/rhubarb/`, or put it on `PATH`.

## The older 2D demos

### Voice line with mouth shapes

On Windows this downloads Piper, Rhubarb and the `en_US-lessac-medium` voice:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1
```

On macOS and Linux, install Piper and Rhubarb from their releases, put both on `PATH`, and download `en_US-lessac-medium.onnx` and
`.onnx.json` from [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices) into `voice/models/`. Then:

```bash
cd voice
python tts_lipsync.py "Your line here" --out out/line1
```

This writes `out/line1.wav` and `out/line1.json` (Rhubarb cues). For other languages add `--phonetic`; the included voice is English.
See [`../voice/README.md`](../voice/README.md).

### Skeletal 2D characters (rig-c)

`scripts/bootstrap.ps1 -WithRig` installs Bun with npm if it is missing. You also need Pillow.

```bash
python -m pip install Pillow
python scripts/rig_check.py
cd rig-demo/walk && ./build.sh      # .\build.ps1 on Windows
```

See [`rig-c.md`](rig-c.md) for the steps and the licensing boundary.

## Troubleshooting

| Problem | Fix |
|---|---|
| Something is missing for films | `python -m flick doctor` names it |
| Chrome not found | Set `FLICK_CHROME` to its path |
| `piper.exe` or `rhubarb.exe` missing | Run `scripts/bootstrap.ps1`, or download the Windows zip by hand |

## File sizes

Not in Git: voice models, Piper and Rhubarb binaries, `node_modules`, and rendered frames.
