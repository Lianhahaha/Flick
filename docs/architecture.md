# Architecture

How the film engine works is in the [README](../README.md) and in its guides (`flick/guides/`). This page is about the two older 2D tools
next to it: a voice line with mouth shapes, and a skeleton that walks.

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
     ├── voice/mouth_map.py ──────► a / i / u / e / o / n   (code-drawn mouths)
     └── scripts/mouth_motion.mjs ► jaw rotation track      (rig-c skeleton)
```

The cue consumer is the only project-specific part. The voice tools are
agent-agnostic and run offline.

## Skeletal characters

```text
layered art + rig.json + motion.json
     │
     ▼
rigc build ──► rigc render ──► sprite page ──► scripts/rig_sheet.py ──► transparent frames + manifest
```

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

### 4. rig-c

Builds a checked Spine 4.3 skeleton from layered parts and renders transparent frames. See [`rig-c.md`](rig-c.md).

## Limits

- No bundled sample character beyond the walk demo; bring your own art.
- The English Piper voice is serviceable, not studio quality. The film engine has its own voices.
- Rhubarb's phonetic mode is approximate for non-English languages.
