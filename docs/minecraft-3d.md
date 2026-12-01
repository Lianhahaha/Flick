# Minecraft-style 3D

This is a real 3D blocky lane, rendered with **Three.js through HyperFrames**.
It is not a pixel filter over 2D animation.

![Blocky character](assets/minecraft-3d.jpg)

## What the look needs

- Cube head, rectangular body, block limbs, 4–8 hair blocks.
- Flat block face: white eyes, dark pupils, thick brows, block nose and mouth.
- Pixel/block materials, 4–6 tones, hard 90° edges — no rounded low-poly.
- Warm key light, cool rim light, hard shadows, fog and bokeh.
- A real perspective camera, 30–38° FOV, character fills 60–90%.

## Repos

| Repo | Licence | Role |
|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) | MIT | WebGL renderer |
| [skinview3d](https://github.com/bs-community/skinview3d) | MIT | Optional user skins |
| [prismarine-viewer](https://github.com/PrismarineJS/prismarine-viewer) | MIT | Optional voxel worlds |
| [postprocessing](https://github.com/pmndrs/postprocessing) | Zlib | Optional bloom/DOF |
| [Blockbench](https://github.com/JannisX11/blockbench) | GPL-3.0 | Optional modeling |

**Mojang skins, textures, sounds and logos are not used.** The demo character is
original, generated from boxes and materials.

## Run the demo

```powershell
cd minecraft-demo
npx hyperframes@latest lint
npx hyperframes@latest render . --fps=24 --workers=2 -o minecraft-3d.mp4
```

The 4 s clip rendered in ~31 s on this machine with software WebGL.

## In ReelMimic

Choose **Minecraft 3D** in the composer's Art picker. The `minecraft-3d` style
routes to HyperFrames and the `minecraft-3d` skill; `data-duration` and
`data-no-timeline` are required on the composition root.
