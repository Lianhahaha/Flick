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
| watch | See movement: eight frames, close together, for a walk, a fall or a cut |
| listen | How long and how fast every line is, what a listener understood, and the sounds |
| find | Search [more than 1,300 models](licensing.md) by what they are |
| check | What the film's own checks complain about |
| learn | Read one of Flick's guides before a big change: camera, worlds, script, directing, colour, sound, motion |
| your skills | Read a skill you have installed for Claude Code, Codex or OpenCode, or put in `skills/` |
| the web | Search it, with the agent's own search, and open a public page you name or it found |
| your connectors | The MCP servers you switched on under Settings, also while you talk |
| helpers | Send up to three others out at the same time, each with the film in front of them. They advise; it makes the changes |
| ask | Put a question to you, with answers to press |
| steps | Write down what it will do and tick it off; you see the list |
| remember | Put a sentence into `FLICK.md` when you say what you always want |

A change is checked before it is kept. If it does not play, the film stays as it was and the agent hears why. After three changes that do not play, or
fourteen turns, it has to stop.

The one thing it does not have from a coding agent is your computer: no files, no shell. Whoever types in the chat can reach the film and nothing else.
[What the agent can reach](web.md#what-the-agent-can-reach).

## Show it something

Drop, paste or choose up to four pictures or notes in the browser, or write `@picture.png` in the terminal: "make the light like this". It sees the
picture and works from it; the picture does not go into the film.

## It remembers the talk

Close Flick, come back tomorrow, and the talk about a film goes on where it was, for a week, as long as you stay with the same model. `/clear` in the
terminal begins a new one.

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
