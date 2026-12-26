"""Original music and sound effects, synthesised to picture.

No samples, so nothing to license. Every mood below is an arrangement of the
same key and the same theme: when the lullaby from the first quiet scene comes
back at the end with strings under it, that is the story being told twice.
"""

from __future__ import annotations

import difflib
import re

import numpy as np

from flick.timeline import cue_time

SR = 48000
NOTES = {"C": 0, "C#": 1, "Db": 1, "D": 2, "Eb": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "Ab": 8, "A": 9, "Bb": 10, "B": 11}

# Theme: (beat, scale degree, length). Degrees are in the major scale, 7 = octave.
LULLABY = [(0, 4, 1.5), (1.5, 2, .5), (2, 4, 1), (3, 7, 1), (4, 6, 1.5), (5.5, 5, .5), (6, 4, 2),
           (8, 3, 1.5), (9.5, 2, .5), (10, 3, 1), (11, 5, 1), (12, 4, 1.5), (13.5, 2, .5), (14, 1, 2)]
MAJOR, MINOR = [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10]

# Chords are (root semitone, quality). Each lasts four beats.
MOODS = {
    "silence":  dict(chords=[], bpm=66, scale=MAJOR),
    "dread":    dict(chords=[(0, "m"), (0, "m"), (-4, "M"), (1, "M")], bpm=60, scale=MINOR, drone=.9, pulse=.35),
    "mischief": dict(chords=[(0, "m"), (5, "m"), (7, "M"), (0, "m")], bpm=104, scale=MINOR, pluck=.8, drone=.25),
    "action":   dict(chords=[(0, "m"), (-4, "M"), (3, "M"), (-2, "M")], bpm=132, scale=MINOR, strings=.9, pulse=1., drone=.7),
    "tender":   dict(chords=[(0, "M9"), (-3, "m7"), (5, "M9"), (7, "s")], bpm=66, scale=MAJOR, piano=.8, pad=.45, theme=.75),
    "wonder":   dict(chords=[(0, "M9"), (4, "m7"), (5, "M9"), (7, "s")], bpm=66, scale=MAJOR, box=.8, pad=.6, theme=.0, boxtheme=.8),
    "longing":  dict(chords=[(-3, "m7"), (5, "M9"), (0, "M"), (7, "s")], bpm=62, scale=MAJOR, piano=.75, pad=.5, cello=.7),
    "grief":    dict(chords=[(-3, "m"), (2, "m7"), (5, "M9"), (-5, "s")], bpm=56, scale=MAJOR, piano=.6, pad=.35, cello=.9),
    "hope":     dict(chords=[(5, "M9"), (7, "s"), (0, "M9"), (-3, "m7")], bpm=66, scale=MAJOR, piano=.8, pad=.8, strings=.45, theme=.8, boxtheme=.35),
    "triumph":  dict(chords=[(0, "M"), (7, "M"), (-3, "m"), (5, "M")], bpm=96, scale=MAJOR, piano=.8, pad=.8, strings=1., pulse=.6, theme=.9),
}
QUALITY = {"M": [0, 7, 12, 16], "m": [0, 7, 12, 15], "M9": [0, 7, 14, 16], "m7": [0, 7, 10, 15], "s": [0, 7, 12, 17]}


def hz(note: float) -> float:
    return 440.0 * 2 ** ((note - 69) / 12)


def span(seconds: float) -> np.ndarray:
    return np.arange(max(1, int(seconds * SR))) / SR


def band(noise: np.ndarray, low: float, high: float) -> np.ndarray:
    """Band-limit with soft edges, in one FFT."""
    f = np.fft.rfftfreq(len(noise), 1 / SR)
    gain = 1 / (1 + (low / np.maximum(f, 1)) ** 4) / (1 + (f / high) ** 4)
    return np.fft.irfft(np.fft.rfft(noise) * gain, len(noise))


def unit(x: np.ndarray) -> np.ndarray:
    return x / max(np.abs(x).max(), 1e-9)


def fade(x: np.ndarray, attack: float, release: float) -> np.ndarray:
    n = len(x)
    a, r = min(n, max(1, int(attack * SR))), min(n, max(1, int(release * SR)))
    x = x.copy()
    x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    x[-r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    return x


# ---------------------------------------------------------------- instruments

def piano(note: float, velocity: float, rng) -> np.ndarray:
    """Felt piano: dark, inharmonic, with a little hammer and key noise."""
    f, t = hz(note), span(min(6.0, 2.2 + 220 / hz(note)))
    out = np.zeros_like(t)
    for k in range(1, 13):
        partial = f * k * np.sqrt(1 + 0.00035 * k * k)
        if partial > 9000:
            break
        amount = np.exp(-k * (0.62 - 0.22 * velocity)) * (0.6 + 0.4 * abs(np.sin(np.pi * k / 8)))
        decay = 0.42 + 0.23 * k * (f / 260) ** 0.5
        for detune in (-0.35, 0.3):
            out += amount * np.exp(-t * decay) * np.sin(2 * np.pi * (partial + detune * 0.6) * t + rng.random() * 0.4)
    felt = band(rng.standard_normal(len(t)), 90, 900) * np.exp(-t * 55) * 1.1
    return fade(unit(out) * 0.9 + felt * 0.14, 0.006, 0.3) * velocity


def music_box(note: float, velocity: float, rng) -> np.ndarray:
    f, t = hz(note), span(3.2)
    out = sum(a * np.exp(-t * d) * np.sin(2 * np.pi * f * r * t)
              for r, a, d in ((1, 1, 1.5), (2.01, .22, 3.2), (3.93, .25, 6), (6.9, .12, 14), (10.2, .06, 22)))
    tick = band(rng.standard_normal(len(t)), 2500, 9000) * np.exp(-t * 260)
    return fade(unit(out) + tick * 0.12, 0.001, 0.4) * velocity


def pluck(note: float, velocity: float, rng) -> np.ndarray:
    """Pizzicato."""
    f, t = hz(note), span(0.9)
    out = sum(np.exp(-k * 0.5) * np.exp(-t * (5 + 2.8 * k)) * np.sin(2 * np.pi * f * k * t) for k in range(1, 10))
    return fade(unit(out), 0.002, 0.15) * velocity


def bowed(note: float, seconds: float, velocity: float, rng, players: int = 5, dark: float = 1.0) -> np.ndarray:
    """String section: detuned players, late vibrato, bow noise."""
    f, t = hz(note), span(seconds + 0.9)
    out = np.zeros((2, len(t)))
    for p in range(players):
        wobble = 0.0035 * np.minimum(1, t / 0.9) * np.sin(2 * np.pi * (4.7 + rng.random() * 1.1) * t + rng.random() * 6)
        phase = 2 * np.pi * np.cumsum(f * (1 + (rng.random() - 0.5) * 0.005 + wobble)) / SR + rng.random() * 6
        voice = np.zeros_like(t)
        for k in range(1, int(min(16, 7000 / f)) + 1):
            body = 1 + 0.8 * np.exp(-((f * k - 480) / 260) ** 2) + 0.5 * np.exp(-((f * k - 1500) / 500) ** 2)
            voice += body * np.exp(-k * 0.11 * dark) / k * np.sin(k * phase)
        side = (p + 0.5) / players
        out[0] += voice * np.cos(side * np.pi / 2)
        out[1] += voice * np.sin(side * np.pi / 2)
    bow = band(rng.standard_normal(len(t)), 1500, 5000) * 0.02
    out = out / max(np.abs(out).max(), 1e-9) + bow
    return np.stack([fade(c, min(0.5, seconds * 0.35), 0.8) for c in out]) * velocity


def pad(notes: list[float], seconds: float, rng) -> np.ndarray:
    """Slow, breathing, mostly fundamental; sits behind a voice."""
    t = span(seconds + 2.5)
    out = np.zeros((2, len(t)))
    for note in notes:
        for side in (0, 1):
            for detune in (-0.0022, 0.0016):
                f = hz(note) * (1 + detune * (1 if side else -1))
                swell = 0.8 + 0.2 * np.sin(2 * np.pi * (0.11 + rng.random() * 0.08) * t + rng.random() * 6)
                out[side] += swell * (np.sin(2 * np.pi * f * t + rng.random() * 6) + 0.22 * np.sin(4 * np.pi * f * t)
                                      + 0.08 * np.sin(6 * np.pi * f * t))
    return np.stack([fade(c, 1.4, 2.4) for c in out / (len(notes) * 2.2)])


def drone(note: float, seconds: float, rng) -> np.ndarray:
    t = span(seconds + 1.5)
    f = hz(note)
    beat = 1 + 0.35 * np.sin(2 * np.pi * 0.17 * t)
    low = np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.006 * t) + 0.35 * beat * np.sin(2 * np.pi * f * 2.003 * t)
    air = band(rng.standard_normal(len(t)), 120, 420) * 0.9
    return np.stack([fade(low * 0.4 + air * s, 1.0, 1.4) for s in (0.30, 0.36)])


def drum(velocity: float, rng) -> np.ndarray:
    t = span(0.8)
    body = np.sin(2 * np.pi * (48 * t + 34 * (1 - np.exp(-t * 26)) / 26)) * np.exp(-t * 7)
    return (body + band(rng.standard_normal(len(t)), 100, 1800) * np.exp(-t * 45) * 0.5) * velocity


# ---------------------------------------------------------------- effects

def fx(name: str, rng) -> np.ndarray:
    """One mono effect, peak 1."""
    def noise(t):
        return rng.standard_normal(len(t))

    if name == "impact":
        t = span(2.6)
        x = np.sin(2 * np.pi * (34 * t + 70 * (1 - np.exp(-t * 12)) / 12)) * np.exp(-t * 2.4) + band(noise(t), 60, 2400) * np.exp(-t * 16) * 1.2
    elif name == "sub_drop":
        t = span(2.4)
        x = np.sin(2 * np.pi * (30 * t + 50 * (1 - np.exp(-t * 2.2)) / 2.2)) * np.exp(-t * 1.1)
    elif name in ("creak", "creak_soft"):
        # A door is stick-slip: irregular ticks ringing the wood, speeding up then down.
        t = span(1.9 if name == "creak" else 1.4)
        u = t / t[-1]
        rate = 26 + 78 * np.sin(np.pi * u) ** 1.5 + 12 * np.sin(2 * np.pi * 2.3 * t) + band(noise(t), 1, 9) * 90
        phase = np.cumsum(np.clip(rate, 8, 200)) / SR
        ticks = (np.diff(np.floor(phase), prepend=0) > 0) * (0.6 + 0.4 * rng.random(len(t)))
        ring = span(0.06)
        body = sum(a * np.sin(2 * np.pi * f * ring) * np.exp(-ring * d) for f, a, d in ((410, 1, 60), (870, .8, 80), (1490, .5, 110), (2650, .3, 150)))
        x = np.convolve(ticks, body)[: len(t)] * np.sin(np.pi * u) ** 0.6
    elif name == "bone_clicks":
        t = span(1.2)
        x = np.zeros_like(t)
        for at in np.cumsum(rng.uniform(0.035, 0.17, 10)):
            i = int(at * SR)
            if i >= len(t):
                break
            r = t[: len(t) - i]
            x[i:] += rng.uniform(.4, 1) * np.sin(2 * np.pi * rng.uniform(900, 2300) * r) * np.exp(-r * 190) + band(noise(r), 1500, 7000) * np.exp(-r * 300)
    elif name == "riser":
        t = span(1.5)
        u = t / t[-1]
        x = band(noise(t), 300, 5000) * u**3 + np.sin(2 * np.pi * np.cumsum(90 + 420 * u**2) / SR) * u**2.5 * 0.5
    elif name == "whoosh":
        t = span(0.95)
        u = t / t[-1]
        x = (band(noise(t), 120, 900) * np.sin(np.pi * u) ** 2 * 1.3 + band(noise(t), 900, 5000) * np.exp(-((u - .55) / .13) ** 2)) + 0.5 * np.sin(2 * np.pi * 42 * t) * np.sin(np.pi * u)
    elif name == "roar":
        # Three throats, roughened by sub-harmonic flutter, through moving vowels.
        t = span(1.9)
        u = t / t[-1]
        env = np.minimum(1, t / 0.07) * (1 - u) ** 0.7
        glide = 1.35 - 0.6 * u + 0.18 * np.exp(-((u - .16) / .12) ** 2)
        x = np.zeros_like(t)
        for base, amount in ((62, 1.0), (93, .7), (47, .8)):
            jitter = 1 + 0.05 * unit(band(noise(t), 4, 40))
            phase = np.cumsum(base * glide * jitter) / SR
            saw = 2 * (phase % 1) - 1
            flutter = 0.55 + 0.45 * np.sign(np.sin(2 * np.pi * phase / 2 + 0.6 * unit(band(noise(t), 10, 60))))
            x += amount * saw * flutter
        x += band(noise(t), 200, 3500) * (0.6 + 0.4 * np.sin(2 * np.pi * 31 * t))
        x = band(x, 380, 1050) * 1.6 + band(x, 1200, 2600) * 0.9 + band(x, 35, 220) * 1.3
        x = np.tanh(unit(x) * 3.4) * env
    elif name in ("slam", "door_close"):
        t = span(1.2)
        hard = name == "slam"
        x = np.sin(2 * np.pi * 72 * t) * np.exp(-t * 13) + band(noise(t), 100, 5000 if hard else 1300) * np.exp(-t * (30 if hard else 42)) * 1.6
        if hard:
            for at in (0.07, 0.13, 0.2):
                i = int(at * SR)
                x[i:] += band(noise(t), 500, 3500)[: len(t) - i] * np.exp(-t[: len(t) - i] * 60) * 0.35
        else:
            i = int(0.11 * SR)
            x[i:] += np.sin(2 * np.pi * 1900 * t[: len(t) - i]) * np.exp(-t[: len(t) - i] * 130) * 0.35
    elif name == "rustle":
        t = span(0.9)
        grain = np.clip(band(noise(t), 3, 22), 0, None)
        x = band(noise(t), 1400, 8000) * unit(grain) * np.sin(np.pi * t / t[-1])
    elif name == "wind":
        t = span(8.0)
        x = band(noise(t), 180, 900) * (0.55 + 0.45 * np.sin(2 * np.pi * 0.21 * t - 1)) * np.sin(np.pi * t / t[-1]) ** 0.5
    elif name == "shimmer":
        t = span(3.6)
        x = np.zeros_like(t)
        for i, note in enumerate((86, 90, 93, 98, 102, 105)):
            j = int(i * 0.07 * SR)
            x[j:] += np.sin(2 * np.pi * hz(note) * t[: len(t) - j]) * np.exp(-t[: len(t) - j] * 1.7) * 0.8**i
    elif name == "heartbeat":
        t = span(2.4)
        x = np.zeros_like(t)
        for at, v in ((0, 1), (.26, .7), (1.05, .85), (1.31, .6)):
            j = int(at * SR)
            r = t[: len(t) - j]
            x[j:] += v * np.sin(2 * np.pi * (44 * r + 24 * (1 - np.exp(-r * 30)) / 30)) * np.exp(-r * 15)
    elif name == "thump_soft":
        t = span(0.7)
        x = np.sin(2 * np.pi * (44 * t + 26 * (1 - np.exp(-t * 24)) / 24)) * np.exp(-t * 9)
    elif name == "pop":
        t = span(0.16)
        x = np.sin(2 * np.pi * (520 * t + 900 * t**2)) * np.exp(-t * 34)
    elif name == "step":
        t = span(0.3)
        x = np.sin(2 * np.pi * 85 * t) * np.exp(-t * 32) + band(noise(t), 200, 1500) * np.exp(-t * 60)
    elif name == "chime":
        t = span(2.8)
        x = sum(np.sin(2 * np.pi * hz(n) * t) * np.exp(-t * d) for n, d in ((81, 1.8), (85, 2.1), (88, 2.4)))
    elif name == "tick":
        t = span(0.12)
        x = np.sin(2 * np.pi * 2300 * t) * np.exp(-t * 130) + 0.6 * np.sin(2 * np.pi * 900 * t) * np.exp(-t * 90) + band(noise(t), 2000, 8000) * np.exp(-t * 400) * 0.6
    elif name == "sneeze":
        t = span(0.95)  # a gasp in, then everything out at once
        x = band(noise(t), 1200, 5000) * np.exp(-((t - .2) / .1) ** 2) * .22
        i = int(.42 * SR)
        r = t[: len(t) - i]
        x[i:] += band(noise(r), 1500, 8000) * np.exp(-r * 9) * np.minimum(1, r / .006) + band(noise(r), 250, 1300) * np.exp(-r * 22) * 1.2
    elif name == "snore":
        t = span(2.6)
        flutter = 0.35 + 0.65 * np.clip(np.sin(2 * np.pi * (27 + 5 * np.sin(2 * np.pi * .6 * t)) * t), 0, None)
        x = band(noise(t), 90, 700) * flutter * np.clip(np.sin(np.pi * t / 1.3), 0, None) ** 1.4 + band(noise(t), 900, 3200) * np.clip(-np.sin(np.pi * t / 1.3), 0, None) ** 2 * .22
    elif name == "bell":
        t = span(3.4)
        x = sum(a * np.sin(2 * np.pi * 392 * r * t) * np.exp(-t * d) for r, a, d in ((.5, .5, .9), (1, 1, 1.3), (1.19, .7, 1.7), (1.5, .4, 2.2), (2, .6, 2.6), (2.74, .3, 4), (4.07, .2, 7)))
    elif name == "horn":
        t = span(2.0)
        x = sum(np.sin(2 * np.pi * 110 * r * k * t) / k ** 1.3 for r in (1, 1.26) for k in range(1, 9)) * np.minimum(1, t / .12)
    elif name in ("splash", "wave"):
        big = name == "wave"
        t = span(4.0 if big else 1.6)
        u = t / t[-1]
        env = np.sin(np.pi * u ** .7) ** 2 if big else np.minimum(1, t / .015) * np.exp(-t * 4)
        x = (band(noise(t), 90, 900) * 1.2 + band(noise(t), 900, 6000) * u ** .5 * .9) * env
        for at in rng.uniform(.15, .9, 0 if big else 14):  # drops coming down again
            i = int(at * SR)
            r = t[: len(t) - i]
            x[i:] += .12 * np.sin(2 * np.pi * (rng.uniform(500, 1300) * r + 1800 * r ** 2)) * np.exp(-r * 60)
    elif name in ("rumble", "thunder"):
        t = span(3.4)
        x = band(noise(t), 28, 190) * (.6 + .4 * unit(band(noise(t), .5, 6))) * np.minimum(1, t / (.5 if name == "rumble" else .02)) * np.exp(-t * .8)
        if name == "thunder":
            x = unit(x) + band(noise(t), 200, 4000) * np.exp(-t * 14) * .8
    elif name == "rope":
        # Fibres under load: dense small slips, tightening upwards.
        t = span(1.1)
        u = t / t[-1]
        slips = (rng.random(len(t)) < (60 + 260 * u) / SR) * rng.uniform(.3, 1, len(t))
        ring = span(.03)
        x = np.convolve(slips, sum(np.sin(2 * np.pi * f * ring) * np.exp(-ring * 170) for f in (260, 620, 1250)))[: len(t)] * np.sin(np.pi * u) ** .5
    elif name == "snap":
        t = span(0.5)
        x = band(noise(t), 700, 9000) * np.exp(-t * 90) + np.sin(2 * np.pi * (180 * t + 500 * (1 - np.exp(-t * 40)) / 40)) * np.exp(-t * 26) * .7
    elif name == "glass":
        t = span(1.5)
        x = band(noise(t), 2500, 12000) * np.exp(-t * 28)
        for at in np.sort(rng.uniform(0, .6, 22)):
            i = int(at * SR)
            r = t[: len(t) - i]
            x[i:] += rng.uniform(.1, .5) * np.sin(2 * np.pi * rng.uniform(2200, 7500) * r) * np.exp(-r * rng.uniform(18, 50))
    elif name == "coin":
        t = span(1.1)
        x = np.where(t < .07, np.sin(2 * np.pi * 988 * t), np.sin(2 * np.pi * 1319 * t)) * np.exp(-t * 5) + .3 * np.sin(2 * np.pi * 2638 * t) * np.exp(-t * 8)
    elif name == "bark":
        t = span(0.75)
        x = np.zeros_like(t)
        for at in (0, .34):
            i = int(at * SR)
            r = t[: len(t) - i]
            pitch = 330 + 260 * np.exp(-((r - .04) / .035) ** 2)
            saw = 2 * (np.cumsum(pitch) / SR % 1) - 1
            x[i:] += band(saw + .6 * noise(r), 450, 1700) * np.minimum(1, r / .008) * np.exp(-np.maximum(0, r - .06) * 28)
    elif name == "gallop":
        # Four hooves and a breath, five times: three quick ones, the leading leg, and then none is down.
        t = span(2.4)
        x = np.zeros_like(t)
        for n in range(5):
            for at, loud, low in ((0, .7, 150), (.085, .85, 128), (.13, .6, 170), (.215, 1, 112)):
                i = int((n * .45 + at + rng.uniform(-.006, .006)) * SR)
                r = t[: len(t) - i]
                x[i:] += loud * rng.uniform(.85, 1) * (np.sin(2 * np.pi * (low * r + 1.6 * (1 - np.exp(-r * 60)))) * np.exp(-r * 42) + .55 * band(noise(r), 300, 2600) * np.exp(-r * 75))
    elif name == "stomp":
        # Something of many tons puts its feet down, one and then the other.
        t = span(2.6)
        x = np.zeros_like(t)
        for at, loud in ((0, 1), (1.05, .85)):
            i = int(at * SR)
            r = t[: len(t) - i]
            x[i:] += loud * (np.sin(2 * np.pi * (36 * r + 46 * (1 - np.exp(-r * 14)) / 14)) * np.exp(-r * 4.5) + band(noise(r), 40, 420) * np.exp(-r * 11) * .9 + band(noise(r), 900, 4000) * np.exp(-((r - .12) / .08) ** 2) * .07)
    elif name in ("howl", "moo"):
        wolf = name == "howl"
        t = span(3.2 if wolf else 1.9)
        u = t / t[-1]
        pitch = (330 + 330 * np.clip(u / .22, 0, 1) ** .7 - 210 * np.clip((u - .62) / .38, 0, 1) ** 1.6) * (1 + .012 * np.sin(2 * np.pi * 5.2 * t) * np.clip(u * 3 - .6, 0, 1)) if wolf else 128 + 34 * np.sin(np.pi * u ** .8) - 26 * u ** 3
        phase = 2 * np.pi * np.cumsum(pitch * (1 + .004 * unit(band(noise(t), 2, 18)))) / SR
        tones = (1, .42, .16, .05) if wolf else (.5, .8, 1, .75, .5, .42, .3, .2, .12, .08)
        x = sum(a * np.sin(phase * (k + 1)) for k, a in enumerate(tones)) + (.05 if wolf else .12) * band(noise(t), 300, 1800)
        x *= np.minimum(1, t / (.16 if wolf else .1)) * np.clip((1 - u) / (.3 if wolf else .22), 0, 1) ** 1.3 * (1 if wolf else .35 + .65 * np.clip(u / .3, 0, 1))
    elif name == "birds":
        t = span(2.6)
        x = np.zeros_like(t)
        for at in np.sort(rng.uniform(0, 2.2, 11)):
            i = int(at * SR)
            r = t[: len(t) - i]
            x[i:] += rng.uniform(.3, 1) * np.sin(2 * np.pi * rng.uniform(2600, 4300) * r + rng.uniform(4, 14) * np.sin(2 * np.pi * rng.uniform(14, 30) * r)) * np.exp(-((r - .06) / .035) ** 2)
    elif name == "boing":
        t = span(0.8)
        x = np.sin(2 * np.pi * 170 * t + 9 * np.sin(2 * np.pi * 11 * t) * np.exp(-t * 3)) * np.exp(-t * 5)
    elif name in ("slide_up", "slide_down"):
        t = span(0.7)
        u = t / t[-1] if name == "slide_up" else 1 - t / t[-1]
        x = np.sin(2 * np.pi * np.cumsum(480 + 900 * u ** 1.3 + 12 * np.sin(2 * np.pi * 6 * t)) / SR) * np.sin(np.pi * t / t[-1]) ** .4
    elif name == "sting":
        t = span(1.8)  # low brass: something has just gone wrong
        x = np.zeros_like(t)
        for at, base in ((0, 98), (.24, 73.4)):
            i = int(at * SR)
            r = t[: len(t) - i]
            x[i:] += sum(np.sin(2 * np.pi * base * k * r) / k for k in range(1, 12)) * np.minimum(1, r / .02) * np.exp(-r * (9 if not at else 2.2))
    elif name == "slash":
        t = span(0.9)
        x = band(noise(t), 1800, 9000) * np.exp(-((t - .09) / .045) ** 2) + sum(np.sin(2 * np.pi * f * t) for f in (2140, 3380, 5210)) * np.exp(-t * 7) * (t > .1) * .16
    elif name == "zap":
        t = span(0.8)
        x = np.sign(np.sin(2 * np.pi * np.cumsum(120 + 90 * unit(band(noise(t), 5, 60))) / SR)) * band(noise(t), 800, 8000) * np.exp(-t * 5)
    elif name == "fire":
        t = span(2.4)
        x = band(noise(t), 80, 700) * (.6 + .4 * unit(band(noise(t), 1, 9))) * 1.2 + band((rng.random(len(t)) < 24 / SR) * 60., 900, 7000)
        x = x * np.sin(np.pi * t / t[-1]) ** .4
    elif name == "hum":
        t = span(3.0)
        x = sum(a * np.sin(2 * np.pi * 110 * r * t) for r, a in ((1, 1), (1.004, .8), (1.5, .5), (2.003, .45), (3, .2))) * np.sin(np.pi * t / t[-1])
    elif name in ("crowd", "gasp", "cheer"):
        # Many throats, far enough away that nobody can be understood.
        t = span({"crowd": 3.0, "gasp": 1.1, "cheer": 2.8}[name])
        u = t / t[-1]
        x = np.zeros_like(t)
        for _ in range(16):
            base = rng.uniform(105, 270) * (1 + {"crowd": 0, "gasp": .25, "cheer": .35}[name] * np.sin(np.pi * np.minimum(1, u * 1.3)))
            saw = 2 * (np.cumsum(base * (1 + .05 * unit(band(noise(t), .8, 5)))) / SR % 1) - 1
            talk = np.clip(.4 + unit(band(noise(t), 1, 6)), 0, None) if name == "crowd" else 1
            f = rng.uniform(450, 1000)
            x += band(saw, f * .75, f * 1.5) * talk
        air = band(noise(t), 700, 3800)
        x = unit(x) + unit(air) * {"crowd": .05, "gasp": .8, "cheer": .4}[name]
        x = x * (np.sin(np.pi * u) ** .5 if name != "gasp" else np.sin(np.pi * u ** .6) ** 2)
    else:
        raise KeyError(f"unknown sound effect '{name}'")
    return fade(unit(x), 0.001, 0.03)


EFFECTS = ("bark", "bell", "birds", "boing", "bone_clicks", "cheer", "chime", "coin", "creak", "creak_soft", "crowd", "door_close", "fire", "gallop", "gasp",
           "glass", "heartbeat", "horn", "howl", "hum", "impact", "moo", "pop", "riser", "roar", "rope", "rumble", "rustle", "shimmer", "slam", "slash", "slide_down",
           "slide_up", "snap", "sneeze", "snore", "splash", "step", "sting", "stomp", "sub_drop", "thump_soft", "thunder", "tick", "wave", "whoosh", "wind", "zap")
ALSO = {"tick": "clock click tock switch tap typing", "chime": "ding notification phone sparkle_bell success", "shimmer": "sparkle magic twinkle glitter",
        "impact": "boom hit crash bang explosion", "whoosh": "swoosh swish swipe zoom", "thump_soft": "thud thump drop fall bump land", "pop": "bubble plop",
        "step": "footstep footsteps walk", "rustle": "paper cloth page leaves", "door_close": "door close shut", "riser": "rise build tension swell",
        "wind": "breeze air", "roar": "growl monster", "heartbeat": "heart pulse", "creak": "squeak floorboard", "bone_clicks": "crack bones",
        "bark": "dog dogs woof", "bell": "gong toll", "birds": "bird birdsong chirp seagull gull", "boing": "bounce spring", "cheer": "applause hooray", "coin": "coins money cash",
        "crowd": "murmur chatter people", "fire": "flames burning crackle", "glass": "shatter smash", "horn": "foghorn ship honk trumpet", "hum": "drone buzz", "rope": "stretch strain",
        "rumble": "earthquake quake", "slash": "sword blade slice", "sneeze": "achoo", "snore": "snoring sleep", "splash": "water", "sting": "dun gotcha", "thunder": "lightning storm",
        "wave": "waves sea ocean tide", "gallop": "hooves hoof horse horses", "howl": "wolf wolves", "moo": "cow cattle bull", "stomp": "dinosaur giant footfalls", "zap": "electric laser spark"}


def closest(name) -> str | None:
    """The effect a writer meant. None if there is nothing like it: a missing sound is better than a missing film."""
    name = re.sub(r"[^a-z]+", "_", str(name or "").lower()).strip("_")
    if name in EFFECTS:
        return name
    for part in [name, *reversed(name.split("_"))]:
        if part in EFFECTS:
            return part
        for real, words in ALSO.items():
            if part == real or part in words.split():
                return real
    return next(iter(difflib.get_close_matches(name, EFFECTS, 1, 0.75)), None)


# ---------------------------------------------------------------- mixing desk

class Track:
    def __init__(self, seconds: float):
        self.data = np.zeros((2, int(seconds * SR) + SR * 8))

    def add(self, at: float, sound: np.ndarray, gain: float = 1.0, pan: float = 0.0) -> None:
        if sound.ndim == 1:
            angle = (pan + 1) * np.pi / 4
            sound = np.stack([sound * np.cos(angle), sound * np.sin(angle)]) * 1.2
        start = max(0, int(at * SR))
        end = min(self.data.shape[1], start + sound.shape[1])
        if end > start:
            self.data[:, start:end] += sound[:, : end - start] * gain


def reverb(x: np.ndarray, seconds: float, wet: float, rng, dark: float = 3800) -> np.ndarray:
    from scipy.signal import fftconvolve
    t = span(seconds)
    tail = np.stack([band(rng.standard_normal(len(t)), 160, dark) * np.exp(-t * 6.2 / seconds) for _ in (0, 1)])
    tail[:, : int(0.012 * SR)] = 0
    tail /= np.sqrt((tail**2).sum(1, keepdims=True))
    return x + wet * np.stack([fftconvolve(x[c], tail[c])[: x.shape[1]] for c in (0, 1)])


def section(mood: str, length: float, intensity: float, tonic: int, theme, rng, turn: int) -> np.ndarray:
    """One shot's worth of music; tails ring past the cut into the next one."""
    plan = MOODS[mood]
    track = Track(length)
    if not plan["chords"]:
        return track.data
    beat = 60 / plan["bpm"]
    scale, loud = plan["scale"], 0.55 + 0.45 * intensity
    n, t = turn, 0.0
    while t < length - 0.05:
        root, quality = plan["chords"][n % len(plan["chords"])]
        hold = min(4 * beat, length - t)
        bass = tonic + root - (12 if root > 2 else 0)
        voicing = [bass + 12 + i for i in QUALITY[quality]]
        build = loud * (0.8 + 0.2 * t / max(length, 1))
        if plan.get("drone"):
            track.add(t, drone(tonic - 12 + (root if mood != "dread" else 0), hold, rng), 0.34 * plan["drone"] * build)
        if plan.get("pad"):
            track.add(t, pad([bass, *voicing], hold, rng), 0.30 * plan["pad"] * build)
        if plan.get("piano"):
            track.add(t, piano(bass, 0.6, rng), 0.26 * plan["piano"] * build, -0.2)
            for i, step in enumerate((0, 1, 2, 3, 2, 1, 2, 1)):
                at = t + (i * 0.5 + 0.02 * rng.random()) * beat
                if at < t + hold and (i or quality != "s"):
                    track.add(at, piano(voicing[step], 0.34 + 0.14 * rng.random(), rng), 0.17 * plan["piano"] * build, -0.15 + step * 0.1)
        if plan.get("box"):
            for i, step in enumerate((0, 2, 3, 2)):
                if i * beat < hold:
                    track.add(t + i * beat, music_box(voicing[step] + 12, 0.5, rng), 0.10 * plan["box"] * build, 0.3 - i * 0.15)
        if plan.get("strings"):
            if mood == "action":
                for i in range(int(hold / (beat / 2)) + 1):
                    if i * beat / 2 < hold:
                        accent = 1 if i % 3 == 0 else 0.6
                        track.add(t + i * beat / 2, bowed(voicing[0], beat * 0.28, accent, rng, 4, .7)[:, : int(beat * 0.6 * SR)], 0.2 * build)
                track.add(t, bowed(voicing[3] + 12, hold, 1, rng, 5, .8), 0.13 * build)
            else:
                for note in (voicing[1], voicing[3], voicing[2] + 12):
                    track.add(t, bowed(note, hold, 1, rng, 5, 1.5), 0.085 * plan["strings"] * build)
        if plan.get("cello"):
            track.add(t + 0.1, bowed(bass + 12 if bass < 43 else bass, hold, 1, rng, 2, 1.7), 0.13 * plan["cello"] * build, 0)
        if plan.get("pluck"):
            for i, step in enumerate((0, None, 2, 1, None, 3, 2, None)):
                if step is not None and i * beat / 2 < hold:
                    track.add(t + i * beat / 2, pluck(voicing[step], 0.8, rng), 0.2 * plan["pluck"] * build, 0.25 * (-1) ** i)
        if plan.get("pulse"):
            gaps = (0, 1, 2, 3) if mood == "action" else (0, 0.35) if mood == "dread" else (0, 2)
            for g in gaps:
                if g * beat < hold:
                    track.add(t + g * beat, drum(1.0 if g == 0 else 0.6, rng), 0.36 * plan["pulse"] * build)
        n, t = n + 1, t + 4 * beat
    for level, voice, octave in ((plan.get("theme"), piano, 12), (plan.get("boxtheme"), music_box, 24)):
        if level:
            for at, degree, _ in theme:
                if at * beat < length - 0.2:
                    note = tonic + 12 + octave + scale[degree % 7] + 12 * (degree // 7)
                    track.add(at * beat, voice(note, 0.62, rng), 0.24 * level * loud, 0.1)
    return track.data


def compose(timeline: dict) -> np.ndarray:
    rng = np.random.default_rng(11)
    tonic = 36 + (NOTES[timeline.get("key", "D")] if NOTES[timeline.get("key", "D")] < 8 else NOTES[timeline["key"]] - 12)
    theme = timeline.get("theme") or LULLABY
    track = Track(timeline["duration"])
    shots, i, turn = timeline["shots"], 0, 0
    while i < len(shots):
        # Neighbouring shots in one mood are one phrase; the music ignores that cut.
        j = i
        while j + 1 < len(shots) and shots[j + 1]["mood"] == shots[i]["mood"]:
            j += 1
        start, length = shots[i]["start"], shots[j]["end"] - shots[i]["start"]
        music = section(shots[i]["mood"], length, max(s["intensity"] for s in shots[i:j + 1]), tonic, theme, rng, turn)
        tail = int((length + (0.25 if shots[i]["mood"] == "action" else 2.2)) * SR)
        music = np.stack([fade(c[:tail], 0.01, 0.2 if shots[i]["mood"] == "action" else 2.0) for c in music])
        track.add(start, music)
        i = j + 1
    return reverb(track.data, 2.8, 0.42, rng)


def bed(name: str, seconds: float, rng) -> np.ndarray:
    """What a place sounds like when nothing happens: two sides that never repeat, peak 1."""
    t = span(seconds)
    slow = lambda low, high: unit(band(rng.standard_normal(len(t)), low, high))
    out = []
    for _ in (0, 1):
        noise = rng.standard_normal(len(t))
        if name == "sea":
            x = band(noise, 120, 1400) * np.clip(.45 + .55 * np.sin(2 * np.pi * t / 5.5 + rng.random()), .12, 1)
        elif name == "wind":
            x = band(noise, 160, 800) * (.6 + .5 * slow(.1, .6))
        elif name == "rain":
            x = band(noise, 900, 9000)
        elif name == "night":
            x = np.sin(2 * np.pi * (4150 + 90 * rng.random()) * t) * np.clip(np.sin(2 * np.pi * 17 * t), 0, 1) * (np.sin(2 * np.pi * 1.1 * t + rng.random() * 6) > .1) + .5 * unit(band(noise, 150, 600))
        elif name == "town":
            x = .8 * unit(band(noise, 150, 1100) * np.clip(.5 + slow(1, 5), 0, None))
        elif name == "hum":
            x = sum(a * np.sin(2 * np.pi * 110 * r * t + rng.random() * 6) for r, a in ((1, 1), (1.004, .8), (1.5, .4), (2.003, .3))) * (.7 + .3 * slow(.1, .8))
        elif name == "fire":
            x = unit(band(noise, 80, 700)) * .5 + unit(band((rng.random(len(t)) < 9 / SR) * 60., 900, 7000))
        else:
            raise KeyError(f"unknown bed '{name}'")
        out.append(fade(unit(x), .25, .35))
    if name in ("town", "sea"):  # somebody out there has wings
        for at in np.arange(rng.uniform(.5, 3), seconds - 2.6, 6.5):
            i, call = int(at * SR), fx("birds", rng) * .3
            out[rng.integers(2)][i:i + len(call)] += call
    return np.stack(out)


BEDS = ("sea", "wind", "rain", "night", "town", "hum", "fire")


def effects(timeline: dict) -> np.ndarray:
    track = Track(timeline["duration"])
    for i, x in enumerate(timeline.get("beds") or []):
        track.add(x["start"], bed(x["sound"], x["end"] - x["start"] + .3, np.random.default_rng(300 + i)), 10 ** (x.get("gain", -26) / 20))
    for i, cue in enumerate(timeline["sfx"]):
        rng, sound = np.random.default_rng(100 + i), closest(cue.get("sound"))
        if not sound:
            continue
        at = cue_time(timeline, cue["at"]) + cue.get("offset", 0)
        track.add(at, fx(sound, rng), 0.7 * 10 ** (cue.get("gain", 0) / 20), cue.get("pan", 0))
    out = reverb(track.data, 1.3, 0.22, np.random.default_rng(5))
    # Room tone: a quiet house is never digital silence, and dead air sounds like a fault.
    rng = np.random.default_rng(6)
    for c in (0, 1):
        air = rng.standard_normal(out.shape[1])
        out[c] += 0.006 * unit(band(air, 90, 420)) * 2 + 0.0016 * unit(band(air, 2000, 6500))
    return out
