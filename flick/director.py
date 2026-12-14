"""The agent: a brief goes in, a finished film comes out.

  pitch    six ideas from a writer, one chosen by a critic who did not write them
  write    a screenplay, sent back until the linter and the critic are satisfied
  perform  voices recorded, the timeline cut to the performance
  stage    a director writes the scene, renders frames and looks at them
  review   a fresh pair of eyes scores the film; the director fixes what it finds

Every stage leaves its result on disk, so a run that stops can be resumed.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from flick import produce, screenplay, score
from flick.llm import ROOT, Agent
from flick.models import VOICES

GUIDES = Path(__file__).resolve().parent / "guides"
PASS = 8  # out of 10, from the critic


def guide(name: str, film: Path | None = None) -> str:
    text = (GUIDES / f"{name}.md").read_text(encoding="utf-8")
    return text.replace("{python}", sys.executable).replace("{film}", str(film) if film else "<film>")


def slug(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:48] or "untitled"


def pitch(agent: Agent, brief: str, log=print) -> dict:
    ideas = agent.ask_json(f"""{guide('writing')}

# Task
Brief from the client: {brief!r}

Pitch six different short films for this brief. Throw away the first three ideas that come to mind; everybody has
those. Vary the genre and who tells the story. Return a JSON array of objects with keys: title, logline, hook (the
exact first line spoken), rule (what the hero never does), turn, last_image.""")
    choice = agent.ask_json(f"""You buy shorts for a channel with a very high bar. You did not write these.

{json.dumps(ideas, indent=1)}

The client asked for: {brief!r}

For each, ask: would a stranger stop on the first line? Is the turn earned and not obvious? Is there an image people
will remember tomorrow? Can it be staged with one or two characters in one place? Return JSON:
{{"pick": <index>, "why": "...", "fix": "the one change that would make it better"}}""")
    best = dict(ideas[int(choice["pick"])], note=choice.get("fix", ""), why=choice.get("why", ""))
    log(f"  chosen: {best['title']} - {best['logline']}\n  critic: {best['why']}")
    return best


def write(agent: Agent, brief: str, idea: dict, options: dict, rounds: int = 3, log=print) -> dict:
    rules = f"Installed voices: {', '.join(VOICES)} (a = American, b = British, f/m = female/male).\nEffects: {', '.join(score.EFFECTS)}.\nUse aspect {options['aspect']!r} and look {options['look']!r}. Aim for {options['seconds']} seconds in total, silences included."
    play = agent.ask_json(f"""{guide('writing')}

{rules}

# Task
Brief: {brief!r}
Write the full screenplay for this idea, taking the critic's note:
{json.dumps(idea, indent=1)}""")
    for n in range(rounds):
        notes = screenplay.lint(play)
        broken = [x for x in notes if x.level == "error"]
        verdict = {"score": 0, "notes": []} if broken else agent.ask_json(f"""You are a ruthless story editor. You did not write this, and praise is useless to the writer.

{json.dumps(play, indent=1)}

Read it as a stranger scrolling at midnight. Score it out of 10, where 8 means you would send it to a friend. Name at
most five problems, worst first, each with the exact shot or line and a concrete replacement. Look for: a soft first
line, feelings said aloud, lines the picture already tells, a turn that was not planted, an ending that explains itself,
three lines in a row with the same music to them. Return JSON: {{"score": n, "notes": ["..."]}}""")
        log(f"  draft {n + 1}: {verdict['score']}/10, {len(notes)} lint notes")
        if not broken and not notes and verdict["score"] >= PASS:
            break
        play = agent.ask_json(f"""{guide('writing')}

{rules}

# Task
Rewrite this screenplay to fix the notes. Keep what works. Return the complete JSON.

Notes from the linter:
{chr(10).join(map(str, notes)) or '(none)'}

Notes from the editor:
{json.dumps(verdict['notes'], indent=1)}

{json.dumps(play, indent=1)}""")
    screenplay_errors = [x for x in screenplay.validate(play) if x.level == "error"]
    if screenplay_errors:
        raise screenplay.ScreenplayError("\n".join(map(str, screenplay_errors)))
    return play


def hands(film: Path) -> list[str]:
    """The director may read the project, write in the film's folder and render stills. Nothing else."""
    home = film.relative_to(ROOT).as_posix()
    return ["Read", "Glob", "Grep", f"Write(/{home}/**)", f"Edit(/{home}/**)", f"Bash({sys.executable} -m flick stills:*)"]


def sources(film: Path) -> dict[str, str]:
    """The director's own files, as text."""
    return {p.relative_to(film).as_posix(): p.read_text(encoding="utf-8") for p in sorted(film.rglob("*.js")) if "build" not in p.parts}


def work(agent: Agent, film: Path, task: str, minutes: int, log=print) -> None:
    """Send the director to work, and check that work was done.

    An agent can end its turn having only described what it will do. The files
    are the evidence, so nothing changed means it goes back.
    """
    before, prompt = sources(film), f"{guide('directing', film)}\n\n# Task\n{task}"
    diary = film / "build" / "director.log"
    for attempt in range(3):
        reply = agent.ask(prompt, hands(film), minutes)
        with diary.open("a", encoding="utf-8") as f:
            f.write(f"--- attempt {attempt + 1}\n{reply}\n")
        if sources(film) != before:
            return
        log("  the director changed nothing; sending it back")
        prompt = f"""{guide('directing', film)}

# Task
{task}

Your last turn ended without changing a single file. You said:
{reply[-1500:]}

Do the work now, in this turn, in the foreground: edit the files, render stills, open the sheet, correct, repeat.
Do not stop to report a plan."""
    raise RuntimeError(f"the director made no changes in three attempts; see {diary}")


def stage(agent: Agent, film: Path, minutes: int = 90, log=print) -> None:
    log("  the director is building the scene (this is the long part)")
    work(agent, film, f"""Direct the film in `{film.relative_to(ROOT)}`. The screenplay is `screenplay.json` there; the recorded timeline is
`build/timeline.json`. Write `scene.js` and the files it needs, then render stills and keep improving until every shot
would survive a full pass of the checks above. Finish with a one-paragraph summary.""", minutes, log)
    if not (film / "scene.js").exists():
        raise RuntimeError("the director finished without writing scene.js")


def review(agent: Agent, film: Path, log=print) -> dict:
    sheets = produce.review_sheets(film)
    verdict = agent.ask_json(f"""You are the last person to see this film before it is posted. You did not make it.

Open each of these contact sheets and look at every frame (time order, left to right, the time is on each frame):
{chr(10).join(str(s) for s in sheets)}
Screenplay: {film / 'screenplay.json'}

Judge only what you can see. Score each out of 10: hook (frame one stops a thumb), clarity (you can follow the story
muted), acting (faces and bodies change with the feeling), craft (no clipping, floating, cropping, unreadable darkness,
covered captions), memorable (one image you would remember tomorrow). Then list up to eight fixes, worst first, each with
its time and what to change. Return JSON:
{{"scores": {{"hook": n, "clarity": n, "acting": n, "craft": n, "memorable": n}}, "fixes": ["12.4s: ..."]}}""", ["Read", "Glob"], 20)
    (film / "build" / "review.json").write_text(json.dumps(verdict, indent=1), encoding="utf-8")
    log("  " + "  ".join(f"{k} {v}" for k, v in verdict["scores"].items()) + f"  ({len(verdict['fixes'])} fixes)")
    return verdict


def fix(agent: Agent, film: Path, verdict: dict, minutes: int = 60, log=print) -> None:
    work(agent, film, f"""The film in `{film.relative_to(ROOT)}` came back from review. Fix these, worst first. Render stills at each time to
confirm the fix, and make sure nothing next to it broke. Reframe, re-block or rebuild a character if that is what it
takes; small nudges rarely fix a low score.

Scores out of 10: {json.dumps(verdict['scores'])}
{json.dumps(verdict['fixes'], indent=1)}""", minutes, log)


def polish(agent: Agent, film: Path, rounds: int, log=print) -> dict:
    """Review and fix until it passes or rounds run out. Keeps the best version seen, not the last."""
    best = None
    for n in range(rounds + 1):
        verdict = review(agent, film, log)
        total = sum(verdict["scores"].values())
        if best is None or total > best[0]:
            best = (total, verdict, sources(film))
        if min(verdict["scores"].values()) >= PASS or not verdict["fixes"] or n == rounds:
            break
        fix(agent, film, verdict, log=log)
    _, verdict, files = best
    for name, text in files.items():
        (film / name).write_text(text, encoding="utf-8")
    (film / "build" / "review.json").write_text(json.dumps(verdict, indent=1), encoding="utf-8")
    if min(verdict["scores"].values()) < PASS:
        weak = ", ".join(f"{k} {v}" for k, v in verdict["scores"].items() if v < PASS)
        log(f"  ! below the bar ({weak}). Not ready to post; run make --resume {film.name} to keep working on it")
    return verdict


def make(brief: str, options: dict, agent: Agent | None = None, log=print) -> Path:
    agent = agent or Agent()
    films = ROOT / "films"
    if options.get("film"):
        film = Path(options["film"]).resolve()
    else:
        log("1/6 pitch")
        idea = pitch(agent, brief, log)
        film = films / slug(idea["title"])
        while film.exists():
            film = film.with_name(film.name + "-2")
        (film / "build").mkdir(parents=True)
        (film / "build" / "idea.json").write_text(json.dumps({"brief": brief, "idea": idea, "options": options}, indent=1), encoding="utf-8")
    script = film / "screenplay.json"
    if not script.exists():
        log("2/6 write")
        saved = json.loads((film / "build" / "idea.json").read_text(encoding="utf-8"))
        script.write_text(json.dumps(write(agent, saved["brief"], saved["idea"], saved["options"], log=log), indent=2), encoding="utf-8")
    log("3/6 perform")
    produce.perform(film, log=log)
    if not (film / "scene.js").exists():
        log("4/6 stage")
        stage(agent, film, log=log)
    log("5/6 review")
    polish(agent, film, options.get("rounds", 3), log)
    log("6/6 render")
    return produce.render(film, log=log)
