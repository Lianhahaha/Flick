# Security policy

## Supported versions

Flick is a prototype. Security fixes are applied to `main` only.

## Reporting a vulnerability

Please do **not** open a public issue for a vulnerability.

Use GitHub's private security advisory flow:

<https://github.com/Lianhahaha/Flick/security/advisories/new>

Include:

- what you found,
- how to reproduce it,
- which version/commit you tested,
- any suggested fix.

This is a volunteer project; response times are best effort.

## Scope

Relevant areas:

- the studio's local server and what it lets a web page do,
- what the Claude Code, OpenCode and Codex sessions are allowed to do,
- prompt-injection paths through reference videos, transcripts, subtitles, and
  generated assets,
- secret handling (`.flick/keys.json`),
- dependency and model supply-chain issues.

## Important context

- The agent gets the film as text and answers with text. It has no files and no shell; see [the web studio](docs/web.md) for what holds it back.
- A film's `scene.js` was written by a model. It is drawn in a browser page that can reach nothing but the film itself. Treat films from other
  people as untrusted input all the same.
- The studio listens on `127.0.0.1`. Do not expose it to the internet.
- API keys belong in `.flick/keys.json`, which Git ignores, never in the repo.
