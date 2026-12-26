# Third-party notices

Flick's own code is MIT. The rig demo also contains or depends on the following
MIT-licensed projects. Keep their notices when redistributing.

| Component | Upstream | License | Used for |
|---|---|---|---|
| ReelMimic | https://github.com/edenfunf/reelmimic | MIT | The street behind the walk in `rig-demo/rig-walk.mp4` and `docs/assets/rig-c-scene.jpg` |
| rig-c | https://github.com/rig-c/core | MIT | Verified 2D skeletons and the walk demo art |
| LottieFiles motion-design-skill | https://github.com/LottieFiles/motion-design-skill | MIT | Motion-design principles |
| iart-ai motion-design-skills | https://github.com/iart-ai/motion-design-skills | MIT | Composition, colour, animation principles |
| GreenSock gsap-skills | https://github.com/greensock/gsap-skills | MIT (skills; GSAP library separate) | Timeline/easing guidance |
| whaleyxbt claude-motion | https://github.com/whaleyxbt/claude-motion | MIT | Review, sound and web-sim skills |
| ClaudeAnimationBase / painted-animation | https://github.com/JohnHeibel/ClaudeAnimationBase · https://github.com/tuzhechen2005/painted-animation | MIT | Origin of `render.mjs` and the headless-Chrome render contract |
| arjun988 blender-skills | https://github.com/arjun988/blender-skills | MIT | Camera, lighting, rendering, compositing and review skills |
| AustinZ21 cinematic-skills | https://github.com/AustinZ21/cinematic-skills | MIT | Shot-director skill |
| rea-video | https://github.com/JuneYaooo/rea-video | Apache-2.0 | Skill for taking a reference video apart (text only; the program is installed separately) |
| Piper | https://github.com/rhasspy/piper | MIT | Local neural text-to-speech |
| Rhubarb Lip Sync | https://github.com/DanielSWolf/rhubarb-lip-sync | MIT | Audio → 2D mouth-shape cues |
| Toonflow | https://github.com/HBAI-Ltd/Toonflow-app | MIT | Reference architecture only; not vendored here |

The `en_US-lessac-medium` Piper voice model is **not** included in this repo.
Its model/dataset terms are separate from the Piper code license. Check the
model card before commercial use.

See [`third_party/`](third_party/) for the license texts we can redistribute.

## Film engine (`flick/`)

| Component | Licence | How it is used |
|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) r181 | MIT | Vendored in `flick/stage/vendor/` with its licence |
| [Chatterbox Turbo](https://huggingface.co/ResembleAI/chatterbox-turbo-ONNX) | MIT | Downloaded by `python -m flick setup` |
| [Kokoro 82M](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) | Apache-2.0 | Downloaded; also supplies the synthetic reference voices |
| [Qwen3-TTS VoiceDesign 1.7B](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) | Apache-2.0 | Not included or downloaded. The people in `flick/voices/` were designed with it from written descriptions; they are nobody's voice |
| [Whisper base.en](https://huggingface.co/Systran/faster-whisper-base.en) (CTranslate2) | MIT | Downloaded; checks takes |
| [KayKit](https://kaylousberg.com) by Kay Lousberg (8 packs) and [Quaternius](https://quaternius.com) (21 packs) | CC0-1.0 | More than 1,300 models, repacked by `scripts/pack_assets.py` into `flick/stage/assets/`. Every pack, its page and the commit it came from: `scripts/asset_packs.json` |
| espeak-ng | GPL-3.0 | Called as a separate program; not distributed |

The voices in Flick's films are synthetic. No real person's voice is cloned. Flick does not add Resemble's
PerTh audio watermark; say that a voice is AI-generated where a platform or law asks you to.

### Ideas

No code or text was copied from these; they were read while working on Flick's scripts and reviews.

| Project | Licence | What it taught |
|---|---|---|
| [explainroo](https://github.com/vincentsch/explainroo) | MIT | Sentences long enough to be spoken |
| [claude-shorts-skills](https://github.com/fahniazz/claude-shorts-skills) | MIT | A reviewer with fresh eyes |
| [AI-Video-Factory](https://github.com/ersinkoc/AI-Video-Factory) | MIT | Machine checks before opinions |
| [anti-slop](https://github.com/AgriciDaniel/anti-slop) | Apache-2.0 | Counting patterns instead of asking a model |
| [screenwriting-skills](https://github.com/jtydhr88/screenwriting-skills) | MIT | A line is something done to somebody; facts as ammunition; jokes that come from the situation, with the surprising word last |
| [addictive-storytelling-skill](https://github.com/kobingogo/addictive-storytelling-skill) | MIT | But and so instead of "and then"; a list of what is planted and where it pays; can a friend retell it |
| [storytelling-skills](https://github.com/yaxeen/storytelling-skills) | MIT | Ending where it began, changed |
| [comedy-writers-room](https://github.com/talsraviv/comedy-writers-room) | none stated | Different people react, and the writer revises |
| [high-retention-video-script](https://github.com/Jamailar/high-retention-video-script) | own terms | Naming the exact line where somebody leaves |
| [flick (Creatorberry)](https://github.com/Creatorberry/flick) | MIT | Every line needs a picture that proves it. Not related to this project |
