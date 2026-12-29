# Changelog

All notable changes to Flick are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Removed

- The ball that big people carried on the front of their shirts. They are broad and square now, with braces and a big buckle
- The creak (and the straining rope, made the same way): it sounded like somebody snoring. A script that asks for one gets silence
- Sounds nobody asked for. Told films used to guess them from single words ("he waves" played a wave, "fell asleep" a snore) and put surf, wind or a town underneath. Now a film has the sounds its script names and no others; the wave and the snore are gone
- The block world (`--look blocks3d`). A film that was made in it plays in the toy world. Talking animals, robots and things in the toy world are smooth now, not cubes
- `minecraft-demo/` and its page: an early test of a look Flick no longer has

### Added

- Magic that is worth waiting for: circles that fill the sky, a thread of light and then the blow, shells, cuts, branching lightning, glowing cracks, lifted stones and falling embers. Every line is drawn anew twelve times a second in the two colours of whoever casts it, and a hard blow is an ink drawing for a blink. [How to use it](flick/guides/magic.md)
- Something that pretends to be a person: wet staring eyes, too many teeth, a jaw that drops, elbows that bend both ways and a neck that goes on. Three forms, a light called "dread", lamps that fail, and [how to frighten somebody without blood](flick/guides/dread.md). The writer and the director read these two pages only when the film needs them
- Light with some air in it, after the [lighting](skills/lighting/SKILL.md), [compositing](skills/compositing/SKILL.md) and rendering skills: shadows that soften the further they fall, corners that darken, the sky mirrored in every surface, haze in the distance, sunbeams, and warm light against cool shadow. The drawn styles keep their flat colours
- Lit windows have curtains, a frame and bars, and an open doorway is deeper at its edges, instead of a flat yellow rectangle
- A voice made for telling a story: Sky, a young woman who tells it fast, lightly and without putting on a voice. She was designed from a description, like the other people Flick has; nobody was copied
- World stories are told briskly, about 180 words a minute, at the speed the voice was recorded: a recording is never sped up more than an ear can miss, and no picture is shorter than 1.2 seconds. "Tell it calmly" in the brief makes it slower still
- How a tall frame is filled, for the director: the lens in the grass, one person before a row of heads, the huge thing from its feet, three steps closer, the action and then the other side
- The director hears about a close face without a feeling, and about a teller who smiles while the words are grieving
- Whoever tells the film is seen telling it: their lips follow their own narration whenever they are in the picture, brows and head go with the stressed words, and their face takes the feeling of the line when the plan gives none
- A beard goes down with the jaw and a moustache lifts, so that one sees who is talking
- Mouths fit the feeling: an arch with its corners down for fear and grief, narrow for shock, wide for a shout, hardly open for a whisper; teeth for "s", "ee" and "f"
- Eight more art styles to choose from: claymation, toy bricks, anime, comic book, flat vector, storybook watercolour, pixel art and retro low-poly. Everybody is a blocky toy figure in all of them but Soft 3D. Clay, bricks, pixels and low-poly move twelve times a second, as they would by hand. [The styles](docs/styles.md)
- Start a brief with "In this town, ..." or "In this world, ..." and the film opens with your line, makes it personal, and turns it round two thirds of the way in. After the skill [in-this-world](skills/in-this-world/SKILL.md) by Mr Boozy
- Lines are whole thoughts now, told the way one tells a friend, and the pictures change while the voice goes on ("//" in a script). A guide to it, `flick/guides/spoken.md`, and a check that says so when the telling is a list of facts
- Before there is a script the teller tells it once, freely, in three or four moments; ideas are kept simple enough for that, and a world story is two and a half minutes long unless you say otherwise
- The first face in a told film has to be the one who is talking; the director is told when it is not
- A calm teller pauses longer after a sentence instead of having the words stretched
- Two skills for how people talk, `dialogue` and `humanizer`; the writer works by them and the chat can read them
- Everybody in a script says whether they are a girl, a boy, a woman or a man, and the voice and the figure follow it. Girls and women in the toy world have lashes, finer brows, coloured lips and hair that falls round the face
- Sighs, laughs, gasps and sniffs inside a sentence, understood by the ear and left out of the captions; a sad line is slower than a happy one; the reading that means it most wins
- The chat can do what a coding agent can, for films: search the web and open public pages, use your connectors, read the skills you installed, see pictures and notes you drop in, watch movement, listen to the lines, send out up to three helpers at once, ask you with answers to press, and go on with a talk after Flick was closed
- The chat is an agent loop: look at frames, search the models, check, read up on a craft, write down steps, remember. It sees what came of every change and mends it before it answers, with Claude Code, Codex and OpenCode alike. [How it works](docs/harness.md)
- `/plan` says what it would do and changes nothing; `/fix`, `/dress`, `/punch-up`, `/shoot-better` and `/review` are saved requests, and `commands/*.md` adds your own
- `FLICK.md`: what you want in every film. A line that starts with `#` adds to it, the studio has a page for it, and the writer and the director read it
- Every version is kept with what was asked for, and one can go back to any of them, and forward again
- More than 1,300 ready-made 3D models in 14 MB, all CC0 by KayKit and Quaternius: towns, homes, kitchens, castles, forests in four seasons, animals, ships, robots, treasure. Real sizes, moving lids, doors and wheels, one word to repaint, one number to strew a forest
- Seventy of the models are alive: horses, wolves, dogs, deer, cattle, dinosaurs, fish, whales, frogs, spiders, robots and mechs walk, run, swim or fly along a path, turn into the bend, look at people, eat, kick, attack and die. Their feet hold the ground: every step is re-solved when a pack is packed. Herds with one number
- Sounds: gallop, stomp, howl and moo
- The director is shown the models that fit the story, and a wrong name comes back with what is near it
- Scripts with somebody in them: `flick/guides/lively.md` (a teller with opinions, trouble that makes jokes by itself, talk that goes at things sideways, one place where it stops being funny) and an example of a climb
- A last pass over every world script that hunts its dull lines, tries three others for each, and lets a reader who does not know which is new choose, line by line
- Camera: "past" films somebody over a near shoulder, and the moves "jolt" (three knocks closer), "vertigo" (the world runs away behind them) and "rack" (from the near one to the far one). The director is told when too many cameras do the same thing
- Two more skill packs, for jokes and for storyboard angles, and a list in [skills](docs/skills.md) of the others that were read
- Water one can see: seas, waves and rivers built for a story have waves drawn on them and no longer vanish against the sky
- Rooms with a character: a stained window, a glowing arch, a doorway or a furnace at the far end, torches, banners, beams and rubble
- Series: "Make the next part" in the studio, or `--after <film>`: the same people, places and voices, what was won or owed, and what the last film left open
- A second kind of world story, the climb: somebody underrated or in over their head, a third to a half of it people talking, and an ending that opens a door
- `flick/guides/better-films.md`: what story shorts that people finish have in common, half for the writer and half for the director
- Worlds with instruments: panels, health meters, counters, sounds one can read and emotes beside a head, magic circles, columns of light, and rooms that take the colour of the feeling
- The first voices designed as people, not made from another machine's voice: a girl of twelve, a boy of sixteen, a tired, kind dad, a pompous old gentleman and a grounded woman in her forties, each with a calm, bright, scared, sad and angry side. They copy nobody
- World stories are told calmly: about 165 words a minute instead of 234, with pauses kept and a rest after a turn. Study a video and `--use` it if you want a racing teller
- Every long line gets its second picture; before, only the first line of a film did
- Voices tell a whole passage in one go instead of one sentence at a time, so sentences run into each other the way people talk
- Cuts, falls and explosions land exactly on the spoken word, and the camera finds the face of someone who has fallen over
- `python -m flick study` and "Seen a video you love?" in the studio: measures how fast a video talks, cuts and moves, and gives new world stories that pace
- Cuts, actors and props can wait for a spoken word (`"at": "l04:river"`), and a long line gets a second picture by itself
- Pictures that cannot go wrong the old way: no camera inside a mountain, big things fill the frame, people stand on stairs and slopes, and close-ups show faces
- Choose who tells the story: 28 voices, and each one says a line when you click it
- "Show me the script first": read it, change any line, then film it
- Towns of brick, siding, stone and wood with gardens at their feet, painted skies, fields with bushes and fences, and faces that are lit in any weather
- Seven skills for directing and finishing shorts, and `flick/guides/shots.md`, which the director reads before every film
- Every world story comes with a title, a description and tags to post it with
- The studio's first screen shows your latest film and its shots, what is being made and what waits, and the people from your films, who can come back in a new one
- Pitch me stories: five stories to choose from before anything is written. Choose more than one and they are made one after another
- A Post tab (title, description, hashtags, a cover, captions as .srt) and "Redo this shot" in the script
- 25 more sound effects, sounds of places, and told films that make their own noises on the word
- World stories (`--format world`, now the default): a teller, one impossible rule, one line for each picture, 234 words a minute without a gap
- The toy world (`--look toy3d`, now the default): block figures with printed faces, 10 outfits, 6 prints, 12 haircuts and 20 things to wear
- Big worlds: the sets `land` (towns, islands, floating islands, deserts, snow, rivers, skylines) and `hall`, windows that light up at night, `crowd`s that cheer
  and panic, and `model`s: landmarks and machines built from parts that move
- Aerial shots, `across` for how many metres a picture takes in, a camera that never ends up inside a house
- Captions one word at a time, with a pop, in the toy world
- The director is told when a picture repeats, nothing moves, nobody has a mood, or no shot shows how large the place is
- The director builds the cast and the places first and walks round them, with names on everything, before staging a shot; cameras aim at things by name
- 28 voices with casting notes (age, timbre, who they suit); no two speakers may sound alike, and an older install stands in a voice of the same accent and sex
- By default a film is played in whole scenes by a cast of three to six people, in three or more places with one outside; the linter counts cast, places,
  exchanges and narration, and the brief can rule any of these out
- Rooms show a city (or trees) through the window; the director gets a warning when one set stands for two places, or an outdoor scene is shot indoors
- `python -m flick`: an agent that writes, performs, scores, stages, reviews and renders an original short
- Screenplay format and story linter; the recorded performance sets every time in the film
- Emotional voice acting (Chatterbox Turbo and Kokoro, local), several takes per line, checked by transcription and pitch
- Synthesised score with a recurring theme, 18 sound effects, ducking, mastering to -14 LUFS
- Film engine on Three.js: sculpted skinned characters, fur, acting eyes, depth of field, bloom, motion blur, cel look
- `films/night-shift`: the first original film
- Writing and blocking guides used by the agent
- The studio (`python -m flick`): talk to the agent, watch it work, type ahead, interrupt, resume and undo
- Model and effort selector for Claude Code, Codex and OpenCode, read from the account in use
- Nine film formats, from viral explainer to horror; factual ones look up and show their sources
- MCP connectors for the writer
- Percent and time left that are learned on each machine and checked after every run
- The studio in a browser (`python -m flick web`): films, live progress, script and frames as they are made, a player with the shots under it, conversation, line editing, settings
- Sign in to Claude Code, Codex or OpenCode from Flick, or paste an API key, and choose which one pays
- Pip, who acts out what the agent is doing, rendered by Flick's own stage
- A stage library of actors, sets, props, lights and motion graphics
- The block world (`--look blocks3d`): square people, animals, robots and objects with drawn faces, a `town` set, and big one-word captions
- Scripts are counted for what makes them sound machine-made, and go back to the writer whichever model wrote them
- Every film says what the viewer does in it, where they are asked, and where it pays off
- A fresh viewer who has not read the script says what they understood (`balanced` and `best`)
- Warnings for a plan that cannot show what was meant: a brain cast as an animal, text on a bottle, somebody who is never in a shot
- Clocks can be set to a time, and run to another
- A writers' room: three pitches with a comic situation, opposite wants, true details, a game for the viewer and planted jokes come before the script
- A table read: an expert, a bored teenager and a comedy writer hear the script, and the writer answers their notes
- Your own script, pasted or with `make --script FILE`, is filmed word for word; code guarantees the words and their order
- `flick.motion` and `render.mjs --limbs`: a meter that finds arms that jump or flip between frames
- Every feeling has a measured tone (how high, how lively, how fast, next to the same voice talking calmly); the take closest to it is kept

### Changed

- Every kind of film is fun, knowledgeable and interactive unless the brief asks for something else; a default is only left out if the brief's own words say so
- Scripts are also counted for characters who only agree, research quoted aloud, "and then", every line built with "because", and nothing that comes back
- The director writes a checked plan instead of scene code, and voices are recorded while it works

### Security

- The agent behind the studio has no file, shell or server access any more. Before this, the film chat could read files anywhere on the
  computer with Claude Code, and anywhere in the project with OpenCode, if somebody asked it to
- A change to a film is data that is checked; it cannot name a file outside the film
- Film code is rendered without a network
- Errors shown in the browser no longer contain paths

### Fixed

- Voices: a designed person never turns into another voice for one line, a sentence that is rushed inside a calm passage is told again, and names, percentages and large numbers no longer count as misread
- Elbows no longer flip or snap: each arm is solved once per frame, and moves round the body between poses. Sudden jumps in four test films fell from 778 to 56
- A cup or a brain that sits on a table is framed where it sits; a camera aimed at the spot where somebody is frames that somebody
- Charts and big numbers no longer cover faces: the picture moves down to make room. Long labels shrink to fit, and a source names only the source
- A speaker hidden by furniture turns to the camera
- A camera aimed at something not yet shown, or at somebody not in the scene, films whoever is speaking instead of an empty wall
- A film that was ordered as a question says the answer once, plainly, and a script that is too long is cut
- Hands move on the stressed words of a line instead of at random; things that are carried stay in the hand
- Brains, clouds and other round characters can reach their own face; people point and reach with the nearer hand, and turn to what is behind them
- Labels, cards and titles no longer lie on top of each other, and a source leaves the screen after three seconds
- The camera follows a thing that is held; flashes of a cut under 0.7 s are left out; somebody who is moved stands up
- The last check acts on anybody cut off, hidden or missing, not only on empty frames, and changes that made a film worse are not kept
- Nobody stands inside the furniture or inside somebody else; a seated head is framed where it really is; whoever speaks is seen from the front,
  and a small thing that passes in front of their face is put aside
- A sound effect that does not exist becomes the nearest one, or none, and no longer stops the film
- Fur looks like fur on small animals, and the nose and eyebrows lie on it
- Stopping a render stops it at once, closes its browser, and leaves the finished film as it was
- A character with an unexpected `build` in the plan no longer breaks the scene
- `voice/tts_lipsync.py` finds Piper and Rhubarb on Linux and macOS
- `scripts/check_links.py` no longer scans virtual environments and upstream clones

### Removed

- ReelMimic, the older way to redraw a reference video in 2D: its patches, launcher, setup steps and pages. Flick's films never used it. It is in the history up to `2f3f3b9`, and `rig-demo/` still credits it for a street

## [0.8.0] - 2026-12-01

### Added

- Prompt-only projects: brief + locked Art style + length, no reference video
- 10 / 15 / 30 / 60 second length selector
- No-reference style, plan, shot-review and final-review paths
- `docs/prompt-only.md`

### Changed

- Prompt-only projects skip `analyze.py`, reference peaks, `compare.py`, `key_vs_ref` and `ref_better`
- `Auto from reference` is rejected in prompt-only mode
- The composer has a **Prompt only** mode; the style picker opens when it is enabled

## [0.7.0] - 2026-12-01

### Added

- Minecraft-style 3D lane: original blocky characters, pixel/block materials, hard shadows, warm key light and bokeh
- HyperFrames + Three.js composition template, validated with `hyperframes lint` / `check`
- `minecraft-demo/` 4-second clip and still
- Verified repos: three.js, skinview3d, prismarine-viewer, postprocessing
- `docs/minecraft-3d.md`

### Changed

- The 2D-first rule now has one 3D exception: `minecraft-3d`. Other 3D references still use 2D.

## [0.6.0] - 2026-11-30

### Added

- Short-film fast lane for plans ≤15 s: one combined cast review, one shot per builder, smaller character sheets, one key/style frame and pre-cast reuse on retry
- `docs/FAST-LANE.md` with the measured 13-hour breakdown and the new target
- Live banner shows current-turn elapsed time, soft ETA, last-output heartbeat, stage elapsed and the 45-minute hard-cap countdown

### Changed

- A 10 s film now uses one shot-fix round per chunk instead of the full 30–60 s production shape
- Custom API defaults to `deepseek-flash`; `deepseek-chat` is no longer used

### Fixed

- The composer art chip and project badge show English labels
- OpenCode keys (`oc_...`) are rejected by the DeepSeek custom-endpoint form before an agent turn

## [0.5.1] - 2026-11-29

### Changed

- The composer art chip is labelled **Art** in English instead of **美術**
- README, quickstart, architecture, setup and voice docs now use the rig demo; no Hina showcase

### Removed

- The Hina anime-cel demo (MP4, poster, source project, browser demo and sample assets). The voice/lip-sync tools remain, without a bundled character.

## [0.5.0] - 2026-11-29

### Added

- Three locked art directions: cinematic anime cel, painterly storybook, graphic novel/poster
- Art-direction picker in the composer; the choice is stored on the project
- `style/STYLE_BIBLE.md` and `layout/shotcards.json` as required pre-production gates
- Reviewers enforce preset proportions and detail rules
- Finish passes: cinematic split-tone/grain, painterly paper, graphic-novel halftone
- `art/manifest.json` provenance gate for GPU-generated plates
- `scripts/art_check.py` and `docs/ART-PIPELINE.md` for the ComfyUI/Krita/See-through pipeline
- Split ReelMimic patches: `reelmimic-rig-c` + `reelmimic-art-direction`

### Changed

- The reference video drives motion, camera, cutting and pacing; it no longer chooses the drawing language when a preset is selected
- `-WithRig` bootstrap applies the combined rig + art-direction patch

## [0.4.0] - 2026-11-29

### Added

- rig-c skeletal 2D path: verified Spine 4.3 rigs → transparent frames → `RIG.draw()` compositing in an anime-cel shot
- `rigged-2d` ReelMimic engine and style route
- Project-scoped `/api/rig` bridge: status, build, render, extract, pipeline
- Rhubarb mouth cues → jaw rotation track (`mouth_motion.mjs`)
- `rig-demo/` runnable walk with rig-c's MIT gallery art and a 4-second clip
- Vendored motion skills: rig-c, LottieFiles, iart-ai, GSAP, claude-motion
- `scripts/rig_sheet.py`, `scripts/rig_check.py`, and bootstrap `-WithRig`
- `docs/rig-c.md`, `docs/skills.md`, and Spine licensing notes

### Fixed

- Windows Bun resolution prefers `bun.exe` over npm's extensionless shim
- Rig frame looping uses the authored duration instead of frame count / fps
- CI `check.ps1` no longer contains a stray token

## [0.3.3] - 2026-11-27

### Fixed

- New projects default to fast instead of fine: fine-by-default made a 7 s film spend hours in the cast gate
- Agent turns are capped at 45 minutes (`AGENT_TIMEOUT_MS`)
- The character gate is capped at 45 minutes (`CAST_BUDGET_MS`)
- Cast review is limited to the character sheet, key poses, and eight crops per character instead of the whole film
- Short films (≤15 s) only generate the expressions/poses the plan uses

## [0.3.2] - 2026-11-27

### Fixed

- Custom API panel closes when switching agents or opening quality/rounds
- API key panel validates the key and URL locally before sending
- Composer controls wrap on mobile; the agent picker gets its own row
- `/help` hint appears in the OpenCode chat placeholder
- Slash-command replies follow the project language

## [0.3.1] - 2026-11-27

### Added

- `/help`, `/status`, `/model`, and `/key` commands in project chat

## [0.3.0] - 2026-11-27

### Added

- API key button for any OpenAI-compatible endpoint
- Custom provider config generated in `.opencode/opencode.json`
- Server-side API key storage in `~/.reelmimic/secrets.json` (never in a project)
- Direct DeepSeek model documentation and balance-error guidance

## [0.2.0] - 2026-11-26

### Added

- Contributor guide, code of conduct, security policy, and changelog
- GitHub issue/PR templates, Dependabot, and CI
- EditorConfig and additional ignore rules
- FAQ, project comparison, and demo README
- Relative Markdown link checker
- Citation metadata
- README logo, badges, requirements, and documentation map
- macOS/Linux setup notes
- ReelMimic OpenCode screenshot
- OpenCode director adapter patch for ReelMimic
- `OPENCODE_MODEL`, `OPENCODE_AGENT`, and `OPENCODE_BIN` configuration
- OpenCode option in the ReelMimic composer and header
- Bootstrap `-WithOpenCode` flag
- Architecture, setup, licensing, roadmap, and OpenCode adapter docs

### Changed

- GitHub Actions updated to v7
- Quickstart renamed and updated for OpenCode/bootstrap
- Removed a duplicate demo audio file
- Roadmap updated with OpenCode and public-polish status
- Anime demo has `npm run render` and `npm run sheet`

### Fixed

- Render the full 10.1 s voice track instead of cutting the last 0.8 s
- Keep the final subtitle visible through the last line
- Remove an absolute local path from the Rhubarb metadata
- Local check script now fails when a command fails
- Link checker skips vendored/ignored directories
- Documented why upstream binaries/models are not vendored
- Added a collaborator setup path

## [0.1.0] - 2026-11-26

### Added

- Piper TTS + Rhubarb Lip Sync pipeline
- Rhubarb A–H → ReelMimic mouth mapping
- 9.3 s Hina walking/talking anime-cel clip
- Standalone browser voice demo with embedded audio
- Windows launchers
- MIT license and third-party notices
