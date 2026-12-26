# The studio in your browser

```bash
python -m flick web                 # opens http://127.0.0.1:4747
python -m flick web --port 5000     # another port
python -m flick web --no-open       # only print the address

# Linux and macOS: make it one word, `flick`, from any folder
ln -s "$PWD/scripts/flick" ~/.local/bin/flick
```

Keep the terminal open while you use it; Ctrl-C closes the studio. Nothing extra to install.

## Making a film

Type an idea and press **Make film**. Beside the box you choose the kind of film, its shape and length, its look (toy world, soft 3D or flat cartoon), how much care is
taken, and the model. While it works you see the plan with the minutes left, the script line by line as it is written, the
frames as they are checked, and every step the agent takes. **Stop** keeps what is done, and **Carry on** continues from there.

### Your own script

Paste it into the same box. Flick sees that it is a script when at least three lines look like this, or when you say that it is one ("here is my narration, word for word:"):

```text
At a bus stop, very deadpan.

Snail: You're early.
Postman (tired): The bus is late.
Snail: I've been walking here since March.
```

Nothing you wrote is changed, left out or added to; the first line of the activity says "your script, word for word". What is in brackets, and anything that is not a
spoken line, is taken as a direction. The film is as long as your words need. Very long sentences are spoken in two breaths. If you would rather have help, say so:
"make this funnier:" turns it back into an idea that Flick may rewrite.

## Changing a film

| Tab | What it is for |
|---|---|
| Talk | Say what should change, or ask why. You can send several; they wait their turn |
| Script | Click a line to hear it. The pencil changes its words or its feeling, and only that line is recorded again |
| Notes | What you asked for, the director's own score, what it fixed, and where the facts come from |

After a change Flick draws a quick half-size version, so you see the result soon. Press **Full quality** when you are happy, or
change this under Settings. The menu beside **Save video** takes back changes and moves a film to the trash (`.flick/trash`).

Keys: space plays and pauses, the arrows jump two seconds, `f` is full screen, `m` is mute.

## Accounts

Flick thinks with an agent that is installed on your computer. In **Settings, Accounts** you can:

| Agent | Sign in | API key |
|---|---|---|
| Claude Code | With your Claude account | Kept in `.flick/keys.json`, readable only by you |
| Codex | With your ChatGPT account | Given to Codex, which keeps it |
| OpenCode | With providers that offer it | Given to OpenCode, which keeps it, one per provider |

With both a Claude account and a key, you choose which one pays. An `ANTHROPIC_API_KEY` in your environment is not used unless you
choose it. A key is never shown again, logged or sent anywhere except to the company it belongs to.

Claude Code and OpenCode have been tested live. Codex follows its documentation, but has not been tested against a real install.

## Who can reach it

The studio listens on `127.0.0.1`, so other machines cannot open it. Other websites in your browser cannot use it either: it checks
the address and origin of each request, and every change needs a token that only its own page has.

## What the agent can reach

Whatever is typed in the chat goes to a model, so the model is given nothing to misuse. This holds for Claude Code, Codex and OpenCode:

- **No files, no shell.** The agent is handed the film as text and answers with text. It cannot read your project, your keys or your disk.
  It may search the web; a connector is there only if you switched it on.
- **Its tools are Flick's own.** It can look at this film and listen to it, search the model library, run the film's checks, read Flick's guides and
  the skills you installed, ask helpers, write its steps down, and add a sentence to `FLICK.md`. None of them takes a path or a command. [The loop](harness.md).
- **Only public pages.** It can open a web address, but not one on this computer or in your home network, and what a page says is not an order.
- **Pictures are drawn again.** What you drop into the chat arrives as a new, plain JPEG; the browser never sends a path.
- **A change is data.** The agent proposes a change, and Flick checks it: only this film, only the fields a film has. Anything else is refused.
- **Film code stays in the film.** A film's own `scene.js` is drawn in a browser that cannot reach the internet, other programs on your
  computer, or files outside the film.
- **Errors keep their paths.** File paths and stack traces go to the terminal, not to the page.

A Codex version whose tools Flick cannot switch off is refused. Two limits to know: a model can still be talked into writing something
silly in *this* film (Undo takes it back), and a connector you switch on can do whatever that connector can do.

## Pip

Pip is made by Flick itself. `python flick/web/crew/make.py` renders the acts again from the little film in `flick/web/crew`:
once on a dark floor and once on a light one, and the difference becomes transparency, so Pip can stand on any backdrop.
