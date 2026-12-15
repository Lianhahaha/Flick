# Roadmap

## Done

- [x] Local Piper TTS → WAV
- [x] Rhubarb Lip Sync → mouth cues
- [x] Rhubarb A–H → ReelMimic `a/i/u/e/o/n`
- [x] Anime-cel engine with a deterministic render contract
- [x] Generic voice + lip-sync pipeline (no bundled sample character)
- [x] Windows launchers
- [x] Bootstrap script for upstream clones and voice tools
- [x] OpenCode director adapter (DeepSeek V4.1 Flash)
- [x] rig-c skeleton path: rig spec → verified Spine 4.3 → transparent frames
- [x] `RIG.draw()` compositing inside an anime-cel shot
- [x] Rhubarb cues → jaw rotation track
- [x] Public repo docs, CI, templates, and checks

- [x] Screenplay schema: scenes, beats, dialogue, emotions, voices
- [x] One recording per line, cut into one timeline with mouth cues
- [x] Expressive local voices, with per-character casting
- [x] Story linter and review rubric
- [x] 3D characters rendered and reviewed by the agent
- [x] First finished film: `films/night-shift`
- [x] A shared library of characters, sets and walk cycles, so a new film starts further along
- [x] Interactive studio with model, effort and format selection
- [x] The studio in a browser, with sign-in, API keys and settings

## Next

- [ ] Human listening test of the voices: the automatic checks catch wrong words, not bad acting
- [ ] Filipino/Tagalog voices with emotion
- [ ] Voices are still the slowest step. Tested on a GPU through WebGPU (RTX 3050): the language model ran 6x slower than on
      the CPU, and only the decoder gained, about 0.7 s a take
- [ ] Test Codex against a live install
- [ ] Re-render only the shots that changed
- [ ] Test on macOS and Windows
- [ ] Publish a few films and feed real retention curves back into the writing guide

## Later: product layer

- [ ] 3D character track: Blender + Rigify/Mixamo + an agent that can render and
      review frames (none of the rig-c/motion skills cover 3D)
- [ ] Server-side agent instead of a local Claude Code/Codex CLI
- [ ] Project storage, queue, worker pool, render farm
- [ ] Auth, billing, usage caps
- [ ] Asset library: characters, rigs, backgrounds, voices, motion presets
- [ ] Export: MP4 + editable project
- [ ] Compare against Toonflow for script-to-video workflows

## Risks

- **Character consistency** across shots is the hardest part. Rigs help; pure
  image/video generation drifts. rig-c also does not draw the character: the
  layered art is still the expensive input.
- **Spine licensing**: rendered frames are the MIT path; the official runtime
  and editor are a separate licence. Decide before client delivery.
- **Lip-sync** is only as good as the voice timing and the mouth set. More mouth
  shapes and a viseme map would improve it.
- **Cost/time**: ReelMimic's full production is heavy; a 30–60 s film can take
  1–3.5 hours. The voice pipeline itself is fast.
- **Licensing**: voice models, music, fonts, and reference styles each have
  their own terms. See [licensing.md](licensing.md).
- **Scope**: "everything a 2D animation could have" is unbounded. Ship one
  concrete format first: 30–60 s, two characters, simple sets.
