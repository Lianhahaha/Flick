# Voice pipeline

Piper TTS → WAV → Rhubarb Lip Sync → mouth cues → ReelMimic mouth names or a
rig-c jaw track.

No sample character is bundled. Generate a line from your own script.

## Generate a voice line + mouth track

```powershell
python tts_lipsync.py "Your line here" --out out/line1
```

Outputs:

- `out/line1.wav`
- `out/line1.json` — Rhubarb `mouthCues` (`{ start, end, value }`, A–H)

For Tagalog/Filipino:

```powershell
python tts_lipsync.py "Kumusta! Ako si..." --out out/line1 --phonetic
```

`--phonetic` uses Rhubarb's language-independent recognizer. It is less precise
than the English recognizer, but it works for other languages.

## Use the cues

**Anime-cel / code-drawn mouths:** map Rhubarb A–H with
[`mouth_map.py`](mouth_map.py) to `a/i/u/e/o/n`.

**rig-c skeleton:** turn the cues into a jaw rotation track:

```powershell
node .claude/skills/rigged-2d/scripts/mouth_motion.mjs `
  out/line1.json build/rig/motion.json --bone jaw --max 12
```

The rig must declare a `jaw` bone.

## Files

| Path | Purpose |
|---|---|
| `tts_lipsync.py` | Wraps Piper + Rhubarb |
| `mouth_map.py` | Rhubarb A–H → ReelMimic mouth names |

## License note

Piper and Rhubarb are MIT. The voice model has its own terms; see
[../docs/licensing.md](../docs/licensing.md).
