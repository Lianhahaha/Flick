# The agent

Flick's chat works the way a coding agent does, with a film where the code would be. You say what you want; it looks, changes, checks what came of it and
mends that, until it can answer. It works the same with Claude Code, Codex and OpenCode, in the browser and in the terminal.

```text
you ask -> it looks at frames, searches, reads up -> it changes the plan -> Flick checks it and shows it the new frames
                         ^                                                              |
                         +------------------- not right yet ----------------------------+-> right: it answers you
```

## What it can do

| Tool | What it is for |
|---|---|
| look | See frames of the film: a shot, a line, a second, or all of it on one page |
| find | Search [more than 1,300 models](licensing.md) by what they are |
| check | What the film's own checks complain about |
| learn | Read one of Flick's guides before a big change: camera, worlds, script, directing, colour, sound, motion |
| steps | Write down what it will do and tick it off; you see the list |
| remember | Put a sentence into `FLICK.md` when you say what you always want |

A change is checked before it is kept. If it does not play, the film stays as it was and the agent hears why. After three changes that do not play, or
fourteen turns, it has to stop. There is no tool for files, programs or the internet: [what the agent can reach](web.md#what-the-agent-can-reach).

## What you can type

| | |
|---|---|
| `/plan make the ending sadder` | It looks and tells you what it would do. Nothing changes until you say so |
| `/fix` `/dress` `/shoot-better` `/punch-up` `/review` | Saved requests: mend faults, fill bare places, better angles, livelier lines, an honest opinion |
| `# never a narrator in rhyme` | Remembered for every film |
| `/rewind` | Go back to before any change; in the browser it is under the three dots |
| `/undo` | Take back the last change |
| `/memory` `/clear` | In the terminal: read `FLICK.md`, or start a new conversation. In the browser `FLICK.md` is under Settings, Every film |

## Your own commands

Put a text file in `commands/`, next to `films/`. Its name is the command, its first line says what it is for, and `$ARGUMENTS` is what you type after it:

```markdown
# Make it rain
Let it rain in $ARGUMENTS: wet ground, umbrellas for the crowd, a grey sky. Keep the faces easy to see.
```

`commands/rain.md` is then `/rain shot 3`. `commands/` and `FLICK.md` stay on your computer; Git leaves them out.
