"""Talk to whichever coding agent is installed: Claude Code or OpenCode.

Using the CLI means Flick never touches an API key, and the director can read
files and look at its own rendered frames.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class AgentError(RuntimeError):
    pass


class Agent:
    def __init__(self, backend: str | None = None, model: str | None = None):
        self.backend = backend or os.environ.get("FLICK_AGENT") or next((b for b in ("claude", "opencode") if shutil.which(b)), None)
        if self.backend not in ("claude", "opencode"):
            raise AgentError("no agent found; install Claude Code or OpenCode, or set FLICK_AGENT")
        self.model = model or os.environ.get("FLICK_MODEL")

    def command(self, hands: list[str] | None) -> list[str]:
        """hands: tools the agent may use. None means it can only think and answer."""
        if self.backend == "opencode":
            return ["opencode", "run", *(["-m", self.model] if self.model else [])]
        cmd = ["claude", "-p", "--output-format", "json", *(["--model", self.model] if self.model else [])]
        if hands is None:
            return [*cmd, "--tools", ""]
        return [*cmd, "--permission-mode", "acceptEdits", "--allowedTools", ",".join(hands)]

    def ask(self, prompt: str, hands: list[str] | None = None, minutes: int = 15) -> str:
        try:
            done = subprocess.run(self.command(hands), input=prompt, capture_output=True, text=True, cwd=ROOT, timeout=minutes * 60)
        except subprocess.TimeoutExpired as e:
            raise AgentError(f"{self.backend} did not answer within {minutes} minutes") from e
        if self.backend == "claude":
            try:
                reply = json.loads(done.stdout)
            except json.JSONDecodeError:
                raise AgentError(f"claude failed: {(done.stderr or done.stdout)[-800:]}") from None
            if reply.get("is_error") or done.returncode:
                raise AgentError(f"claude failed: {reply.get('result') or reply.get('subtype')}")
            return reply.get("result", "")
        if done.returncode:
            raise AgentError(f"opencode failed: {done.stderr[-800:]}")
        return done.stdout

    def ask_json(self, prompt: str, hands: list[str] | None = None, minutes: int = 15):
        reply = self.ask(prompt + "\n\nReply with the JSON only, no commentary.", hands, minutes)
        try:
            return parse_json(reply)
        except ValueError as e:
            fixed = self.ask(f"This was meant to be valid JSON but is not ({e}). Return it corrected, JSON only.\n\n{reply}", None, minutes)
            return parse_json(fixed)


def parse_json(text: str):
    """The outermost JSON value in a reply, with or without a code fence."""
    fenced = re.search(r"```(?:json)?\s*\n(.*?)```", text, re.S)
    body = fenced.group(1) if fenced else text
    start = min((i for i in (body.find("{"), body.find("[")) if i >= 0), default=-1)
    if start < 0:
        raise ValueError("no JSON in the reply")
    return json.JSONDecoder().raw_decode(body[start:])[0]
