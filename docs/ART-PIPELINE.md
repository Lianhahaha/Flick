# Art pipeline: from childlike vectors to a directed look

The reference-video analyser answers **how the film moves** — pacing, camera,
cutting, colour rhythm. It should not answer **how the film is drawn**. Letting
an agent infer a drawing language from a reference is how every project drifts
back to flat shapes and uniform outlines.

Flick now separates the two:

```text
reference video ──► analyze.py ──► motion, camera, cutting, palette ratios
                                           │
user chooses an art direction ─────────────┼──► style/STYLE_BIBLE.md (hard lock)
                                           ▼
layout/shotcards.json ──► plan.json ──► anime-cel / painted-animation
                                           │
                                           ▼
                               finish pass + compositing
```

## The three shipped directions

| Preset | Engine | Look |
|---|---|---|
| `cinematic-anime` | `anime-cel` | 6.5–7.5 heads, 2 shadow tones + rim, painted backgrounds, film lenses |
| `painterly-storybook` | `painted-animation` | p5.brush watercolour/gouache, paper grain, soft depth |
| `graphic-novel` | `anime-cel` | 4-colour palette, heavy ink, halftone, poster framing |

`auto` keeps the old reference-routed behaviour for comparison.

Each preset has a bible in
`.claude/skills/video-clone/styles/presets/`. The style turn copies it to
`style/STYLE_BIBLE.md`; the plan and every builder must follow it.

![Same frame with each finish pass](assets/art-looks.jpg)

*The same drawing with each finish. The filter changes cohesion, not the drawing:
the real upgrade is replacing the character and background plates. The painterly
preset routes to the painted-animation engine, not this anime-cel grain pass.*

## What code can fix without a GPU

- **Layout**: `layout/shotcards.json` forces lens, angle, subject size, headroom,
  horizon and foreground/midground/background before a frame is drawn.
- **Finish**: `anime-cel/src/finish.js` adds split-tone, grain, paper and halftone;
  `PROJECT.look` selects it.
- **Palette and line rules**: pinned in the style bible, not improvised per shot.
- **Review**: the existing frame/strip review gates now compare against the bible.

These are real improvements, but they cannot invent a better character drawing.

## The GPU pipeline (for your friend's machine)

Use this to generate **art plates**, not final frames. The animation still goes
through rig-c and ReelMimic.

### 1. ComfyUI

- Repo: <https://github.com/Comfy-Org/ComfyUI> (GPL-3.0)
- Windows portable build is the least painful.
- Start it with `--listen 127.0.0.1 --port 8188`.

### 2. Krita + Krita AI Diffusion

- Krita: <https://github.com/KDE/krita> (GPL-3.0)
- Plugin: <https://github.com/Acly/krita-ai-diffusion> (GPL-3.0)
- Point the plugin at the ComfyUI server.
- Use it for paint-over, inpainting, and layered character sheets.

### 3. See-through (painting → layers)

- Repo: <https://github.com/shitagaki-lab/see-through> (Apache-2.0)
- Turns one character painting into hair/face/eyes/clothes layers.
- Those layers become rig-c parts. It wants a GPU; the project also has a web demo.

### 4. IP-Adapter + IC-Light (consistency and light)

- IP-Adapter: <https://github.com/tencent-ailab/IP-Adapter> (Apache-2.0)
- IC-Light: <https://github.com/lllyasviel/IC-Light> (Apache-2.0)
- Install through ComfyUI Manager custom nodes.
- IP-Adapter keeps a character/style consistent across sheets; IC-Light relights
  a character plate to match a background.

### 5. Layout and compositing (optional)

- OpenToonz: <https://github.com/opentoonz/opentoonz> (BSD-3) — 2D layout and
  scene planning.
- Natron: <https://github.com/NatronGitHub/Natron> (GPL-2.0) — haze, grade,
  grain, light wrap.
- These are desktop tools, not server dependencies.

## Model licensing

The repos are open source; **the model weights are a separate licence**. Many
anime checkpoints restrict commercial output or forbid redistribution. Before
client work:

- record the checkpoint name, version, hash and licence in `assets/ASSETS.md`;
- prefer a model whose licence explicitly allows commercial use;
- do not commit weights to the repo;
- keep the prompts and seed so a shot can be reproduced.

## Prompt skeletons

Use the style bible as the source of truth; these are only the skeleton.

**Character sheet** (one hero character, transparent or flat backdrop):

```text
full-body character turnaround sheet, front / three-quarter / profile,
neutral A-pose, <age and build>, <6.5–7.5 heads for cinematic>, <hair>,
<costume>, <palette from the bible>, clean silhouette, consistent face,
orthographic character design sheet, high resolution, no text
```

**Background plate** (no characters):

```text
empty <location> background plate, <time of day>, <weather>, <lens and height>,
foreground <object>, midground <staging area>, background <depth layer>,
<palette from the bible>, atmospheric perspective, <texture>, no people, no text
```

**Negative prompt**:

```text
chibi, oversized head, dot eyes, tube limbs, uniform thick outline,
flat single shadow, oversaturated plastic colors, centered passport photo,
text, watermark, extra fingers, fused limbs, inconsistent costume
```

Generate the character sheet at the largest resolution the GPU allows, then
downscale the plates the rig uses. Do not generate the final shot as one image:
the rig needs separate, clean parts.

## Smoke test

Before a full run, follow [GPU-TESTING.md](GPU-TESTING.md). It records the
machine, generates one character sheet and two plates, and tests all three
presets on the same brief.

On the GPU machine:

```powershell
python scripts/art_check.py --comfy http://127.0.0.1:8188 --see-through C:\tools\see-through
```

It checks the ComfyUI API, common nodes and the See-through checkout. A missing
node is reported by name; it does not install anything.

## Recommended production order

1. Choose a preset in the composer.
2. Generate **one** hero character sheet and **two** background plates with the
   style bible prompts.
3. Split the character with See-through; rig it with rig-c.
4. Paint or generate backgrounds at final resolution; keep foreground/midground/
   background separate.
5. Build `layout/shotcards.json`; map every shot to a card.
6. Animate; composite; run the finish pass; review against the bible and the
   reference's motion.

Do not generate every shot as an AI image. That gives you inconsistent frames and
no reusable rig. Generate the **art plates**, then animate them.
