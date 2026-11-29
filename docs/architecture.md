# Architecture

Flick is two pipelines that share one production system.

## Voice and lip-sync

```text
script / line
     │
     ▼
Piper TTS ──────────────► voice.wav
     │
     ▼
Rhubarb Lip Sync ───────► mouth.json  (A–H cues)
     │
     ├── mouth_map.py ──► a / i / u / e / o / n   (code-drawn mouths)
     └── mouth_motion.mjs ─► jaw rotation track   (rig-c skeleton)
```

The cue consumer is the only project-specific part. The voice tools are
agent-agnostic and run offline.

## Character animation

```text
art plates / code-drawn cast
     │
     ├── anime-cel scene ──► render.mjs ──► frames ──► FFmpeg ──► MP4
     └── rig-c skeleton ──► rigc build ──► rigc render ──► transparent frames
                                                    │
                                                    ▼
                                      anime-cel scene + RIG.draw ──► MP4
```

Both paths use ReelMimic's deterministic frame contract: a frame depends only on
time, so shots render in parallel and review out of order.

## Components

### 1. Piper TTS

- Local, offline neural TTS.
- The voice model is a separate `.onnx` + `.json` pair, downloaded by
  `scripts/bootstrap.ps1`; it is not committed.
- `voice/tts_lipsync.py` wraps Piper and Rhubarb.

### 2. Rhubarb Lip Sync

- Analyzes the WAV and outputs `A B C D E F G H X`.
- `pocketSphinx` is best for English; `phonetic` works for other languages at
  some cost in precision.
- Output is `{ start, end, value }` cues.

### 3. Cue consumers

`voice/mouth_map.py` maps Rhubarb to the code-drawn mouth names:

| Rhubarb | Mouth |
|---|---|
| X, A | `n` (closed) |
| B, D, H | `a` |
| C | `e` |
| E | `o` |
| F | `u` |
| G | `i` |

For rig-c, `mouth_motion.mjs` turns the same cues into a `jaw` rotation track.

### 4. Anime-cel

The code-drawn engine provides character rigs, walk/run cycles, gestures, props,
painted sets, camera moves, impact frames, subtitles and a deterministic
`renderAt(t)` contract. The built-in cast is a starting point, not a required
look.

### 5. rig-c

`rigged-2d` builds a verified Spine 4.3 skeleton from layered parts, renders
transparent frames, and exposes `RIG.draw()` inside an anime-cel scene. See
[`rig-c.md`](rig-c.md).

### 6. Art direction and layout

The reference video drives motion, camera, cutting and pacing. The drawing
language comes from a locked preset: cinematic anime cel, painterly storybook, or
graphic novel. Each writes `style/STYLE_BIBLE.md` and `layout/shotcards.json`
before the plan. See [`ART-PIPELINE.md`](ART-PIPELINE.md).

## Agent layer

The full ReelMimic app sends prompts to Claude Code, Codex, or OpenCode; the
agent writes files following `CONTRACT.md`. Upstream supports Claude Code and
Codex. This repo adds OpenCode through a patch, so a local model can act as the
director. The voice and rig tools do not need an agent.

## Integration points

1. **Screenplay schema** — scenes, beats, dialogue, character IDs, emotions,
   voice IDs.
2. **Voice casting** — one TTS voice per character; one WAV per line; a manifest.
3. **Mouth tracks** — Rhubarb per line, mapped to the engine or a jaw track.
4. **Shot assembly** — ReelMimic builds shots; the voice track is another input.
5. **Review** — lip-sync, character consistency, layout and style-bible checks.

## Current limits

- No bundled sample character; bring your own art or generate plates.
- No multi-character conversation schema yet.
- No visual timeline editor.
- The English Piper voice is serviceable, not studio quality.
- Rhubarb's phonetic mode is approximate for non-English languages.
- 3D character animation is a separate Blender track.
