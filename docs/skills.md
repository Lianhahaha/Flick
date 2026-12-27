# Vendored agent skills

Flick ships the skill packs it actually uses, with their upstream licences, so a
fresh checkout can reproduce the production setup without cloning ten
repositories. They are ordinary agent skills: a folder with a `SKILL.md` and,
where needed, references and scripts.

## Character animation

| Skill | Upstream | Licence | Used for |
|---|---|---|---|
| `skills/rigc`, `rigc-face`, `rigc-ingest`, `rigc-motion`, `rigc-rigging` | [rig-c/core](https://github.com/rig-c/core) | MIT | Authoring, validating and rendering 2D skeletons. See [rig-c.md](rig-c.md). |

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

## Directing and finishing shorts

| Skill | Upstream (commit) | Licence | Used for |
|---|---|---|---|
| `skills/shot-director` | [AustinZ21/cinematic-skills](https://github.com/AustinZ21/cinematic-skills) (`0e5b3fe`) | MIT | Planning and reviewing every shot. The core of `flick/guides/shots.md`. |
| `skills/camera-cinematography` | [arjun988/blender-skills](https://github.com/arjun988/blender-skills) (`7b6c2b1`) | MIT | Lenses, framing, moves. |
| `skills/lighting` | arjun988 | MIT | Three-point light, motivated light, night scenes with readable faces. |
| `skills/rendering` | arjun988 | MIT | Test frames before long renders, depth of field, colour management. |
| `skills/compositing` | arjun988 | MIT | Grade, glow, vignette. |
| `skills/qa-review` | arjun988 | MIT | Look at test frames, name defects by severity, ship or do not ship. |
| `skills/references` | arjun988 | MIT | Checklists that `rendering` and `qa-review` point to. Not a skill. |
| `skills/rea-video` | [JuneYaooo/rea-video](https://github.com/JuneYaooo/rea-video) (`80deb2b`) | Apache-2.0 | Taking a reference video apart, shot by shot. Needs its own command: `uv tool install "rea-video @ git+https://github.com/JuneYaooo/rea-video@80deb2b46c09242aa3bf20fcd2ba65beb84c0345"`. |

The five from arjun988 are written for Blender. Flick draws with three.js, so its agent does not follow them word for word: what holds for any
camera and any light is rewritten, in Flick's own words for sizes and moves, in `flick/guides/shots.md`, which the director reads before every film.
`python -m flick study` is Flick's own, smaller measure of a reference video and needs nothing extra.

## Scripts and camera angles

| Skill | Upstream (commit) | Licence | Used for |
|---|---|---|---|
| `skills/standup-comedy` | [kioup2008/standup-comedy-skill](https://github.com/kioup2008/standup-comedy-skill) (`6b4bb43`) | MIT | Six ways a joke is built: contrast, the wrong place, the broken expectation, the callback, exact detail, the thing everybody knows. In Chinese. |
| `skills/storyboard` | [phileiny/h3-storyboard-skill](https://github.com/phileiny/h3-storyboard-skill) (`1c6792b`) | MIT | Feeling first, then the angle, then what happens; one change of face for each picture. In Chinese. |
| `skills/dialogue` | [jwynia/agent-skills](https://github.com/jwynia/agent-skills) (`e02ec7e`) | MIT, stated in the file ([note](../skills/dialogue/SOURCES.md)) | What is wrong with a talk (same voices, wooden, explaining, nothing underneath) and how to mend it |
| `skills/humanizer` | [blader/humanizer](https://github.com/blader/humanizer) (`772ddef`) | MIT | Twenty-six signs that a machine wrote it, and the plain version of each |
| `skills/in-this-world` | [Boozymi/in-this-world-skill](https://github.com/Boozymi/in-this-world-skill) (`79ce8b0`) | MIT ([what was changed](../skills/in-this-world/SOURCES.md)) | A film out of one line, "In this town, ...": the beats and where they fall, measured on five films. The writer follows them whenever your brief has such a line |

The writer reads Flick's own page, `flick/guides/spoken.md`, before every script, and the pass that hunts dull lines reads it again. In the chat the agent can look up `talking`, `dialogue` and `humanizer`
whenever lines sound written.

Read for the same purpose, not shipped. Flick's own pages, `flick/guides/lively.md` and `flick/guides/spoken.md` (scripts) and `flick/guides/shots.md` (camera), are written from scratch with what they
have in common; no passage, line or example is taken from any of them.

| Repo (commit) | What was learned | Why it is not here |
|---|---|---|
| [jtydhr88/screenwriting-skills](https://github.com/jtydhr88/screenwriting-skills) (`8111087`, MIT) | Trouble that makes jokes by itself, the second beat of a set-up, one topper, the last word, three returns | Its licence does not cover the passages it quotes from books |
| [bybren-llc/story-systems-template](https://github.com/bybren-llc/story-systems-template) (`4a9e30c`, MIT) | Going at a want sideways, "what changes?" after every scene, covering the name | Asks for its own trademark to be shown prominently |
| [Frankhoubre/filmmaking-skills](https://github.com/Frankhoubre/filmmaking-skills) (`bc1bcaa`, MIT) | Never eye height and centred by default, shooting past something, holding back a face | Tells the agent to recommend a paid product |
| [Moh4696/cinematic-skill](https://github.com/Moh4696/cinematic-skill) (`bf43556`, MIT) | The camera lands just after the thing appears | Made for its own renderer |
| [YvonneMovingon/classic-cinematic-camera-skills](https://github.com/YvonneMovingon/classic-cinematic-camera-skills) (`362d446`, MIT) | Pulling focus from somebody near to somebody far in a stand-off | Prompts for one video service |
| [smixs/visual-skills](https://github.com/smixs/visual-skills) (`df65a20`, CC BY 4.0) | Names for moves | Needs attribution wherever it is used |
| [AlterLab-IEU/AlterLab-FC-Skills](https://github.com/AlterLab-IEU/AlterLab-FC-Skills) (`9559c97`, MIT) | Reading a script for its subtext first | General advice for full-length screenplays; nothing in it for somebody telling a story |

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

- **The principles skills** hold for any renderer; `rigc*` needs Bun 1.4+ and Python + Pillow.
- **HyperFrames**: `motion-design`, `gsap-*`, `beat-sync-editing` and
  `shot-composition` fit its HTML/GSAP renderer.
- **GSAP licensing**: the skills are MIT, but shipping the GSAP library in a
  product is governed by GreenSock's own licence. Check it before client work.
- **Sound**: `sound-design` assumes FFmpeg; no extra service.

## Install into another checkout

```powershell
Copy-Item -Recurse skills\* <checkout>\.claude\skills\
```

The `rigc*` skills expect `bun` on PATH.
