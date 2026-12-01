# Minecraft-style 3D demo

![Blocky character](still.jpg)

[Watch the 4-second clip](minecraft-3d.mp4).

An original blocky character rendered with **Three.js through HyperFrames** —
not a 2D filter, and not a Mojang asset. The character, palette and bokeh are
generated from code.

## Build

`composition.html` is a standalone HyperFrames composition:

```powershell
cd minecraft-demo
npx hyperframes@latest lint
npx hyperframes@latest render . --fps=24 --workers=2 -o minecraft-3d.mp4
```

The render above took about 31 seconds on this machine (software WebGL).

## Repos used / verified

| Repo | Licence | Role |
|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) | MIT | WebGL renderer |
| [skinview3d](https://github.com/bs-community/skinview3d) | MIT | Optional user-supplied skins |
| [prismarine-viewer](https://github.com/PrismarineJS/prismarine-viewer) | MIT | Optional voxel world backgrounds |
| [postprocessing](https://github.com/pmndrs/postprocessing) | Zlib | Optional bloom/DOF |

**Not used:** Mojang skins, textures, sounds or logos. This is an original
blocky art style, not an official Minecraft product.

## How it is built

- Cube head, rectangular body, block limbs, 4–8 hair blocks.
- Face built from flat blocks: white eyes, dark pupils, brows, nose, mouth.
- `MeshStandardMaterial`, warm key light, cool rim light, hard shadows.
- `FogExp2` + seeded bokeh spheres for depth.
- `renderAt(time)` is a pure function of time; HyperFrames sends `hf-seek`.
- `data-duration="4"` and `data-no-timeline` on the root.

See the ReelMimic skill at `.claude/skills/minecraft-3d/` after applying the
patch.
