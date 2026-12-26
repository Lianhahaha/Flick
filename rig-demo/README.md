# rig-demo — a runnable rig-c character

A minimal, licence-clean 2D character rig that builds with the same toolchain
Flick uses for skeletal animation. The character is **Rigby**, drawn for the
rig-c gallery and covered by rig-c's MIT licence.

![Rigby walk contact sheet](contact.png)

[Watch the 4-second composited clip](rig-walk.mp4) — two instances of the same
rig walking over a street set from [ReelMimic](https://github.com/edenfunf/reelmimic) (MIT).

## What it proves

- `rigc build` compiles the rig spec and motion spec into Spine 4.3 data.
- `rigc render` samples the walk at 12 fps and writes a contact sheet.
- `--sheet --hide plate` writes a transparent sprite page.
- `scripts/rig_sheet.py` cuts that page back into transparent PNG frames and a
  manifest that shot code can read.

Verified on Windows with Bun 1.4.5 and `@rig-c/core` 3.11.0.

## Build it

```powershell
cd rig-demo\walk
.\build.ps1
```

```bash
cd rig-demo/walk
./build.sh
```

The first run downloads `@rig-c/core` through Bun. Outputs:

```text
build/                  skeleton.json, skeleton.atlas, skeleton.model.json
render/walk/            f0000.png … f0011.png, contact.png, sheet.png
frames/walk/            transparent f0000.png … f0011.png
frames/manifest.json    fps, size, pivot, frame list
```

## Use the frames in a shot

```js
const rig = await (await fetch('frames/manifest.json')).json();
const walk = rig.sets.walk;
const img = new Image();
img.src = `frames/${walk.frames[Math.floor(t * walk.fps) % walk.count]}`;
ctx.drawImage(img, x - walk.anchor.x * w, y - walk.anchor.y * h, w, h);
```

`anchor` is the rig's world origin in normalized frame coordinates. Use it to
plant the feet on the ground line instead of guessing.

## Licensing

- rig-c code and its gallery art: MIT. See `LICENSE` and
  `../third_party/rig-c-NOTICE.md`.
- The output is Spine 4.3 skeleton data. Playing it with Spine's official
  runtime or editor is governed by Esoteric Software's licence. Play it with
  `@rig-c/play` or rendered PNG frames to stay on the MIT path.
