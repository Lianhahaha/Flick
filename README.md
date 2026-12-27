<p align="center"><img src="docs/assets/logo.svg" width="420" alt="Flick"></p>

# Flick

**An agent that turns a brief into a finished animated short: story, acting, voices, music, picture.**

[![CI](https://github.com/Lianhahaha/Flick/actions/workflows/ci.yml/badge.svg)](https://github.com/Lianhahaha/Flick/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-7A6BFF)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Lianhahaha/Flick?label=release)](https://github.com/Lianhahaha/Flick/releases/latest)
![Python](https://img.shields.io/badge/python-3.10%2B-3776AB)
![Node](https://img.shields.io/badge/node-22%2B-339933)

[![Night Shift: the monster under the bed, the thing in the wardrobe, and the hand he never touched](docs/assets/night-shift.jpg)](films/night-shift/night-shift.mp4)

**[Watch "Night Shift"](films/night-shift/night-shift.mp4)** (69 s, vertical, sound on). The monster under Maya's bed has
spent her whole childhood protecting her from something worse, and is certain she never knew. Every frame, voice,
note and sound effect is generated on a laptop by the code in this repo. No stock assets, no video model.

```bash
python -m flick setup     # voice models, about 950 MB, once
python -m flick web       # open the studio in your browser and type an idea
```

## The studio in your browser

[![A finished film in the studio, with its shots underneath and its script beside it](docs/assets/web.jpg)](docs/web.md)

`python -m flick web` opens the studio at `http://127.0.0.1:4747`. Pip, a little clay actor, plays whatever the agent is doing:
typing the script, singing the voices, building the set, watching it back, painting the frames.

- **Type an idea, press Make film.** The script appears as it is written, then the frames, with the percent and minutes left.
- **Change it by talking,** or click a line in the script, rewrite it, pick a feeling and have it recorded again. That last one
  needs no model at all. Every change can be taken back.
- **Any agent, any model.** Claude Code, Codex or OpenCode, each with the models your account offers and how hard they think.
- **Your account or your key.** Sign in from Settings, or paste an API key, and choose which one pays.

It runs on your computer and only your computer can reach it. The agent behind the chat has no files and no shell: it can change
the film you are looking at and nothing else. [More about it](docs/web.md#what-the-agent-can-reach).

You can also hear every voice before you choose who tells the story, read and change the script before anything is
filmed, give your films the pace of a video you love, and copy a title, description and tags when it is done.

## The studio in a terminal

`python -m flick` opens a conversation, like a coding agent, except that it makes films. Type an idea and watch it being
written, recorded, staged and rendered. Then keep talking: *"make her sadder in shot two"*, *"why did you cut there?"*

- **Your own plan, your choice of model.** It runs on Claude Code, Codex or OpenCode, whichever is installed. `/model` lists
  the models your account offers, and then the effort levels that model takes (low, medium, high, xhigh, max).
- **It never goes quiet.** You see searches, edits and answers as they happen. Type ahead while it works; Ctrl-C stops it
  and `/resume` carries on.
- **A progress bar that means it.** 56% means 56% of the time has passed. It learns how long each step takes on your machine
  with your model, and every run ends by telling you how far off it was.
- **Formats.** `/format` picks story, explainer, facts, myth, history, comedy, horror, lesson or ad. Each has its own
  rules; the factual ones look their claims up and show the sources.
- **Connectors.** `/connect` lets the writer use an MCP server you have already set up in your agent.
- **Nothing is lost.** Every change is checked before it is kept, and `/undo` takes it back.

## How it works

```text
         +-> record the voices --------------------+
write -> |                                         +-> look again -> render
         +-> stage the film -> look at the frames -+
```

Measured on a laptop (Ryzen 7 4800H, RTX 3050) with Claude Opus, one run each: a 24-second story at `--pace fast` took
**4m 05s**, and a 33-second researched explainer at `balanced` took **8m 20s**. The percentage was off by 3 to 4 points on
average, and the time left by 12 to 15% of the run, with little or no history to learn from.

- **World stories, by default.** Somebody who lives there tells us, calmly and plainly, about a place with one impossible rule: how people live with it, what
  happened last night, and what the rule is really for. One line, one picture, a cut about every two seconds, captions one word at a time.
  [How they are told](flick/guides/tale.md). The other nine formats are a `--format` away.
- **Climbs, for bigger stories.** Somebody underrated has a plan, the plan fails one counted step at a time, people joke and haggle out loud in
  between, and the ending leaves a door open. "Make the next part" goes through it, with the same people, places and voices.
  What such films have in common, for the writer and for the director: [Better films](flick/guides/better-films.md). How a script gets a person into it: [Not bland](flick/guides/lively.md).
- **Things you can read at a glance.** Prices, health bars, counts, sounds in big letters and marks beside a face, all drawn on the word that needs them;
  rings and columns of light for powers.
- **A toy world as big as the story.** Block figures with printed cartoon faces that go from nothing to panic in a frame, whole towns that light up at
  night, islands, deserts and halls, crowds of a hundred, and landmarks built from parts for one film only. [What the stage can build](flick/guides/worlds.md).
- **A writers' room, not one draft.** Before a line is written, three ideas are pitched, each with a situation that goes wrong by itself, people who want
  opposite things, true details worth repeating, a game for the viewer, and jokes that are planted to come back. Code checks that nothing is missing.
  Then the script is written, and read aloud to three strangers: an expert, a bored teenager and a comedy writer. [The writing guide](flick/guides/writing.md).
- **People, not slogans.** Code, not a model's opinion, counts what makes a script sound written by a machine: chopped-up sentences, "it's not X, it's Y",
  characters who only agree, studies quoted out loud, nothing that comes back. Those lines are written again, whichever model wrote them.
- **Fun by default, yours if you say so.** Films are playful, knowledgeable and let the viewer join in, unless the brief asks for something else.
  Bring your own script and every word is kept: code puts your lines back exactly, in your order. [How](docs/web.md#your-own-script).
- **Acted, not read.** Thirty-five emotions, each with its own reference performance in the character's voice. A growing set of voices is designed
  as people from a written description, each with five moods; nobody real is copied. Every line is
  transcribed and scored for wrong words, flat pitch and croaking, and read again until a take is good. All voices are synthetic.
- **The performance is the clock.** Picture, lip-sync, captions, music and effects are cut to the recorded voices, so
  nothing drifts when a line changes.
- **Music that knows the story.** Scored to each shot's mood from one recurring theme. Synthesised, so nothing to license.
- **Real characters.** Clay-like bodies that deform, fur, wet eyes that act, hands that hold. Depth of field, bloom,
  motion blur in `--look storybook3d`.
- **Eleven art styles.** Toy world, 3D animation, claymation, toy bricks, cartoon, anime, comic book, flat vector, storybook, pixel art and retro
  low-poly. Pick one in the Style menu, or `--look clay`. All of them are drawn by Flick's own stage, so any story works in any style. [The styles](docs/styles.md).
- **A stage that is ready.** Actors, sets, props, lights, cameras and motion graphics exist already. The director gives orders to
  them in a short plan that is checked before a frame is drawn. [The blocking guide](flick/guides/blocking.md).
- **Works like a coding agent, for 3D films.** Ask for a change and it looks at the frames, searches, changes, looks again and mends before it answers, and
  you see every step. `/plan`, saved `/commands`, versions to go back to, and a `FLICK.md` with what you want in every film. [How it works](docs/harness.md).
- **Packed with models.** More than 1,300 ready-made ones by KayKit and Quaternius, all CC0: streets, homes, kitchens, castles, forests in four seasons,
  ships, robots, treasure, and seventy animals, dinosaurs, fish and robots that walk, run, swim and look at you. Real sizes, lids and doors that open, one word to repaint a house or strew a forest.
- **It looks at its own work.** The director sees contact sheets of its film and corrects them. A fresh viewer who has never read the script
  says what they understood. Changes that leave more broken pictures than before are thrown away.

## Commands

| Command | What it does |
|---|---|
| `python -m flick web` | The studio in your browser. `--port`, `--no-open` |
| `python -m flick` | The studio in a terminal: talk, choose models, change films |
| `python -m flick make "brief"` | One film without the conversation. `--format`, `--seconds`, `--aspect`, `--look`, `--pace fast\|balanced\|best`, `--agent`, `--model`, `--effort`, `--voice`, `--connect`, and `--after <film>` for the next part of a story |
| `python -m flick study <links or files>` | Measure videos that work: first words, words a minute, picture length, camera moves. `--use` gives your films their pace, `--forget` stops that |
| `python -m flick make --script my.txt "deadpan, at a bus stop"` | Film your own script, word for word |
| `python -m flick models` | The models your plan offers, and their effort levels |
| `python -m flick make --resume <film>` | Continue a film that stopped |
| `python -m flick lint <film>` | Check a screenplay's structure and story |
| `python -m flick voice <film>` | Record voices, cut the timeline, mix and master the sound |
| `python -m flick stills <film> [--at 1,4.2]` | Contact sheet of any moments |
| `python -m flick render <film> [--draft]` | Render the MP4 |
| `python -m flick preview <film>` | Open frames in a browser |
| `python -m flick doctor` | What is installed and what is missing |

**You need** Python 3.10+, Node.js 22+, FFmpeg, espeak-ng, Chrome or Chromium, `pip install -r requirements.txt`, and
[Claude Code](https://claude.com/claude-code), OpenCode or Codex for the agent. Codex support follows its published protocol but has
not been run against a live Codex yet. A GPU is strongly recommended. Rhubarb is optional
and improves lip-sync. Developed on Linux; macOS and Windows should work but are not tested yet.

A film is a folder: `screenplay.json` (the story), `staging.json` (the direction) and `scene.js` (only for what the stage cannot do). Edit either by
hand and re-run one command. [`films/night-shift/`](films/night-shift/) is staged entirely in code.

---

# The older 2D demos

Two small demos from before the film engine. It does not need them, and they do not need it.

![Rigby walk contact sheet](rig-demo/contact.png)

- **`rig-demo/`**: a runnable [rig-c](https://github.com/rig-c/core) character. One painting split into parts, a rig, a motion, and out come a checked
  skeleton and transparent walk frames: `cd rig-demo/walk && ./build.sh` (`.\build.ps1` on Windows). It needs Bun 1.4+ and Pillow.
  [How it works, and where Spine's licence begins](docs/rig-c.md).
- **`voice/`**: one line of text to a WAV and its mouth shapes, offline, with Piper and Rhubarb. [How](voice/README.md).
  On Windows `scripts/bootstrap.ps1` downloads both programs and an English voice.

## Repository layout

```text
flick/                         the film engine and agent (python -m flick)
films/night-shift/             the showcase film: screenplay, cast, room, direction
skills/                        vendored agent skills with upstream licences
docs/                          architecture, setup, the web studio, skills, licensing, roadmap, FAQ
voice/                         Piper + Rhubarb on their own; Flick looks for Rhubarb in voice/bin
rig-demo/                      the demo above
scripts/                       checks, voice downloads for Windows, sprite sheets and jaw tracks for rig-c
third_party/                   licence texts
```

Voice models, downloaded programs, rendered frames and your own films stay out of Git.

## Status and limits

- English only. Emotional Filipino voices need a different voice model.
- `make` is only as good as the model behind it, and staging a film takes it a while. Read the screenplay before you
  let it stage: `films/<name>/screenplay.json` is plain JSON, and a better story is the cheapest upgrade there is.
- There is no timeline editor.

See [docs/roadmap.md](docs/roadmap.md) for what is next.

## Documentation

- [Quickstart](QUICKSTART.md)
- [Architecture](docs/architecture.md)
- [Setup](docs/setup.md)
- [The web studio](docs/web.md)
- [The agent: tools, memory, commands](docs/harness.md)
- [Skills](docs/skills.md)
- [FAQ](docs/faq.md)
- [Roadmap](docs/roadmap.md)
- [Licensing](docs/licensing.md)
- [Changelog](CHANGELOG.md)

## Contributing

Small, tested changes are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and
run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/check.ps1
```

## Security

Do not report vulnerabilities in a public issue. See [SECURITY.md](SECURITY.md).

## Citation

If you use Flick in a write-up, cite it via [CITATION.cff](CITATION.cff).

## License

MIT for Flick's own code. Third-party components keep their own licenses; see
[NOTICE.md](NOTICE.md) and [docs/licensing.md](docs/licensing.md).
