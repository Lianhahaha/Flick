# Directing a film in Flick

You write the pictures for a finished screenplay, as JavaScript in the film's folder:

- `cast.js` characters and props, `room.js` (or any name) sets and light, `scene.js` the direction.

**Read `films/night-shift/` first.** It is the reference for quality and for how to use every tool below.
Read `flick/stage/kit.js` for exact signatures. Do not edit anything under `flick/`.

## Contract

`scene.js` default-exports `film({ scene, camera, T, grade, cuts, THREE })`. Build everything once, then
return `t => { ... }`, which poses the whole frame for film time `t` in seconds.

- **Pure function of t.** Frames render out of order on several pages. No state carried between calls, no
  Math.random (use `random(seed)` at build time and `noise(t, seed)` after), no clocks. Reset everything you touch.
- **Never type a story time.** Use `T.mark('x')`, `T.line('l03').start`, `T.shot('id').end`. The recording decides.
- `T.shotAt(t).id` picks the shot; write one function per shot. Cuts made inside a shot go in `cuts.push(time)`.
- `T.mouth('speaker', t)` gives `{ open, shape }` for lip-sync.
- Units are metres. No network, no image files: draw textures with `texture()`.

## Tools in `/stage/kit.js`

- `sculpt({ bones, clay, fur, blend, detail })` melts capsules into one smooth skinned character. This is how
  you make anything alive. `.pose({ bone: [x,y,z] })`, `.bone.name.add(...)`, `reach(rig, [upper, lower, tip], target, pole)`.
- `eye()` with `.act({ open, squint, slant, look, pupil, tear, glow })`. Most acting is here.
- `tube()` with `.bend(points, radius)` for sleeves, tentacles, cables, tails. `slab()` for rounded boxes.
- `paint()` materials (`wrap` for skin), `texture()`, `shaft()`, `dust()`, `put()`.
- `keys`, `ramp`, `between`, `ease`, `noise`, `blink`, `frame`, `handheld`.
- `grade`: exposure, bloom, sat, contrast, vignette, grain, lift, gain, focus (world point), aperture, captionY, black, flash, fringe.

## Acting

- **Eyes lead, head follows 0.1 s later, body last.** A look changes before the line it causes.
- Give every move anticipation, overshoot and settle. `ease.back` and `ease.spring` exist for this.
- Nothing alive is ever still: breath, blinks, weight. Nothing alive moves evenly either.
- Play the reaction. When A says something that matters, be on B.
- **Touch is the hardest thing and the most important.** When two things meet, work out the contact point in world
  space, drive the limb there with `reach`, and look at it close up. Check that nothing passes through anything:
  hands through legs, objects through feet. If bodies are in the way, move the bodies, not the truth.
- Feet plant. A character that slides is broken.

## Camera and light

- **The hero is big and whole.** Whoever the shot is about fills a third to two thirds of the frame and is never
  cut off by its edge unless it is a deliberate close-up. If half the frame is floor, wall or sky, move closer or
  lower the aim. A low camera aimed level gives you half a frame of floor; tilt it up.
- One idea per frame, readable at thumbnail size. Decide what the eye hits first and light only that.
- Vertical frames stack: something above, something below, a relationship between them.
- Move the camera for a reason: push in on a realisation, pull out on loneliness. Otherwise a breath of `handheld`.
- Key light, darker fill in a different colour, rim to cut the silhouette out. Night is blue with one warm source,
  never black: check it at phone brightness.
- Repeat a composition exactly when the story rhymes.
- Keep faces and hands out of the bottom 20% and the far right edge, where apps draw buttons. Move captions with
  `grade.captionY` when they cover something that matters.

## Look, then fix

After every round of changes:

    {python} -m flick stills {film} --at 1.0,4.2,9.8

then **open the sheet it prints and look at it**. Check every mark, the frame before and after each cut, and at least
two moments inside every shot. Ask of each frame: can I tell what is happening with the sound off? Is anything
floating, clipping, inside out, cropped, or too dark? Would I stop scrolling? Fix the worst thing and look again.
The film is not finished until a full pass finds nothing. Expect five or more rounds; one is never enough. Spend
half of them on the single most important moment in the story, rendered at several times through the action.
