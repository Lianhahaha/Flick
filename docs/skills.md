# Vendored agent skills

Flick ships the skill packs it actually uses, with their upstream licences, so a
fresh checkout can reproduce the production setup without cloning ten
repositories. They are ordinary agent skills: a folder with a `SKILL.md` and,
where needed, references and scripts.

## Character animation

| Skill | Upstream | Licence | Used for |
|---|---|---|---|
| `skills/rigc`, `rigc-face`, `rigc-ingest`, `rigc-motion`, `rigc-rigging` | [rig-c/core](https://github.com/rig-c/core) | MIT | Authoring, validating and rendering 2D skeletons. See [rig-c.md](rig-c.md). |
| `rigged-2d` (inside the ReelMimic patch; not in this `skills/` folder) | this repo | MIT | The ReelMimic engine that composites rig frames in an anime-cel shot. |

## Motion design and polish

| Skill | Upstream | Licence | Used for |
|---|---|---|---|
| `skills/motion-design` | [LottieFiles/motion-design-skill](https://github.com/LottieFiles/motion-design-skill) | MIT | Timing, easing, choreography, Disney principles adapted to UI. Engine-agnostic. |
| `skills/animation-principles` | [iart-ai/motion-design-skills](https://github.com/iart-ai/motion-design-skills) | MIT | The twelve principles, easing curves, graph-editor practice. |
| `skills/shot-composition` | iart-ai | MIT | Camera, grids, coverage. |
| `skills/logo-animation` | iart-ai | MIT | Logo build, reveal, morph. |
| `skills/color-motion` | iart-ai | MIT | Palettes, interpolation, colour management. |
| `skills/beat-sync-editing` | iart-ai | MIT | Cutting to music. |
| `skills/motion-art-direction` | iart-ai | MIT | Look development and direction. |
| `skills/gsap-core`, `gsap-timeline`, `gsap-plugins`, `gsap-utils` | [greensock/gsap-skills](https://github.com/greensock/gsap-skills) | MIT skills; GSAP library has its own licence | Timeline/easing skills for HyperFrames motion graphics. |
| `skills/review-loop` | [whaleyxbt/claude-motion](https://github.com/whaleyxbt/claude-motion) | MIT | Frame-by-frame review discipline. |
| `skills/sound-design` | whaleyxbt/claude-motion | MIT | Sound and impact design. |
| `skills/web-sims` | whaleyxbt/claude-motion | MIT | 60 fps browser simulations. |
| `skills/motion-design-toolkit` | whaleyxbt/claude-motion | MIT | A second, more numeric motion-design voice; complements LottieFiles. |

## Deliberately not vendored

| Repo | Why |
|---|---|
| Remotion / `remotion-dev/skills` | Source-available Remotion licence; company licensing for larger teams. |
| `t3knobox/klik-anim-skill-creation` | No licence file. |
| `nateherkai/herk-edit-kit` | NOASSERTION; brand assets excluded. |
| `Barty-Bart/motion-graphics` | NOASSERTION; terms unclear. |
| `haidrrrry/claude-remotion-skill` | Remotion licence still applies. |
| `pablomanjarres/motion-director` | Too new and unproven (0 stars at review). |

## Compatibility

- **ReelMimic / anime-cel / painted-animation**: all of the principles skills
  apply directly; `rigc*` and `rigged-2d` need Bun 1.4+ and Python + Pillow.
- **HyperFrames**: `motion-design`, `gsap-*`, `beat-sync-editing` and
  `shot-composition` fit its HTML/GSAP renderer.
- **GSAP licensing**: the skills are MIT, but shipping the GSAP library in a
  product is governed by GreenSock's own licence. Check it before client work.
- **Sound**: `sound-design` assumes FFmpeg; no extra service.

## Install into another checkout

```powershell
Copy-Item -Recurse skills\* <checkout>\.claude\skills\
```

The `rigc*` skills expect `bun` on PATH; `rigged-2d` expects the ReelMimic patch
in `patches/reelmimic-rig-art.diff` to be applied (the split patch series is
`reelmimic-rig-c.patch` + `reelmimic-art-direction.patch`).
