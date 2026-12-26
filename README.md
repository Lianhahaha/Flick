<p align="center"><img src="docs/assets/logo.svg" width="420" alt="Flick"></p>

# Flick

**An agent that turns a brief into a finished animated short: story, acting, voices, music, picture.**

[![CI](https://github.com/Lianhahaha/Flick/actions/workflows/ci.yml/badge.svg)](https://github.com/Lianhahaha/Flick/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-7A6BFF)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Lianhahaha/Flick?label=release)](https://github.com/Lianhahaha/Flick/releases/latest)
![Python](https://img.shields.io/badge/python-3.10%2B-3776AB)
![Node](https://img.shields.io/badge/node-22%2B-339933)

[![Night Shift: the monster under the bed, the thing in the wardrobe, and the hand he never touched](docs/assets/night-shift.jpg)](films/night-shift/night-shift.mp4)

**[Watch "Night Shift"](films/night-shift/night-shift.mp4)** (69 s, vertical, sound on). The monster under Maya's bed has
spent her whole childhood protecting her from something worse, and is certain she never knew. Every frame, voice,
note and sound effect is generated on a laptop by the code in this repo. No stock assets, no video model.

```bash
python -m flick setup     # voice models, about 950 MB, once
python -m flick web       # open the studio in your browser and type an idea
```

## The studio in your browser

[![A finished film in the studio, with its shots underneath and its script beside it](docs/assets/web.jpg)](docs/web.md)

`python -m flick web` opens the studio at `http://127.0.0.1:4747`. Pip, a little clay actor, plays whatever the agent is doing:
typing the script, singing the voices, building the set, watching it back, painting the frames.

- **Type an idea, press Make film.** The script appears as it is written, then the frames, with the percent and minutes left.
- **Change it by talking,** or click a line in the script, rewrite it, pick a feeling and have it recorded again. That last one
  needs no model at all. Every change can be taken back.
- **Any agent, any model.** Claude Code, Codex or OpenCode, each with the models your account offers and how hard they think.
- **Your account or your key.** Sign in from Settings, or paste an API key, and choose which one pays.

It runs on your computer and only your computer can reach it. The agent behind the chat has no files and no shell: it can change
the film you are looking at and nothing else. [More about it](docs/web.md#what-the-agent-can-reach).

You can also hear every voice before you choose who tells the story, read and change the script before anything is
filmed, give your films the pace of a video you love, and copy a title, description and tags when it is done.

## The studio in a terminal

`python -m flick` opens a conversation, like a coding agent, except that it makes films. Type an idea and watch it being
written, recorded, staged and rendered. Then keep talking: *"make her sadder in shot two"*, *"why did you cut there?"*

- **Your own plan, your choice of model.** It runs on Claude Code, Codex or OpenCode, whichever is installed. `/model` lists
  the models your account offers, and then the effort levels that model takes (low, medium, high, xhigh, max).
- **It never goes quiet.** You see searches, edits and answers as they happen. Type ahead while it works; Ctrl-C stops it
  and `/resume` carries on.
- **A progress bar that means it.** 56% means 56% of the time has passed. It learns how long each step takes on your machine
  with your model, and every run ends by telling you how far off it was.
- **Formats.** `/format` picks story, explainer, facts, myth, history, comedy, horror, lesson or ad. Each has its own
  rules; the factual ones look their claims up and show the sources.
- **Connectors.** `/connect` lets the writer use an MCP server you have already set up in your agent.
- **Nothing is lost.** Every change is checked before it is kept, and `/undo` takes it back.

## How it works

```text
         +-> record the voices --------------------+
write -> |                                         +-> look again -> render
         +-> stage the film -> look at the frames -+
```

Measured on a laptop (Ryzen 7 4800H, RTX 3050) with Claude Opus, one run each: a 24-second story at `--pace fast` took
**4m 05s**, and a 33-second researched explainer at `balanced` took **8m 20s**. The percentage was off by 3 to 4 points on
average, and the time left by 12 to 15% of the run, with little or no history to learn from.

- **World stories, by default.** Somebody who lives there tells us, calmly and plainly, about a place with one impossible rule: how people live with it, what
  happened last night, and what the rule is really for. One line, one picture, a cut about every two seconds, captions one word at a time.
  [How they are told](flick/guides/tale.md). The other nine formats are a `--format` away.
- **Climbs, for bigger stories.** Somebody underrated has a plan, the plan fails one counted step at a time, people joke and haggle out loud in
  between, and the ending leaves a door open. "Make the next part" goes through it, with the same people, places and voices.
  What such films have in common, for the writer and for the director: [Better films](flick/guides/better-films.md). How a script gets a person into it: [Not bland](flick/guides/lively.md).
- **Things you can read at a glance.** Prices, health bars, counts, sounds in big letters and marks beside a face, all drawn on the word that needs them;
  rings and columns of light for powers.
- **A toy world as big as the story.** Block figures with printed cartoon faces that go from nothing to panic in a frame, whole towns that light up at
  night, islands, deserts and halls, crowds of a hundred, and landmarks built from parts for one film only. [What the stage can build](flick/guides/worlds.md).
- **A writers' room, not one draft.** Before a line is written, three ideas are pitched, each with a situation that goes wrong by itself, people who want
  opposite things, true details worth repeating, a game for the viewer, and jokes that are planted to come back. Code checks that nothing is missing.
  Then the script is written, and read aloud to three strangers: an expert, a bored teenager and a comedy writer. [The writing guide](flick/guides/writing.md).
- **People, not slogans.** Code, not a model's opinion, counts what makes a script sound written by a machine: chopped-up sentences, "it's not X, it's Y",
  characters who only agree, studies quoted out loud, nothing that comes back. Those lines are written again, whichever model wrote them.
- **Fun by default, yours if you say so.** Films are playful, knowledgeable and let the viewer join in, unless the brief asks for something else.
  Bring your own script and every word is kept: code puts your lines back exactly, in your order. [How](docs/web.md#your-own-script).
- **Acted, not read.** Thirty-five emotions, each with its own reference performance in the character's voice. A growing set of voices is designed
  as people from a written description, each with five moods; nobody real is copied. Every line is
  transcribed and scored for wrong words, flat pitch and croaking, and read again until a take is good. All voices are synthetic.
- **The performance is the clock.** Picture, lip-sync, captions, music and effects are cut to the recorded voices, so
  nothing drifts when a line changes.
- **Music that knows the story.** Scored to each shot's mood from one recurring theme. Synthesised, so nothing to license.
- **Real characters.** Clay-like bodies that deform, fur, wet eyes that act, hands that hold. Depth of field, bloom,
  motion blur in `--look storybook3d`. `--look blocks3d` builds everything from square blocks, with drawn faces; `--look cel2d` gives flat colour and ink lines.
- **A stage that is ready.** Actors, sets, props, lights, cameras and motion graphics exist already. The director gives orders to
  them in a short plan that is checked before a frame is drawn. [The blocking guide](flick/guides/blocking.md).
- **It looks at its own work.** The director sees contact sheets of its film and corrects them. A fresh viewer who has never read the script
  says what they understood. Changes that leave more broken pictures than before are thrown away.

## Commands

| Command | What it does |
|---|---|
| `python -m flick web` | The studio in your browser. `--port`, `--no-open` |
| `python -m flick` | The studio in a terminal: talk, choose models, change films |
| `python -m flick make "brief"` | One film without the conversation. `--format`, `--seconds`, `--aspect`, `--look`, `--pace fast\|balanced\|best`, `--agent`, `--model`, `--effort`, `--voice`, `--connect`, and `--after <film>` for the next part of a story |
| `python -m flick study <links or files>` | Measure videos that work: first words, words a minute, picture length, camera moves. `--use` gives your films their pace, `--forget` stops that |
| `python -m flick make --script my.txt "deadpan, at a bus stop"` | Film your own script, word for word |
| `python -m flick models` | The models your plan offers, and their effort levels |
| `python -m flick make --resume <film>` | Continue a film that stopped |
| `python -m flick lint <film>` | Check a screenplay's structure and story |
| `python -m flick voice <film>` | Record voices, cut the timeline, mix and master the sound |
| `python -m flick stills <film> [--at 1,4.2]` | Contact sheet of any moments |
| `python -m flick render <film> [--draft]` | Render the MP4 |
| `python -m flick preview <film>` | Open frames in a browser |
| `python -m flick doctor` | What is installed and what is missing |

**You need** Python 3.10+, Node.js 22+, FFmpeg, espeak-ng, Chrome or Chromium, `pip install -r requirements.txt`, and
[Claude Code](https://claude.com/claude-code), OpenCode or Codex for the agent. Codex support follows its published protocol but has
not been run against a live Codex yet. A GPU is strongly recommended. Rhubarb is optional
and improves lip-sync. Developed on Linux; macOS and Windows should work but are not tested yet.

A film is a folder: `screenplay.json` (the story), `staging.json` (the direction) and `scene.js` (only for what the stage cannot do). Edit either by
hand and re-run one command. [`films/night-shift/`](films/night-shift/) is staged entirely in code.

---

# The ReelMimic toolchain

Everything below is Flick's earlier path, which still works: patches that extend
[ReelMimic](https://github.com/edenfunf/reelmimic) to recreate the motion of a reference video. The film engine above
does not need it.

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
flick/                         the film engine and agent (python -m flick)
films/night-shift/             the showcase film: screenplay, cast, room, direction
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

- English only. Emotional Filipino voices need a different voice model.
- `make` is only as good as the model behind it, and staging a film takes it a while. Read the screenplay before you
  let it stage: `films/<name>/screenplay.json` is plain JSON, and a better story is the cheapest upgrade there is.
- There is no timeline editor.

See [docs/roadmap.md](docs/roadmap.md) for what is next.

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
