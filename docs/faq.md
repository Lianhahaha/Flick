# FAQ

## Is this a video model like Sora, Veo, or Runway?

No. Flick does not use a diffusion video model for the animation. Its stage draws
every frame in code (three.js in headless Chrome), then FFmpeg encodes the MP4.
The "AI" part is the agent that writes the script, stages it, and reviews the
frames.

## Why not just prompt a video model?

Video models are good at photoreal or dreamlike shots, but they are weak at
reusable characters, exact timing, editable shots, and deterministic output.
Flick's approach gives you:

- a real project you can edit,
- the same character across shots,
- exact frame timing,
- no per-second video-model cost for every render.

The trade-off is that the look is stylized and limited by the drawing engine.

## Does it work on macOS or Windows?

Flick is developed on Linux. macOS and Windows should work but are not tested yet. `scripts/bootstrap.ps1` is only for the older voice demo
on Windows.

## Which agent do I need?

One of Claude Code, OpenCode or Codex. You choose the model and how hard it thinks in the studio; see [the web studio](web.md). Rendering, voices
and the demos need no agent.

## Can it rig a character?

Yes. `rig-demo/` builds a real 2D skeleton with
[rig-c](https://github.com/rig-c/core): one PNG per part, a rig spec, and a
motion spec go in; a verified Spine 4.3 skeleton and transparent walk frames
come out. See [rig-c.md](rig-c.md). The film engine has its own 3D characters
and does not use it.

It does not draw the character for you. You still need layered art (yours, an
image model, or `@rig-c/parts`).

## Does rig-c require a Spine licence?

Not for the path this repo uses. `rigc render` writes PNG frames, and
`@rig-c/play` links nothing from Esoteric Software. If you open the skeleton in
**Spine's editor or play it with Spine's official runtime**, Esoteric's licence
applies. Decide before client delivery; see [licensing.md](licensing.md).

## Can I use this commercially?

Flick's code is MIT. Third-party components are MIT as well, but check:

- the Piper voice model's terms,
- fonts and music,
- the reference video/style rights,
- the model provider's terms.

See [`licensing.md`](licensing.md).

## How long does a film take?

Minutes, not hours, for short films: see the measured times in the [README](../README.md). Longer films, slower computers and models that think
harder take longer, and the studio shows how far it is.

## Can it make a 10-minute episode?

Not in one go. Make a short, then "Make the next part": the same people, places and voices go on.

## Why cut to a close-up for dialogue?

At a full-body wide shot the mouth is only a few pixels. A close-up makes the
lip-sync readable. A real 2D production would shoot it the same way.

## Does it collect data?

Flick runs locally and has no telemetry of its own. The brief, the script and pictures of the film go to the model provider
you choose; read its terms.

## How do I contribute?

See [`../CONTRIBUTING.md`](../CONTRIBUTING.md). Small, tested changes are best.
