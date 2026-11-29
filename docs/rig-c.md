# rig-c: verified 2D character rigs

`rig-c` is a rig compiler for AI-authored 2D characters. It takes a rig spec, a
motion spec and one PNG per body part, runs named assertions, and writes Spine
4.3 skeleton data **only if every check passes**. Flick uses it for characters
that must walk, turn, gesture or talk consistently across shots.

- Upstream: <https://github.com/rig-c/core>
- Code and gallery art: MIT (`third_party/rig-c-LICENSE.md`)
- Runtime: Bun 1.4+
- Output: `skeleton.json`, `skeleton.atlas`, `skeleton.model.json`

![Rigby frames composited into an anime-cel street shot](assets/rig-c-scene.jpg)

*Two instances of the same rig-c walk, composited by `RIG.draw` over ReelMimic's
anime-cel street set. This is an actual rendered still, not a mockup.*

[Watch the 4-second clip](../rig-demo/rig-walk.mp4) · [Build the rig](../rig-demo/README.md)

## Why it is here

ReelMimic's anime-cel engine draws characters in code. That is excellent for a
single shot, but a walk cycle or a dialogue scene needs one body that stays
consistent. rig-c provides the skeleton and the verified output; Flick provides
the compositing path.

```text
layered parts + rig.json + motion.json
        │  bun x @rig-c/core build
        ▼
skeleton.json + skeleton.atlas + skeleton.model.json
        │  bun x @rig-c/core render --sheet --hide plate
        ▼
transparent sprite page
        │  python scripts/rig_sheet.py
        ▼
frames/<anim>/f0000.png + manifest.json
        │  RIG.draw(ctx, 'walk', t, x, groundY, scale)
        ▼
anime-cel shot → MP4
```

## Run the demo

```powershell
cd rig-demo\walk
.\build.ps1
```

The demo builds Rigby (rig-c's MIT gallery character), renders a 12-frame walk,
cuts transparent frames, and writes `frames/manifest.json`. See
[`rig-demo/README.md`](../rig-demo/README.md).

## Requirements

| Tool | Why |
|---|---|
| Bun 1.4+ | `@rig-c/core` is a Bun program. |
| Python 3.10+ with Pillow | Cuts the transparent sprite sheet into frames. |
| FFmpeg | Encodes the final video. |

The ReelMimic app checks Bun and Python at `GET /api/rig`. A project can run the
whole chain with `POST /api/projects/<id>/rig` and
`{ "action": "pipeline", "fps": 24, "hide": ["plate"] }`.

## Talking

Rhubarb's mouth cues map to a jaw rotation track:

```bash
node .claude/skills/rigged-2d/scripts/mouth_motion.mjs \
  mouth.json build/rig/motion.json --bone jaw --max 12
```

The rig must declare a `jaw` bone. A medium close-up reads at 8–14°; a wide shot
should cut to a close-up rather than over-open the jaw.

## Licensing boundary

- rig-c code and its gallery art are MIT.
- The compiled skeleton is Spine 4.3 data. **Spine's official runtime and editor
  have their own licence.** Rendered PNG frames and `@rig-c/play` avoid it.
- `rig-c/getting-started` sample art is **CC BY-NC 4.0** and is not included
  here. Do not use it in client work.
- The walk demo uses rig-c's MIT gallery art.

## What is not solved

- rig-c does not draw or generate art. Parts come from the user, an image model,
  or `@rig-c/parts` (See-through layers), which is not bundled.
- The current bridge renders PNG frames. A live `@rig-c/play` browser path is
  possible but not wired into ReelMimic's shot renderer yet.
- 3D character animation is still a separate Blender track; none of these tools
  cover it.
