# Quickstart

From the repo root:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1 -WithOpenCode -WithRig
```

That fetches ReelMimic, Piper, Rhubarb, the voice model, Bun, and the rig-c +
art-direction patches.

## 1. Build the skeletal rig demo

```powershell
cd rig-demo\walk
.\build.ps1
```

Output: a verified Spine 4.3 skeleton, transparent walk frames, and a frame
manifest. [Watch the 4-second composited clip](rig-demo/rig-walk.mp4).

## 2. Generate a voice line

```powershell
cd voice
python tts_lipsync.py "Your new line here" --out out/line1
```

Outputs `out/line1.wav` and `out/line1.json` (Rhubarb mouth cues).

Tagalog/Filipino:

```powershell
python tts_lipsync.py "Kumusta! Ako si..." --out out/line1 --phonetic
```

The included Piper voice is English; use a Filipino voice for natural Tagalog.

## 3. Choose an art direction

Start ReelMimic:

```powershell
cd reelmimic
start.bat
```

Open <http://localhost:4318>. In the composer, click **Art** and choose:

- Cinematic anime cel
- Painterly storybook
- Graphic novel / poster
- Auto from reference (old behaviour)

The choice is locked into `style/STYLE_BIBLE.md` and `layout/shotcards.json`
before the plan is written.

ReelMimic needs an agent runtime: Claude Code, Codex, or OpenCode (the patch in
this repo adds OpenCode). It uses your account's usage. A 30–60 s film takes
roughly 1–3.5 hours.

## 4. Toonflow reference

Toonflow is not vendored. Clone it if you want to compare script-to-video:

```powershell
git clone --depth 1 https://github.com/HBAI-Ltd/Toonflow-app.git toonflow
```

It is a script → storyboard → AI video/short-drama platform. It is not true
frame-by-frame 2D animation.
