# Licensing and client-work notes

## This repo

Flick's own code is MIT. You can use it commercially, modify it, and redistribute
it, provided you keep the copyright notice.

## Third-party code and assets

| Component | License | Notes |
|---|---|---|
| ReelMimic anime-cel engine/template | MIT | Keep the ReelMimic notice |
| rig-c core, skills, and gallery art | MIT | Keep `third_party/rig-c-LICENSE.md`; see the Spine note below |
| LottieFiles / iart / claude-motion / GSAP skills | MIT | Skill text only; GSAP's library has its own licence |
| `render.mjs` (ClaudeAnimationBase / painted-animation) | MIT | Keep `LICENSE-render.mjs.txt` |
| Piper | MIT | Keep the Piper license |
| Rhubarb Lip Sync | MIT | Keep the Rhubarb license |
| Toonflow | MIT | Reference only; not vendored here |

License texts are in [`third_party/`](../third_party/).

## Skeletal rigs (rig-c)

- rig-c's compiler, its skills and its gallery art are MIT. The `rig-demo/` walk
  is built from that gallery art, not from a scraped character.
- The compiler emits **Spine 4.3 skeleton data**. If you open or play that data
  with **Spine's official editor or runtime**, Esoteric Software's licence
  applies. For client work, either:
  - play the rendered PNG frames (this repo's default), or
  - use `@rig-c/play`, which links nothing from Esoteric Software, or
  - budget the Spine licence.
- `rig-c/getting-started` example art is **CC BY-NC 4.0**. It is not included
  here and must not be used in commercial work.
- The GSAP **skills** are MIT, but the GSAP **library** has its own licence.
  Shipping GSAP in a product is a separate decision from copying the skill text.
- The GPU art tools documented in [ART-PIPELINE.md](ART-PIPELINE.md) are not
  bundled. ComfyUI and Krita AI Diffusion are GPL-3.0, See-through, IP-Adapter
  and IC-Light are Apache-2.0, OpenToonz is BSD-3, Natron is GPL-2.0. Model
  weights have separate licences; record them in `art/manifest.json`.

## Voice models

The Piper **code** is MIT. The **voice model** has its own terms. The included
`en_US-lessac-medium` model is not committed to this repo; `scripts/bootstrap.ps1`
downloads it. Check the model card before commercial use.

For client work, use a voice you have rights to:

- a licensed API voice (ElevenLabs, Azure, Google)
- a voice model with a commercial-use license
- the client's own recorded voice

## Reference videos and style

- Use a reference video to study pacing, framing, transitions, and camera moves.
- Do not reuse its footage, characters, logos, or music.
- Do not promise an exact copy of a living artist's signature style.
- Get the client's written approval for the style direction.

## Music, fonts, and stock assets

- Music must be supplied by the client or licensed.
- Fonts need a web/embedding license for commercial output.
- Stock images/SFX need a license record. ReelMimic's asset fetcher writes
  `ASSETS.md` for this reason.

## Client checklist

- [ ] Who owns the generated video and project files?
- [ ] Which voice model/service is allowed?
- [ ] Which reference video/style is allowed?
- [ ] Which music/fonts/assets are licensed?
- [ ] If a rig is used, is it rendered PNG (MIT path) or Spine runtime/editor (Spine licence)?
- [ ] Is the output for social, broadcast, or internal use?
- [ ] Does the client need indemnification? If so, use licensed APIs/models
      with clear commercial terms, not research-only weights.
