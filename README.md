<p align="center"><img src="docs/assets/logo.svg" width="420" alt="Flick"></p>

# Flick

**A working prototype of an AI 2D animation agent: script → voice → lip-sync → animated MP4.**

[![CI](https://github.com/Lianhahaha/Flick/actions/workflows/ci.yml/badge.svg)](https://github.com/Lianhahaha/Flick/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-7A6BFF)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Lianhahaha/Flick?label=release)](https://github.com/Lianhahaha/Flick/releases/latest)
![Python](https://img.shields.io/badge/python-3.10%2B-3776AB)
![Node](https://img.shields.io/badge/node-22.18%2B-339933)
![Status: prototype](https://img.shields.io/badge/status-prototype-F59E0B)

![A rig-c character composited into an anime-cel street shot](docs/assets/rig-c-scene.jpg)

Flick is an open-source prototype of an AI 2D animation agent. It turns a
reference video and a brief into a plan, characters, shots, and an MP4 — with
two character paths: **code-drawn anime-cel** and **rig-c skeletal rigs**.

The reference video drives motion, camera, cutting and pacing. The drawing
language comes from a locked art-direction preset, not from the agent guessing.

[Watch the 4-second rig clip](rig-demo/rig-walk.mp4) ·
[Build the rig](rig-demo/README.md) ·
[How it works](docs/architecture.md) ·
[Art pipeline](docs/ART-PIPELINE.md)

---

**New here?** Read [QUICKSTART.md](QUICKSTART.md) for the five-minute version.

## Requirements

| Requirement | Notes |
|---|---|
| Windows 10/11 | The bootstrap downloads Windows binaries; the core code is cross-platform |
| Git | To clone this repo and the upstream projects |
| Node.js 22.18+ | ReelMimic's app and the renderer |
| Bun 1.4+ | Optional: the rig-c skeleton toolchain (`rig-demo/`) |
| Python 3.10+ | Analysis, voice, mouth mapping, and sprite-sheet cutting |
| FFmpeg + ffprobe | Encoding and media inspection |
| Google Chrome | Headless frame rendering |
| Claude Code, Codex, or OpenCode | Only for the full ReelMimic app; the demo video needs none |

## What works today

| Piece | Status |
|---|---|
| Local text-to-speech (Piper, offline) | ✅ Works |
| Audio → 8 mouth shapes (Rhubarb) | ✅ Works |
| Rhubarb A–H → ReelMimic mouth names | ✅ Works |
| 2D anime-cel character engine | ✅ Works (ReelMimic) |
| Local voice + lip-sync track | ✅ Works |
| Skeletal 2D rig (rig-c, Spine 4.3) | ✅ Works — [demo](rig-demo/README.md) |
| Transparent rig frames + manifest | ✅ Works |
| Jaw track from Rhubarb cues | ✅ Works via `rigged-2d` |
| Three locked art directions | ✅ Works — cinematic anime, painterly storybook, graphic novel |
| Minecraft-style 3D (Three.js) | ✅ Works — [demo](minecraft-demo/README.md) |
| Prompt-only projects (no reference video) | ✅ Works — brief + style + length |
| Layout shot cards + composition gate | ✅ Works |
| Short-film fast lane (≤15 s) | ✅ Works — target 2–3 h for 10 s |
| OpenCode director (DeepSeek V4.1 Flash) | ✅ Works via local patch |
| Tagalog/Filipino support | ⚠️ Phonetic recognizer; needs a Filipino voice model |
| Multi-character dialogue scene | 🔜 Next |
| Full ReelMimic production integration | 🔜 Next |
| Web editor / SaaS product | 🔜 Next |

## OpenCode support

![ReelMimic with OpenCode](docs/assets/reelmimic-opencode.png)

ReelMimic upstream only lists Claude Code and Codex. This repo adds an
**OpenCode** director, so the app can run on a local OpenCode model such as
DeepSeek V4.1 Flash. Apply it with `scripts/bootstrap.ps1 -WithOpenCode`; see
[docs/opencode-adapter.md](docs/opencode-adapter.md).

Use the **API key** button in the composer to add any OpenAI-compatible
endpoint (DeepSeek, OpenAI, OpenRouter, vLLM, LM Studio). The key is stored in
`~/.reelmimic/secrets.json`, not in the project.

You can also set `OPENCODE_MODEL` directly to `deepseek/deepseek-v4-pro`
(better) or `deepseek/deepseek-flash` (faster/cheaper).

Project chat supports `/help`, `/status`, `/model`, and `/key`.

## Skeletal 2D characters

![Rigby walk contact sheet](rig-demo/contact.png)

The `rig-demo/` folder is a runnable **rig-c** character: one painting split into
parts, a rig spec, a motion spec, and a verified build. It renders a transparent
walk cycle and a frame manifest:

```powershell
cd rig-demo\walk
.\build.ps1
```

The ReelMimic patch adds a `rigged-2d` engine, a project-scoped `/api/rig` bridge,
and a `RIG.draw()` helper so an anime-cel shot can composite the character
instead of redrawing it. Read [docs/rig-c.md](docs/rig-c.md) for the pipeline,
requirements, and the Spine licensing boundary.

Motion-graphics skills are vendored too; [docs/skills.md](docs/skills.md) lists
every pack, its licence, and what it is used for.

## Art direction

The reference video still drives **motion, camera, cutting and pacing**. It no
longer decides the drawing language. The composer offers three locked looks:

- **Cinematic anime cel** — 6.5–7.5 heads, two shadow tones + rim light, painted
  backgrounds, film lenses.
- **Painterly storybook** — p5.brush watercolour/gouache, paper grain, soft depth.
- **Graphic novel / poster** — four-colour palette, heavy ink, halftone, poster
  framing.
- **Minecraft 3D** — original blocky characters, pixel/block materials, hard
  shadows, warm key light and bokeh, rendered with Three.js through HyperFrames.

Each preset ships a style bible, a layout-card contract, and a finish pass. The
style turn writes `style/STYLE_BIBLE.md` and `layout/shotcards.json`; every later
agent must follow them. See [docs/ART-PIPELINE.md](docs/ART-PIPELINE.md) for the
GPU art pipeline (See-through, Krita AI, ComfyUI, IP-Adapter, IC-Light) and the
licensing boundaries.

## Why this stack

- **ReelMimic** is the only open-source project we found that renders real 2D
  animation frames with rigged characters that can walk, run, gesture, and talk.
  It is MIT-licensed and already has a full agent pipeline (analysis → plan →
  production → review).
- **Piper** gives us a local, permissively licensed voice with no API key.
- **Rhubarb Lip Sync** turns the voice into concrete mouth shapes for 2D
  characters.
- **Toonflow** is included as a reference only: it is a strong script-to-AI-video
  platform, but its output is AI video/motion comic, not frame-by-frame 2D.

## Repository layout

```text
QUICKSTART.md                  the short version: build the rig demo in five minutes
voice/
  tts_lipsync.py               Piper + Rhubarb CLI (generic; no sample character)
  mouth_map.py                 Rhubarb A–H → a/i/u/e/o/n
  README.md                    how to generate a voice line and mouth track
docs/
  architecture.md              how the pipeline fits together
  rig-c.md                     skeletal 2D characters with rig-c
  ART-PIPELINE.md              art directions, GPU plates, layout
  FAST-LANE.md                 why a 10 s film took 13 h and what changed
  minecraft-3d.md               blocky 3D style, repos, render
  prompt-only.md                brief + style + length, no reference
  skills.md                    vendored skills, licences, compatibility
  setup.md                     install and run
  roadmap.md                   what to build next
  licensing.md                 rights, licenses, and client-work notes
  opencode-adapter.md          run ReelMimic with DeepSeek via OpenCode
  comparison.md                ReelMimic vs Toonflow vs HyperFrames/OpenMotion
  faq.md                       common questions
patches/
  reelmimic-opencode-agent.patch
  reelmimic-rig-c.patch         rig-c bridge, engine, prompts, docs
  reelmimic-art-direction.patch locked presets, layout cards, finish
  reelmimic-plan-prompt.patch   prompt-only plan prompt, skip optional style frames
  reelmimic-web-polish.patch    crash boundary, mobile layout, footer, a11y, English review, Turbo lane
rig-demo/                       runnable rig-c walk (MIT art)
minecraft-demo/                 original blocky 3D demo + 4 s clip
skills/                         vendored agent skills with upstream licences
scripts/
  bootstrap.ps1                clone upstreams + download voice tools/models
  rig_sheet.py                 cut transparent PNG frames from rig-c sheets
  art_check.py                 smoke-test ComfyUI + See-through on a GPU box
third_party/                   redistributable license texts
```

## Why the repo is small

The repo contains only our code, docs, and the rendered demo. The other ~1 GB
is third-party and machine-generated:

- upstream source clones (ReelMimic, Toonflow, Piper, Rhubarb)
- downloaded binaries and voice models
- `node_modules`
- rendered frames and caches

Committing those would make every clone slow, duplicate upstream licenses, and
put machine-specific binaries into Git. `scripts/bootstrap.ps1` fetches the
exact upstream versions, so a collaborator gets the same working setup with two
commands.

## Quick start

### 1. Bootstrap the upstream tools

```powershell
powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1 -WithOpenCode
```

This clones ReelMimic and optionally Toonflow, applies the OpenCode director
patch, then downloads the Piper and Rhubarb Windows binaries and the English
voice model. It does not install
ReelMimic's Python/npm dependencies; do that with ReelMimic's `install.bat`.

### Collaborator setup (fresh clone)

```powershell
git clone https://github.com/Lianhahaha/Flick.git
cd Flick
powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1 -WithOpenCode
cd reelmimic
install.bat
```

That gives the same setup as this machine: ReelMimic, the OpenCode director
patch, Piper, Rhubarb, and the voice model. See
[`docs/opencode-adapter.md`](docs/opencode-adapter.md) for the DeepSeek
configuration.

### 2. Build the skeletal rig demo

```powershell
cd rig-demo\walk
.\build.ps1
```

### 3. Generate a voice line

```powershell
cd voice
python tts_lipsync.py "This is a new line." --out out/line1
```

For Tagalog/Filipino:

```powershell
python tts_lipsync.py "Kumusta! Ako si..." --out out/line1 --phonetic
```

## Render specs

| Property | Value |
|---|---|
| Resolution | 1920×1080 |
| Frame rate | 24 fps (character animation on twos) |
| Rig demo | 4 s, H.264, no audio |
| Voice pipeline | Piper `en_US-lessac-medium` + Rhubarb 1.14.0 |
| Engine | ReelMimic anime-cel + rig-c |

## Upstream projects

- [edenfunf/reelmimic](https://github.com/edenfunf/reelmimic) — MIT
- [rhasspy/piper](https://github.com/rhasspy/piper) — MIT
- [DanielSWolf/rhubarb-lip-sync](https://github.com/DanielSWolf/rhubarb-lip-sync) — MIT
- [HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app) — MIT (reference only)

Upstream repos, binaries, and models are **not** committed here. `scripts/bootstrap.ps1`
fetches them. See [NOTICE.md](NOTICE.md) and [third_party/](third_party/).

## Status and limits

This is a prototype, not a finished animation studio. It proves the hard part:
a 2D character can walk, talk, and speak with synchronized mouth shapes. It does
not yet have a screenplay schema, multi-character dialogue, a timeline editor,
or ReelMimic's full production/review loop wired to the voice track.

See [docs/roadmap.md](docs/roadmap.md) for the next milestones.

## Documentation

- [Quickstart](QUICKSTART.md)
- [Architecture](docs/architecture.md)
- [Setup](docs/setup.md)
- [OpenCode adapter](docs/opencode-adapter.md)
- [Comparison](docs/comparison.md)
- [FAQ](docs/faq.md)
- [Roadmap](docs/roadmap.md)
- [Licensing](docs/licensing.md)
- [Changelog](CHANGELOG.md)

## Contributing

Small, tested changes are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and
run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/check.ps1
```

If you are changing the ReelMimic app, also run its checks:

```powershell
cd reelmimic/app
npm run check
```

## Security

Do not report vulnerabilities in a public issue. See [SECURITY.md](SECURITY.md).

## Citation

If you use Flick in a write-up, cite it via [CITATION.cff](CITATION.cff).

## License

MIT for Flick's own code. Third-party components keep their own licenses; see
[NOTICE.md](NOTICE.md) and [docs/licensing.md](docs/licensing.md).
