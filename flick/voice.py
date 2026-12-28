"""Voice acting: casting, emotional direction, several takes, and picking the best.

Chatterbox Turbo (MIT) performs the lines. Its delivery follows the reference
clip it is given, so every character gets a small set of *emotional* reference
clips, recorded by a synthetic Kokoro voice (Apache-2.0) and shaped to the
feeling. No real person's voice is cloned. Kokoro alone is the fallback.

Each line is read several times. Takes are transcribed and scored: a take that
drops or invents words loses to one that says what was written, and among those
the one closest to the tone of the feeling wins (see TONE).
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import threading
import warnings
from concurrent.futures import ThreadPoolExecutor
from functools import cached_property
from pathlib import Path

import numpy as np

from flick.screenplay import lines, spoken

# Two lines measured at once make librosa's compiler say so. It means nothing to anybody watching a film being made.
warnings.filterwarnings("ignore", message=".*Compilation requested for previously compiled argument types.*")

MODELS = Path(__file__).resolve().parent / "models"
PEOPLE = Path(__file__).resolve().parent / "voices"   # people who do not exist: <ref>/<mood>.ogg, one long reading each, cut by mood
SR = 24000
# Two lines are read at once. Memory bandwidth, not cores, is the limit: more readers or threads gain nothing.
READERS = 2
THREADS = max(2, min(4, (os.cpu_count() or 4) // 2))
VERSION = 7  # bump when the sound of a take would change, to drop cached takes
KEPT = 6     # takes from this version still stand, so that changing one line of an old film leaves its other voices alone

# How each feeling is played. `speed`/`pitch`/`range` shape the reference read;
# `temp` is how far the actor may wander; `gain` is in dB; `read` is spoken in
# the reference clip, because a sad sentence is read more sadly than a list.
DIRECTION = {
    "neutral":  dict(speed=1.00, pitch=0.0, range=1.0, temp=0.75, gain=0, read="I walked home the usual way, past the shop on the corner, and nothing much had changed since the morning."),
    "deadpan":  dict(speed=0.96, pitch=-0.4, range=0.7, temp=0.65, gain=0, read="Right. Well. That happened. I suppose somebody should probably do something about it. It will not be me."),
    "tender":   dict(speed=0.86, pitch=-0.2, range=1.1, temp=0.75, gain=-2, read="Hey. It's all right. I've got you. You go to sleep now, and I will be right here when you wake up."),
    "whisper":  dict(speed=0.86, pitch=-0.3, range=0.9, temp=0.70, gain=-4, breath=0.55, read="Shh. Come closer. I want to tell you something, and I don't want anybody else to hear."),
    "wonder":   dict(speed=0.88, pitch=0.5, range=1.35, temp=0.85, gain=-1, read="Oh, look at that. Look at all of them. I have never seen so many lights in one sky."),
    "joy":      dict(speed=1.06, pitch=0.9, range=1.5, temp=0.90, gain=1, read="You did it! You actually did it! I knew you could, I knew it the whole time!"),
    "amused":   dict(speed=0.97, pitch=0.3, range=1.35, temp=0.85, gain=0, read="Oh, that is very good. You really thought I wouldn't notice? Come on. Try that one again."),
    "fear":     dict(speed=0.96, pitch=0.8, range=1.3, temp=0.85, gain=-2, read="Did you hear that? Wait. Please, don't go over there. There is something behind the door."),
    "menace":   dict(speed=0.82, pitch=-1.2, range=0.8, temp=0.70, gain=0, read="You should not have come here. I have been waiting in the dark for a very long time."),
    "anger":    dict(speed=1.04, pitch=0.5, range=1.5, temp=0.85, gain=2, read="No! You do not get to do that! Not to her, and not in this house! Get out!"),
    "grief":    dict(speed=0.78, pitch=-0.6, range=0.85, temp=0.75, gain=-2, read="She left her coat on the chair. I still can't move it. I just walk around it, every day."),
    "resigned": dict(speed=0.82, pitch=-0.6, range=0.75, temp=0.70, gain=-1, read="There was nothing I could do. So I sat down, and I waited, and the day went by without me."),
    "longing":  dict(speed=0.80, pitch=-0.2, range=1.1, temp=0.80, gain=-2, read="I still think about that summer. I would give almost anything to hear that door open again."),
    "hope":     dict(speed=0.92, pitch=0.4, range=1.3, temp=0.80, gain=0, read="Maybe it isn't over. Maybe, if we leave the light on, somebody will find their way back."),
    "awe":      dict(speed=0.74, pitch=0.1, range=1.15, temp=0.80, gain=-3, breath=0.2, read="Oh. Oh, you remembered. After all of that time, you still remembered me."),
    "excited": dict(speed=1.10, pitch=1.0, range=1.55, temp=0.9, gain=1, read="Wait, wait, wait, they said yes? All of them? Get your coat, we're going right now!"),
    "cheerful": dict(speed=1.03, pitch=0.6, range=1.35, temp=0.85, gain=0, read="Morning! I brought the good biscuits, the ones with the chocolate on both sides."),
    "playful": dict(speed=1.00, pitch=0.5, range=1.45, temp=0.9, gain=0, read="Oh, I don't know, maybe I took it, maybe I didn't. You'll have to catch me first."),
    "proud": dict(speed=0.94, pitch=0.2, range=1.2, temp=0.8, gain=1, read="I built that whole shelf myself, every screw, and it has not wobbled once in six years."),
    "smug": dict(speed=0.92, pitch=-0.2, range=1.1, temp=0.8, gain=0, read="Oh, you lost the receipt? Shame. I kept mine. I always keep mine."),
    "sarcastic": dict(speed=0.94, pitch=-0.1, range=1.3, temp=0.8, gain=0, read="Oh, brilliant. Lovely. Exactly what I wanted on a Monday. Thank you so much."),
    "relief": dict(speed=0.90, pitch=0.1, range=1.2, temp=0.8, gain=-1, breath=0.35, read="Oh, thank goodness. It was in my pocket the whole time. I thought I'd lost it."),
    "nervous": dict(speed=1.06, pitch=0.6, range=1.2, temp=0.85, gain=-1, breath=0.25, read="So, um, I might have, sort of, borrowed the car. Just a bit. Just to the shop and back."),
    "embarrassed": dict(speed=0.96, pitch=0.4, range=1.1, temp=0.8, gain=-2, breath=0.2, read="No, that wasn't me singing. That was the radio. The radio sings like that."),
    "shy": dict(speed=0.90, pitch=0.3, range=0.95, temp=0.75, gain=-3, breath=0.2, read="I made you something. It's not very good. You don't have to keep it."),
    "guilty": dict(speed=0.88, pitch=-0.3, range=0.95, temp=0.75, gain=-2, read="I ate the last slice. I know it had your name on it. I read the name, and I ate it."),
    "pleading": dict(speed=0.92, pitch=0.7, range=1.35, temp=0.85, gain=-1, breath=0.2, read="Please, just five more minutes. I'm so close. Please don't switch it off now."),
    "sad": dict(speed=0.84, pitch=-0.5, range=0.9, temp=0.75, gain=-2, read="They closed the cafe on the corner. The one with the green chairs. It's just empty now."),
    "bored": dict(speed=0.86, pitch=-0.6, range=0.6, temp=0.65, gain=-1, read="Yes. Fine. Another meeting about the meeting. I will bring my own chair."),
    "confused": dict(speed=0.94, pitch=0.4, range=1.3, temp=0.85, gain=0, read="Hang on, the bus goes left? Then why does the sign say right? Who made this sign?"),
    "irritated": dict(speed=1.00, pitch=0.2, range=1.1, temp=0.8, gain=1, read="I have asked you three times to close the door. Three. It's not a hard door."),
    "defiant": dict(speed=0.98, pitch=0.0, range=1.25, temp=0.8, gain=2, read="No. I'm not moving. You can call whoever you like. I'm sitting right here."),
    "disgust": dict(speed=0.92, pitch=-0.3, range=1.15, temp=0.8, gain=0, read="What is that smell? Is that the fridge? Has somebody been keeping fish in the fridge?"),
    "shock": dict(speed=1.04, pitch=1.2, range=1.5, temp=0.9, gain=1, breath=0.3, read="What? He sold the house? Our house? When did he sell the house?"),
    "panic": dict(speed=1.16, pitch=1.0, range=1.4, temp=0.9, gain=1, breath=0.4, read="It's on fire! The toast is on fire! Where's the thing? The thing for fires! Move!"),
}


# What each feeling sounds like next to the same person talking calmly: how much higher the voice sits and how far it
# moves (semitones), and how fast it goes (1 is their calm pace). A shout is high, wide and quick; grief is low, narrow and slow.
TONE = {
    "neutral": (0, 2.6, 1.0), "deadpan": (-0.8, 1.7, 0.96), "tender": (-0.5, 2.3, 0.86), "whisper": (None, None, 0.90), "wonder": (1.6, 3.5, 0.92),
    "joy": (3.0, 4.0, 1.10), "amused": (0.9, 3.4, 1.0), "fear": (2.2, 2.9, 1.10), "menace": (-2.0, 1.9, 0.82), "anger": (2.6, 3.5, 1.10), "grief": (-1.0, 2.0, 0.80),
    "resigned": (-1.5, 1.8, 0.84), "longing": (-0.4, 2.4, 0.82), "hope": (0.8, 3.0, 0.94), "awe": (0.4, 2.9, 0.80),
    "excited": (3.2, 4.2, 1.14),
    "cheerful": (1.8, 3.4, 1.04),
    "playful": (1.4, 3.8, 1.02),
    "proud": (0.6, 3.0, 0.94),
    "smug": (-0.2, 2.8, 0.92),
    "sarcastic": (0.2, 3.4, 0.94),
    "relief": (0.4, 2.8, 0.9),
    "nervous": (1.6, 2.6, 1.08),
    "embarrassed": (1.0, 2.4, 0.98),
    "shy": (0.8, 2.0, 0.9),
    "guilty": (-0.6, 2.2, 0.88),
    "pleading": (1.8, 3.2, 0.92),
    "sad": (-0.8, 2.0, 0.84),
    "bored": (-1.4, 1.4, 0.86),
    "confused": (1.2, 3.2, 0.94),
    "irritated": (0.8, 2.6, 1.02),
    "defiant": (0.4, 3.0, 0.98),
    "disgust": (-0.2, 2.8, 0.92),
    "shock": (3.0, 3.8, 1.06),
    "panic": (3.0, 3.4, 1.18),
}
# Cues the actor knows. Measured over two voices: these push the delivery the right way. [fear] garbles words, and [crying] sends
# grief up instead of down, so they are left out. Even a good cue is only tried on one take, and has to win.
CUE = {"excited": "[happy]", "cheerful": "[happy]", "sarcastic": "[sarcastic]", "shock": "[surprised]", "irritated": "[angry]", "anger": "[angry]", "wonder": "[surprised]", "joy": "[happy]", "amused": "[sarcastic]", "menace": "[dramatic]"}


# Which of a person's five moods the actor listens to before playing a feeling.
MOODS = {"bright": ("joy", "excited", "cheerful", "playful", "hope", "wonder"), "scared": ("fear", "whisper", "nervous", "panic", "awe", "shock"),
         "sad": ("grief", "sad", "tender", "resigned", "longing"), "angry": ("anger", "irritated", "defiant", "menace")}
MOOD = {feeling: mood for mood, feelings in MOODS.items() for feeling in feelings}


def person(ref: str, emotion: str = "neutral") -> Path | None:
    """This voice as a person talks, if Flick has one: a recording in the mood asked for, or else in the calm one."""
    return next((p for m in (MOOD.get(emotion, "calm"), "calm") if (p := PEOPLE / ref / f"{m}.ogg").exists()), None)


def tuning(cast: dict) -> float:
    """How far the finished voice is moved up or down. A person's voice is left alone; only creatures are made large or small."""
    pitch = cast.get("pitch", 0)
    return 0 if abs(pitch) <= 3 and person(cast.get("ref", "af_heart")) else pitch


class VoiceError(RuntimeError):
    pass


# ---------------------------------------------------------------- audio helpers

def write_wav(path: Path, audio: np.ndarray, sr: int = SR) -> None:
    import soundfile as sf
    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(path, np.clip(audio, -1, 1), sr, subtype="PCM_16")


def trim(audio: np.ndarray, floor_db: float = -42, pad: float = 0.06) -> np.ndarray:
    """Drop silence at both ends, so `hold` and `after` mean what they say."""
    win = int(SR * 0.01)
    if len(audio) < win * 4:
        return audio
    rms = np.sqrt(np.convolve(audio**2, np.ones(win) / win, "same"))
    loud = np.flatnonzero(rms > rms.max() * 10 ** (floor_db / 20))
    if not len(loud):
        return audio
    a, b = max(0, loud[0] - int(pad * SR)), min(len(audio), loud[-1] + int(pad * 2 * SR))
    out = audio[a:b].copy()
    n = min(len(out) // 4, int(0.008 * SR))
    out[:n] *= np.linspace(0, 1, n)
    out[-n:] *= np.linspace(1, 0, n)
    return out


def level(audio: np.ndarray, target_db: float = -20) -> np.ndarray:
    """Match loudness over the voiced parts only, so pauses don't inflate gain."""
    win = int(SR * 0.03)
    rms = np.sqrt(np.convolve(audio**2, np.ones(win) / win, "same"))
    active = rms[rms > rms.max() * 0.1]
    now = float(np.sqrt(np.mean(active**2))) if len(active) else 1e-4
    out = audio * (10 ** (target_db / 20) / max(now, 1e-5))
    peak = np.abs(out).max()
    return out * min(1.0, 0.95 / max(peak, 1e-5))


def shift_pitch(audio: np.ndarray, semitones: float) -> np.ndarray:
    """Move pitch and formants together: bigger or smaller body, same timing."""
    if abs(semitones) < 0.05:
        return audio
    ratio = 2 ** (semitones / 12)
    graph = f"asetrate={int(SR * ratio)},aresample={SR},atempo={1 / ratio:.5f}"
    done = subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
         "-af", graph, "-f", "f32le", "-"],
        input=audio.astype(np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(done.stdout, np.float32).copy()


def breathe(audio: np.ndarray, amount: float) -> np.ndarray:
    """Swap part of the voicing for breath, following the same spectral envelope."""
    if amount <= 0:
        return audio
    from scipy.signal import istft, stft
    _, _, z = stft(audio, SR, nperseg=1024, noverlap=768)
    magnitude = np.abs(z)
    kernel = np.ones(9) / 9
    envelope = np.apply_along_axis(lambda m: np.convolve(m, kernel, "same"), 0, magnitude)
    noise = np.exp(2j * np.pi * np.random.default_rng(7).random(z.shape))
    tilt = np.linspace(0.5, 1.6, z.shape[0])[:, None]
    _, out = istft(z * (1 - 0.8 * amount) + envelope * noise * tilt * amount, SR, nperseg=1024, noverlap=768)
    return out[: len(audio)].astype(np.float32)


# ---------------------------------------------------------------- engines

def load_model(name: str):
    import onnxruntime as ort
    options = ort.SessionOptions()
    options.log_severity_level = 3
    options.intra_op_num_threads = THREADS
    # Spinning threads steal the cores the second line is being read on.
    options.add_session_config_entry("session.intra_op.allow_spinning", "0")
    # The full level crashes onnxruntime 1.32 while loading the half-precision Kokoro model.
    options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_EXTENDED
    return ort.InferenceSession(str(MODELS / name), options, providers=["CPUExecutionProvider"])


class Kokoro:
    """Small, clean, always available. Records references; acts if it must."""

    name = "kokoro"
    IPA = [("ˈeɪ", "ˈA"), ("eɪ", "A"), ("aɪ", "I"), ("oʊ", "O"), ("əʊ", "Q"), ("aʊ", "W"), ("ɔɪ", "Y"),
           ("tʃ", "ʧ"), ("dʒ", "ʤ"), ("ɚ", "əɹ"), ("ɝ", "ɜɹ"), ("ɐ", "ə"), ("r", "ɹ"), ("ɬ", "l"),
           ("̩", ""), ("̃", ""), ("̩", ""), ("x", "k"), ("ː", "")]

    @staticmethod
    def available() -> bool:
        return (MODELS / "kokoro/model.onnx").exists() and shutil.which("espeak-ng") is not None

    @cached_property
    def session(self):
        return load_model("kokoro/model.onnx")

    @cached_property
    def vocab(self) -> dict[str, int]:
        return json.loads((MODELS / "kokoro/tokenizer.json").read_text(encoding="utf-8"))["model"]["vocab"]

    def phonemes(self, text: str, british: bool) -> str:
        out = []
        for piece in re.findall(r"[^.,;:!?…—]+|[.,;:!?…—]", text):
            if not re.search(r"\w", piece):
                out.append(piece.strip())
                continue
            ipa = subprocess.run(
                ["espeak-ng", "-q", "--ipa", "-v", "en-gb" if british else "en-us", piece.strip()],
                capture_output=True, text=True, check=True).stdout
            ipa = " ".join(ipa.split())
            for a, b in self.IPA:
                ipa = ipa.replace(a, b)
            out.append((" " if out else "") + ipa)
        return "".join(out)

    def say(self, text: str, voice: str, speed: float = 1.0) -> np.ndarray:
        path = MODELS / f"kokoro/voices/{voice}.bin"
        if not path.exists():
            have = sorted(p.stem for p in path.parent.glob("*.bin"))
            near = [v for v in have if v[:2] == voice[:2]] or have
            if not near:
                raise VoiceError("no Kokoro voices; run: python -m flick setup")
            # An older install lacks the newer voices: the same accent and sex stands in until setup is run again.
            path = path.with_name(f"{near[sum(map(ord, voice)) % len(near)]}.bin")
        style = np.fromfile(path, np.float32).reshape(-1, 1, 256)
        ids = [self.vocab[c] for c in self.phonemes(text, voice.startswith("b")) if c in self.vocab][:508]
        audio = self.session.run(None, {
            "input_ids": np.array([[0, *ids, 0]], np.int64),
            "style": style[min(len(ids), len(style) - 1)],
            "speed": np.array([speed], np.float32),
        })[0]
        return audio.reshape(-1).astype(np.float32)


class Chatterbox:
    """The actor. 350M parameters, 4-bit, runs on a laptop CPU."""

    name = "chatterbox"
    PARTS = ("speech_encoder", "embed_tokens", "language_model", "conditional_decoder")
    START, STOP, SILENCE, HEADS, HEAD_DIM = 6561, 6562, 4299, 16, 64

    @classmethod
    def available(cls) -> bool:
        return all((MODELS / f"chatterbox/{p}_q4.onnx_data").exists() for p in cls.PARTS)

    def __init__(self):
        from tokenizers import Tokenizer
        self.run = {p: load_model(f"chatterbox/{p}_q4.onnx") for p in self.PARTS}
        self.tokenizer = Tokenizer.from_file(str(MODELS / "chatterbox/tokenizer.json"))
        self.speakers: dict[str, list] = {}

    def speaker(self, reference: Path):
        key = str(reference)
        if key not in self.speakers:
            import soundfile as sf
            audio, sr = sf.read(reference, dtype="float32")
            assert sr == SR, reference
            self.speakers[key] = self.run["speech_encoder"].run(None, {"audio_values": audio[None]})
        return self.speakers[key]

    def say(self, text: str, reference: Path, temperature: float, seed: int) -> np.ndarray:
        rng = np.random.default_rng(seed)
        condition, prompt, embedding, features = self.speaker(reference)
        model = self.run["language_model"]
        ids = np.array([self.tokenizer.encode(text).ids], np.int64)
        embeds = np.concatenate([condition, self.run["embed_tokens"].run(None, {"input_ids": ids})[0]], 1)
        past = {i.name: np.zeros((1, self.HEADS, 0, self.HEAD_DIM),
                                 np.float16 if "16" in i.type else np.float32)
                for i in model.get_inputs() if "past_key_values" in i.name}
        mask = np.ones((1, embeds.shape[1]), np.int64)
        position = np.arange(embeds.shape[1], dtype=np.int64)[None]
        tokens: list[int] = []
        limit = int(30 + len(spoken(text)) * 3 + 45 * text.count("["))
        for _ in range(limit):
            logits, *present = model.run(None, {
                "inputs_embeds": embeds, "attention_mask": mask, "position_ids": position, **past})
            token = self.sample(logits[0, -1].astype(np.float64), tokens, temperature, rng)
            if token == self.STOP:
                break
            tokens.append(token)
            embeds = self.run["embed_tokens"].run(None, {"input_ids": np.array([[token]], np.int64)})[0]
            mask = np.concatenate([mask, np.ones((1, 1), np.int64)], 1)
            position = position[:, -1:] + 1
            past = dict(zip(past, present))
        speech = np.concatenate([prompt, np.array([tokens], np.int64),
                                 np.full((1, 3), self.SILENCE, np.int64)], 1)
        return self.run["conditional_decoder"].run(None, {
            "speech_tokens": speech, "speaker_embeddings": embedding, "speaker_features": features,
        })[0].reshape(-1).astype(np.float32)

    @staticmethod
    def sample(logits, history, temperature, rng, top_k=1000, top_p=0.95, penalty=1.2) -> int:
        if history:
            seen = np.unique(history)
            logits[seen] = np.where(logits[seen] > 0, logits[seen] / penalty, logits[seen] * penalty)
        order = np.argsort(logits)[::-1][:top_k]
        p = np.exp((logits[order] - logits[order[0]]) / max(temperature, 0.05))
        p /= p.sum()
        keep = np.cumsum(p) - p < top_p
        p = p * keep / (p * keep).sum()
        return int(rng.choice(order, p=p))


# ---------------------------------------------------------------- scoring takes

class Ear:
    """Transcribes takes so nobody has to listen to find a dropped word."""

    def __init__(self):
        from faster_whisper import WhisperModel
        local = MODELS / "whisper"
        self.model = WhisperModel(str(local), device="cpu", compute_type="int8", cpu_threads=THREADS, num_workers=READERS)

    @staticmethod
    def available() -> bool:
        return (MODELS / "whisper/model.bin").exists()

    def words(self, wav: Path) -> list[dict]:
        # Hand over samples: faster-whisper's own reader breaks on newer PyAV.
        import soundfile as sf
        from scipy.signal import resample_poly
        audio, sr = sf.read(wav, dtype="float32")
        audio = resample_poly(audio, 16000, sr).astype(np.float32)
        segments, _ = self.model.transcribe(audio, language="en", word_timestamps=True, beam_size=2,
                                            condition_on_previous_text=False)
        return [{"w": w.word.strip(), "start": round(float(w.start), 3), "end": round(float(w.end), 3)}
                for s in segments for w in (s.words or [])]


ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split()


def number_words(n: int) -> str:
    """901 -> nine hundred one. Whisper writes digits; screenplays write words."""
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + (" " + ONES[n % 10] if n % 10 else "")
    if n < 1000:
        return f"{ONES[n // 100]} hundred" + (" " + number_words(n % 100) if n % 100 else "")
    return f"{number_words(n // 1000)} thousand" + (" " + number_words(n % 1000) if n % 1000 else "")


def ordinal(n: int) -> str:
    """10th -> tenth."""
    head, _, last = number_words(n).rpartition(" ")
    last = {"one": "first", "two": "second", "three": "third", "five": "fifth", "eight": "eighth", "nine": "ninth", "twelve": "twelfth"}.get(last) or (last[:-1] + "ieth" if last.endswith("y") else last + "th")
    return f"{head} {last}".strip()


def normal(text: str) -> list[str]:
    """Words as they are said. The ear writes "60 %" and "$5" for what a script calls sixty percent and five dollars."""
    text = re.sub(r"\$\s?([\d,.]*\d)", r"\1 dollars", text)
    text = re.sub(r"\bper cent\b", "percent", text.replace("%", " percent ").replace("&", " and "), flags=re.I)
    text = re.sub(r"\b(\d{1,2})(?:st|nd|rd|th)\b", lambda m: ordinal(int(m[1])), text)
    text = re.sub(r"\d{1,6}", lambda m: f" {number_words(int(m[0]))} ", re.sub(r"(?<=\d) ?, ?(?=\d{3}\b)", "", text))
    text = re.sub(r"\b(hundred|thousand) and\b", r"\1", text, flags=re.I)
    return re.sub(r"[^a-z0-9 ]", "", text.lower().replace("okay", "ok").replace("-", " ")).split()


def word_errors(wanted: str, heard: str, names: set[str] = frozenset()) -> float:
    """The share of words that went wrong. The ear has never heard of the people in the story, so another word where a name belongs is hardly a slip."""
    a, b = normal(wanted), normal(heard)
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y) * (.2 if x in names else 1))
    slips = row[-1] / max(1, len(a))
    # In a two-word line one misheard word is half the line. If the letters nearly agree, it was the ear that slipped.
    if 0 < len(a) <= 2 and len(b) <= len(a) + 1:  # more words than that is somebody babbling on
        from difflib import SequenceMatcher
        slips = min(slips, 1 - SequenceMatcher(None, "".join(a), "".join(b)).ratio())
    return slips


def melody(audio: np.ndarray) -> tuple[float, float]:
    """(pitch movement in semitones, share of the read that is voiced).

    Monotone reads move less than 2 semitones. A croak or a collapsed voice is
    mostly unvoiced, whatever the transcript says.
    """
    import librosa
    f0, voiced, _ = librosa.pyin(audio, fmin=50, fmax=600, sr=SR, frame_length=4096)
    loud = librosa.feature.rms(y=audio, frame_length=2048, hop_length=1024)[0]
    speaking = np.resize(loud > loud.max() * 0.06, len(voiced))  # a pause is not a croak
    share = float(np.mean(voiced[speaking])) if speaking.any() else 0.0
    f0 = f0[voiced & np.isfinite(f0)]
    return (float(np.std(12 * np.log2(f0 / np.median(f0)))) if len(f0) > 8 else 0.0), share


def syllables(text: str) -> int:
    """Near enough: groups of vowels, without a silent e at the end."""
    return sum(max(1, len(re.findall(r"[aeiouy]+", re.sub(r"(?<=[^aeiouy])e$", "", w)))) for w in normal(text)) or 1


def voiceprint(audio: np.ndarray, text: str) -> dict:
    """Where the voice sits (Hz), how far it moves (semitones; a few octave slips do not count) and syllables a second."""
    import librosa
    f0, voiced, _ = librosa.pyin(audio, fmin=50, fmax=600, sr=SR, frame_length=2048, hop_length=512)
    f0 = f0[voiced & np.isfinite(f0)]
    if len(f0) < 12:
        return {"pitch": None, "move": None, "pace": syllables(text) * SR / len(audio)}
    steps = 12 * np.log2(f0 / np.median(f0))
    low, high = np.percentile(steps, (10, 90))
    return {"pitch": float(np.median(f0)), "move": float((high - low) / 2.56), "pace": syllables(text) * SR / len(audio)}


def off_tone(now: dict, calm: dict, emotion: str) -> float:
    """How far a take is from its feeling: 0 is right on it, 1 is clearly something else."""
    pitch, move, pace = TONE[emotion]
    miss = [min(2.0, abs(np.log(now["pace"] / (calm["pace"] * pace))) / 0.35)]
    if pitch is not None and now["pitch"] and calm["pitch"]:
        miss += [min(2.0, abs(12 * np.log2(now["pitch"] / calm["pitch"]) - pitch) / 2.5)] * 2 + [min(2.0, abs(now["move"] - move) / 1.6)]
    return round(float(np.mean(miss)), 3)


def nudge(audio: np.ndarray, now: dict, calm: dict, emotion: str) -> np.ndarray:
    """Finish what the actor began: up to a semitone and a tenth of the pace towards the feeling. More would sound processed."""
    pitch, _, pace = TONE[emotion]
    up = 0.0 if pitch is None or not now["pitch"] or not calm["pitch"] else float(np.clip((pitch - 12 * np.log2(now["pitch"] / calm["pitch"])) * 0.5, -1.0, 1.0))
    audio = shift_pitch(audio, up)
    speed = float(np.clip((calm["pace"] * pace / now["pace"]) ** 0.5, 0.90, 1.10))
    if abs(speed - 1) < 0.02:
        return audio
    done = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-af", f"atempo={speed:.4f}", "-f", "f32le", "-"],
                          input=audio.astype(np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(done.stdout, np.float32).copy()


def align(text: str, heard: list[dict], length: float) -> list[dict]:
    """Put recognised times on the written words; None if the two do not match."""
    words = text.split()
    if len(words) != len(heard):
        return []
    return [{"w": w, "start": h["start"], "end": min(h["end"], length)} for w, h in zip(words, heard)]


LAUGHS = re.compile(r"^(?:(?:ha|he|hee|hah|heh)+|h+m+|u+g+h+|a+h+|o+h+|huh|phew|sigh\w*|gasp\w*|laugh\w*)$")


def noises(texts: list[str], heard: list[dict]) -> list[dict]:
    """What was heard without the laughs and sighs that were asked for: the ear writes them down as words nobody wrote."""
    written = {w for t in texts for w in normal(t)}
    return [w for w in heard if (said := "".join(normal(w["w"]))) in written or not LAUGHS.match(said)]


def cut_up(audio: np.ndarray, texts: list[str], heard: list[dict], loose: bool = False) -> list[tuple[np.ndarray, list[dict]]] | None:
    """One recording into its lines: [(sound, words with times)]. None if any line was not said as it was written.

    `loose` is for the pieces of one sentence, which cannot be told apart from each other: the best places there are, whatever was said."""
    ends, at, slipped = [], 0, 0.0
    for text in texts:  # the words heard are shared out in order; a name written another way may be one word more or less
        want, best = len(text.split()), None
        for n in {max(1, want + d) for d in range(-2, 3)}:
            slips = word_errors(text, " ".join(w["w"] for w in heard[at:at + n]))
            if best is None or (slips, abs(n - want)) < best[:2]:
                best = (slips, abs(n - want), n)
        slipped += best[0] * want
        if (best[0] > 0.25 and not loose) or at + best[2] > len(heard):
            return None
        at += best[2]
        ends.append(at)
    if loose:
        ends[-1] = max(ends[-1], len(heard))
    elif at != len(heard) or slipped > 0.08 * at:
        return None  # something was said that nobody wrote
    window, cuts = SR // 200, [0]
    for e in ends[:-1]:
        a, b = int(max(0, heard[e - 1]["end"] - .12) * SR), int((heard[e]["start"] + .12) * SR)
        spots = np.arange(a, max(a + window, b - window), window)
        loud = [float(np.sqrt(np.mean(audio[s:s + window * 2] ** 2))) for s in spots]
        quiet = np.flatnonzero(np.array(loud) <= min(loud) * 1.6 + 1e-5)
        cuts.append(int(spots[quiet[-1]]) + window // 2)   # the pause and the breath after it: keep the pause with what was said, the start with what comes
    cuts.append(len(audio))
    if any(b - a < SR * .15 for a, b in zip(cuts, cuts[1:])):
        return None
    out = []
    for a, b, first, last in zip(cuts, cuts[1:], [0, *ends], ends):
        piece, edge = audio[a:b].copy(), min(60, (b - a) // 4)
        piece[:edge] *= np.linspace(0, 1, edge)
        piece[-edge:] *= np.linspace(1, 0, edge)
        out.append((piece, [{**w, "start": round(max(0, w["start"] - a / SR), 3), "end": round(min((b - a) / SR, max(0, w["end"] - a / SR)), 3)} for w in heard[first:last]]))
    return out


def rests(audio: np.ndarray, text: str, heard: list[dict], pace: float) -> tuple[np.ndarray, list[dict]]:
    """Time to breathe. When a reading is still faster than the pace asked for, the pauses that are there get longer, most of all after a
    sentence: that is what somebody calm does. The words themselves are left alone, because slowed speech sounds drunk."""
    from difflib import SequenceMatcher
    missing = len(normal(text)) / pace - len(audio) / SR
    if missing < .08 or len(heard) < 2:
        return audio, heard
    written, bare_ = text.split(), lambda w: "".join(normal(w))
    stops = {}
    for a, b, n in SequenceMatcher(None, [bare_(w) for w in written], [bare_(w["w"]) for w in heard], autojunk=False).get_matching_blocks():
        for k in range(n):
            if b + k < len(heard) - 1 and (mark := written[a + k].rstrip("\"')")[-1:]) in ",;:.!?…":
                stops[b + k] = (.62, .50) if mark in ".!?…" else (.34, .26)   # (how long the pause may become, how much may be added)
    window, room = SR // 100, []
    for i, (most, more) in sorted(stops.items()):
        a, b = int(max(0, heard[i]["end"] - .10) * SR), int((heard[i + 1]["start"] + .06) * SR)
        spots = np.arange(a, max(a + 1, min(b, len(audio)) - window), window // 2)
        loud = [float(np.sqrt(np.mean(audio[s:s + window] ** 2))) for s in spots]
        there = max(0., heard[i + 1]["start"] - heard[i]["end"])
        room.append((i, int(spots[int(np.argmin(loud))]) + window // 2, min(loud), max(0., min(more, most - there))))
    share = min(1., missing / max(1e-6, sum(r[3] for r in room)))
    noise, out, at, moved, words = np.random.default_rng(5), [], 0, 0., []
    gaps = {i: (spot, quiet, extra * share) for i, spot, quiet, extra in room if extra * share > .03}
    for i, w in enumerate(heard):
        words.append({**w, "start": round(w["start"] + moved, 3), "end": round(w["end"] + moved, 3)})
        if i in gaps:
            spot, quiet, extra = gaps[i]
            n, edge = int(extra * SR), SR // 200
            before, after = audio[at:spot].copy(), audio[spot:].copy()
            if len(before) > edge:
                before[-edge:] *= np.linspace(1, 0, edge)
            if len(after) > edge:
                after[:edge] *= np.linspace(0, 1, edge)
            out += [before, (noise.standard_normal(n) * min(quiet, .002)).astype(np.float32)]
            audio, at, moved = np.concatenate([audio[:spot], after]), spot, moved + n / SR
    return np.concatenate([*out, audio[at:]]).astype(np.float32), words


def breaths(said: list[dict]) -> list[list[dict]]:
    """Lines that are pieces of one thought, together. Nobody stops in the middle of a sentence because the picture changes."""
    out: list[list[dict]] = []
    for line in said:
        if line.get("of") and out and out[-1][0]["id"] == line["of"]:
            out[-1].append(line)
        else:
            out.append([line])
    return out


def passages(said: list[dict]) -> list[list[dict]]:
    """Which lines are told in one go: a whole thought always, and short ones that follow each other in the same person and nearly the
    same feeling, up to about fifteen seconds. A thought with a feeling of its own is played on its own, or the feeling is lost in the average."""
    runs: list[list[dict]] = []
    size = lambda some: sum(len(x["text"].split()) for x in some)
    for thought in breaths(said):
        run, line = runs[-1] if runs else None, thought[0]
        a, b = (TONE[x.get("emotion", "neutral")] for x in (run[-1], line)) if run else (None, None)
        near = run and None not in (a[0], b[0]) and abs(a[0] - b[0]) <= 1.3 and abs(a[2] - b[2]) <= .13 and MOOD.get(run[-1].get("emotion")) == MOOD.get(line.get("emotion"))
        if near and line.get("pace") and run[-1]["speaker"] == line["speaker"] and not line.get("seed") and len(breaths(run)) < 4 and size(run) + size(thought) <= 34:
            run.extend(thought)
        else:
            runs.append(list(thought))
    return runs


# ---------------------------------------------------------------- the booth

def liven(audio: np.ndarray, by: float) -> np.ndarray:
    """The same voice at the same speed, going further up and further down: the tune of the sentence stretched round its middle.

    One period at a time (TD-PSOLA), so the timbre of the voice stays where it was and only the melody moves."""
    import librosa
    from scipy.signal import medfilt
    hop = 128
    f0, voiced, _ = librosa.pyin(audio, fmin=70, fmax=600, sr=SR, frame_length=2048, hop_length=hop)
    sung = voiced & np.isfinite(f0)
    if sung.sum() < 40:
        return audio
    mid = np.median(f0[sung])
    steps = np.interp(np.arange(len(f0)), np.flatnonzero(sung), medfilt(12 * np.log2(f0[sung] / mid), 9))
    steps = np.clip(steps, -9, 9)  # an octave slip of the tracker is not a melody
    ease = np.convolve(sung.astype(float), np.hanning(9) / np.hanning(9).sum(), "same")
    more = np.clip((by - 1) * steps, -3.0, 3.5) * ease
    period = SR / (mid * 2 ** (steps / 12))
    at = lambda curve, n: float(curve[min(len(curve) - 1, max(0, round(n / hop)))])
    marks, n = [], 0.0
    while n < len(audio):  # one mark a period, on its peak where there is a voice
        p = at(period, n)
        if sung[min(len(sung) - 1, round(n / hop))]:
            a, b = int(max(0, n - .3 * p)), int(min(len(audio), n + .3 * p + 1))
            n = a + int(np.argmax(audio[a:b])) if b > a else n
        if marks and n <= marks[-1]:
            n = marks[-1] + p
        marks.append(n)
        n += p
    marks = np.array(marks)
    out, weight, n = np.zeros(len(audio), np.float64), np.zeros(len(audio), np.float64), marks[0]
    while n < len(audio):
        m = marks[np.argmin(np.abs(marks - n))]
        p = int(at(period, m))
        a, b, shift = int(m) - p, int(m) + p, int(round(n)) - int(m)
        low = max(0, -a, -(a + shift))
        high = min(b - a, len(audio) - a, len(audio) - a - shift)
        if high > low:
            w = np.hanning(2 * p + 2)[1:-1][low:high]
            out[a + shift + low:a + shift + high] += audio[a + low:a + high] * w
            weight[a + shift + low:a + shift + high] += w
        n += p / 2 ** (at(more, n) / 12)
    # Nothing has moved in time, so the consonants can stay exactly as the actor said them.
    moved = np.interp(np.arange(len(audio)), np.arange(len(ease)) * hop, np.clip(ease * 1.6 - .5, 0, 1))
    return (audio * (1 - moved) + out / np.maximum(weight, .5) * moved).astype(np.float32)


CALM = 3.2  # words a second; from here down it is a person talking, not a person racing


def hurry(audio: np.ndarray, text: str, pace: float) -> np.ndarray:
    """An even pace at the same pitch. Somebody racing through a story takes quick breaths; somebody telling it calmly
    keeps their pauses. The words are hardly touched: a recording that is played faster sounds like one, however right the count is."""
    calm = pace <= CALM
    window = SR // 100
    frames = len(audio) // window
    if frames < 12:
        return audio
    loud = np.sqrt((audio[:frames * window].reshape(frames, window) ** 2).mean(1))
    quiet, keep, run = loud < loud.max() * 0.03, np.ones(frames, bool), 0
    for i in range(frames):  # a silence inside a line keeps its first 0.24 s, a quick breath, or 0.45 s from somebody calm
        run = run + 1 if quiet[i] else 0
        keep[i] = run <= (45 if calm else 24)
    audio = np.concatenate([audio[:frames * window].reshape(frames, window)[keep].ravel(), audio[frames * window:]])
    factor = np.clip(pace / max(0.5, len(normal(spoken(text))) / (len(audio) / SR)), 0.92, 1.08 if calm else 1.12)   # more than this and one hears a tape running fast
    if abs(factor - 1) < 0.04:
        return audio
    out = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-af", f"atempo={factor:.4f}", "-f", "f32le", "-"], input=audio.astype(np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(out.stdout, np.float32).copy()


class Booth:
    def __init__(self, play: dict, folder: Path, takes: int = 3, log=print, patient: bool = False):
        self.play, self.folder, self.takes, self.log = play, folder, takes, log
        self.patient = patient  # always read every take and choose, instead of stopping at a good one
        self.desk = threading.Lock()
        self.prints: dict[str, dict] = {}
        said = {w for c in play.get("characters", {}).values() for w in normal(str(c.get("name") or "")) if len(w) > 2}
        self.names = said | {f"{w}s" for w in said}
        if not Kokoro.available():
            raise VoiceError("no voice models; run: python -m flick setup")
        self.kokoro, self.actor, self.ear = equipment()
        if not self.actor:
            log("  ! Chatterbox is not installed: falling back to Kokoro, which is far less emotional")

    def reference(self, character: str, emotion: str) -> Path:
        """An emotional read in this character's voice, for the actor to follow."""
        cast = self.play["characters"][character].get("voice", {})
        how = DIRECTION[emotion]
        voice = cast.get("ref", "af_heart")
        if self.actor and (alive := person(voice, emotion)):
            return alive
        # The actor gets a natural voice to follow. Shifting the reference to monster
        # depth makes it croak; the character's size is added to the finished read.
        pitch = how["pitch"] * 0.5
        tag = hashlib.sha1(json.dumps([voice, pitch, cast.get("speed", 1), how, 5], sort_keys=True).encode()).hexdigest()[:10]
        # Kept beside the models, not in the film: the next film with this voice starts with it ready.
        path = MODELS / "refs" / f"{voice}-{emotion}-{tag}.wav"
        with self.desk:
            if path.exists():
                return path
            audio = self.kokoro.say(how["read"], voice, how["speed"] * cast.get("speed", 1))
            audio = breathe(shift_pitch(audio, pitch), how.get("breath", 0) * 0.6)
            write_wav(path, level(trim(audio), -20))
        return path

    def calm(self, character: str) -> dict:
        """This character talking about nothing much: what every feeling is measured against."""
        if character not in self.prints:
            import soundfile as sf
            audio, _ = sf.read(self.reference(character, "neutral"), dtype="float32")
            ref = self.play["characters"][character].get("voice", {}).get("ref", "af_heart")
            words = next(p for p in (PEOPLE / ref / "calm.txt", PEOPLE / "calm.txt") if p.exists())   # what this person says in it
            alive = self.actor and person(ref)
            self.prints[character] = voiceprint(audio, words.read_text(encoding="utf-8") if alive else DIRECTION["neutral"]["read"])
        return self.prints[character]

    def key(self, line: dict, version: int) -> str:
        emotion = line.get("emotion", "neutral")
        # A person is one voice through the whole film: when it gets a new one, every line it says is told again.
        alive = person(self.play["characters"][line["speaker"]].get("voice", {}).get("ref", "af_heart")) if self.actor else None
        return hashlib.sha1(json.dumps([line.get("say", line["text"]), emotion, self.play["characters"][line["speaker"]].get("voice", {}), DIRECTION[emotion], (self.actor or self.kokoro).name, self.takes, bool(self.ear),
                                        line.get("seed", 0), version, *([line["pace"]] if line.get("pace") else []), *([line["lively"]] if line.get("lively") else []), *([alive.stat().st_size] if alive else [])], sort_keys=True).encode()).hexdigest()[:12]

    def recorded(self, line: dict) -> dict | None:
        final, meta = self.folder / f"{line['id']}.wav", self.folder / f"{line['id']}.json"
        if meta.exists() and final.exists():
            saved = json.loads(meta.read_text(encoding="utf-8"))
            if saved.get("key") in (self.key(line, VERSION), self.key(line, KEPT)):
                return saved
        return None

    def passage(self, run: list[dict]) -> list[dict]:
        """Lines that follow each other, told in one go, as a person would: one breath leads to the next sentence. Every word is
        checked, and the recording is cut where it is quietest. A passage that goes wrong is told in halves, and then line by line."""
        if len(run) < 2 or not self.actor or not self.ear:
            return [self.perform(x) for x in run]
        kept = [self.recorded(x) for x in run]
        if all(kept):
            return kept
        thoughts = breaths(run)
        if len(thoughts) > 1 and any(kept):  # one of them was written again: only that one is said again
            return [take for thought in thoughts for take in self.passage(thought)]
        asked, texts = [x.get("say", x["text"]) for x in run], [spoken(x.get("say", x["text"])) for x in run]
        whole_text, plain = " ".join(asked), " ".join(texts)
        lead = max(run, key=lambda x: abs(TONE[x.get("emotion", "neutral")][0] or 0) + len(x["text"]) / 40).get("emotion", "neutral")
        speaker, cast, how = run[0]["speaker"], self.play["characters"][run[0]["speaker"]].get("voice", {}), DIRECTION[lead]
        alive, still, pace = person(cast.get("ref", "af_heart")), self.calm(speaker), run[0].get("pace")
        cue, best, spare = CUE.get(lead) if "[" not in whole_text else None, None, None
        for n in range(self.takes + 1):
            if n == self.takes and best:
                break
            # The first try is played to the hilt. If words were lost every time, the last one is steadier.
            say = f"{cue} {whole_text}" if cue and n == 1 else whole_text if n < self.takes else plain
            audio = trim(self.actor.say(say, self.reference(speaker, lead), how["temp"] * (1 if n < self.takes else .6), run[0].get("seed", 0) * 100 + 50 + n))
            audio = audio if alive else nudge(audio, voiceprint(audio, plain), still, lead)
            audio = level(breathe(shift_pitch(audio, tuning(cast)), how.get("breath", 0)), -20 + how["gain"])
            if pace:
                audio = hurry(audio, plain, pace * (1 + (TONE[lead][2] - 1) * .6))
            whole = self.folder / "takes" / f"{run[0]['id']}-{run[-1]['id']}-{n}.wav"
            write_wav(whole, audio)
            words = self.ear.words(whole)
            heard = noises(texts, words) if "[" in say else words
            slips = word_errors(plain, " ".join(w["w"] for w in heard), self.names)
            if pace:
                audio, heard = rests(audio, plain, heard, pace * (1 + (TONE[lead][2] - 1) * .6))
            if spare is None or slips < spare[0]:
                spare = (slips, n, audio, heard)
            parts = cut_up(audio, texts, heard)
            if not parts:
                continue
            # The pace of the whole can be right while one sentence is rushed; and of two good readings the one that means it is kept.
            fastest = max(len(normal(text)) / max(len(piece) / SR, .1) for text, (piece, _) in zip(texts, parts) if len(normal(text)) > 3) if any(len(normal(x)) > 3 for x in texts) else 0
            now, (tune, _) = voiceprint(audio, plain), melody(audio)
            away = off_tone({**now, "pitch": now["pitch"] and now["pitch"] / 2 ** (tuning(cast) / 12)}, still, lead)
            rushed = max(0, fastest - RUSHED * (pace or CALM))
            score = min(tune, 5) * .15 * how["range"] - 1.4 * away - rushed
            if best is None or score > best[0]:
                best = (score, n, parts, len(audio) / SR, away, tune)
            if not self.patient and away <= NEAR and not rushed and tune >= 1.7 * how["range"]:
                break
        if not best and len(thoughts) == 1 and spare:  # one sentence stays one sentence, even with a word that the ear did not catch
            slips, n, audio, heard = spare
            if parts := cut_up(audio, texts, heard, loose=True):
                best = (0, n, parts, len(audio) / SR, 0, 0)
                if slips > GARBLED:
                    self.log(f"  {run[0]['id']} heard: {' '.join(w['w'] for w in heard)}  <-- CHECK")
        if best:
            _, n, parts, total, away, tune = best
            out = []
            for line, text, (piece, words) in zip(run, texts, parts):
                write_wav(self.folder / f"{line['id']}.wav", piece)
                length = len(piece) / SR
                take = dict(key=self.key(line, VERSION), engine=self.actor.name, take=n, wav=f"{line['id']}.wav", duration=round(length, 4), errors=round(word_errors(text, " ".join(w["w"] for w in words), self.names), 3), passage=run[0]["id"],
                            rate=round(len(normal(text)) / max(length, .1), 2), tone=away, melody=round(tune, 2), heard=" ".join(w["w"] for w in words), words=align(text, words, length))
                (self.folder / f"{line['id']}.json").write_text(json.dumps(take, indent=1), encoding="utf-8")
                out.append(take)
            self.log(f"  {run[0]['id']}-{run[-1]['id']} {lead}, told in one go, {total:.1f}s, tone off by {away:.2f}, melody {tune:.1f}st")
            return out
        half = max(1, len(thoughts) // 2)
        if len(thoughts) == 1:  # the ear heard fewer words than there are pieces
            return [self.perform(x) for x in run]
        return [*self.passage(sum(thoughts[:half], [])), *self.passage(sum(thoughts[half:], []))]

    def perform(self, line: dict) -> dict:
        emotion = line.get("emotion", "neutral")
        how = DIRECTION[emotion]
        cast = self.play["characters"][line["speaker"]].get("voice", {})
        text = line.get("say", line["text"])
        engine = self.actor.name if self.actor else self.kokoro.name
        key, final, meta = self.key(line, VERSION), self.folder / f"{line['id']}.wav", self.folder / f"{line['id']}.json"
        if saved := self.recorded(line):
            return saved
        best, still = None, self.calm(line["speaker"])
        cue = CUE.get(emotion) if "[" not in text else None  # a written sound is direction enough
        before: list[str] | None = None
        for n in range(self.takes + 1 if self.actor else 1):
            garbled = bool(best) and is_garbled(best)
            if n == self.takes and not garbled:
                break
            alive = self.actor and person(cast.get("ref", "af_heart"))
            acted = self.actor and (n < self.takes or alive)  # nobody turns into somebody else for one line
            # Short shouted lines can send the actor rambling. After two such takes, ask for the bare words, calmly.
            calm = garbled and n >= 2
            if acted:
                audio = self.actor.say(spoken(text) if calm else f"{cue} {text}" if cue and n == 0 else text, self.reference(line["speaker"], emotion),
                                       how["temp"] * (0.6 if calm else 1), line.get("seed", 0) * 100 + n)
                audio = trim(audio)
                audio = audio if alive else nudge(audio, voiceprint(audio, text), still, emotion)
                audio = shift_pitch(audio, tuning(cast))
            else:
                audio = self.kokoro.say(spoken(text), cast.get("ref", "af_heart"), how["speed"] * cast.get("speed", 1))
                audio = shift_pitch(audio, cast.get("pitch", 0) + how["pitch"])
            audio = level(breathe(trim(audio), how.get("breath", 0)), -20 + how["gain"])
            if line.get("lively") and not how.get("breath"):
                audio = liven(audio, line["lively"])
            if line.get("pace"):
                audio = hurry(audio, text, line["pace"] * (1 + (TONE[emotion][2] - 1) * .6))
            wav = self.folder / "takes" / f"{line['id']}-{n}.wav"
            write_wav(wav, audio)
            heard = self.ear.words(wav) if self.ear else []
            heard = noises([spoken(text)], heard) if "[" in text else heard
            errors = word_errors(spoken(text), " ".join(w["w"] for w in heard), self.names) if self.ear else 0.0
            if line.get("pace") and heard:
                audio, heard = rests(audio, spoken(text), heard, line["pace"] * (1 + (TONE[emotion][2] - 1) * .6))
                write_wav(wav, audio)
            length, (tune, voiced) = len(audio) / SR, melody(audio)
            # The size of the body is not a feeling: take the character's own pitch out again before judging the tone.
            now = voiceprint(audio, text)
            if line.get("lively") and now["move"]:
                now["move"] /= line["lively"]
            away = off_tone({**now, "pitch": now["pitch"] and now["pitch"] / 2 ** (tuning(cast) / 12)}, still, emotion)
            rate = len(normal(spoken(text))) / max(length, 0.1)
            # Words first, then expression; a read faster than speech is a glitch.
            score = -8 * errors + min(tune, 5) * 0.12 * how["range"] - 1.6 * away - max(0, rate - (line.get("pace") or 2.8) - 0.8) * 1.5 - max(0, 0.9 - rate) * 2 \
                - (0 if how.get("breath") else max(0, 0.55 - voiced) * 5)
            take = dict(key=key, engine=engine if acted else self.kokoro.name, take=n, wav=str(final.name), duration=round(length, 4),
                        errors=round(errors, 3), melody=round(tune, 2), voiced=round(voiced, 2), rate=round(rate, 2), tone=away, score=round(score, 3),
                        heard=" ".join(w["w"] for w in heard), words=align(spoken(text), heard, length), file=str(wav))
            if best is None or take["score"] > best["score"]:
                best = take
            said = normal(take["heard"])
            # Hearing the same wrong word twice means the ear is wrong, not the actor.
            # If the tone is still far off, though, another reading can only help.
            same, before = said == before and not is_garbled(take) and away <= NEAR, said
            if not self.patient and (good(take, how) or same):
                break
        shutil.copy(best.pop("file"), final)
        meta.write_text(json.dumps(best, indent=1), encoding="utf-8")
        flag = "  <-- CHECK" if is_garbled(best) else ""
        self.log(f"  {line['id']} {emotion:9} {best['duration']:5.2f}s  take {best['take']}  "
                 f"tone off by {best['tone']:.2f}  melody {best['melody']:.1f}st  voiced {best['voiced']:.0%}  heard: {best['heard'] or '-'}{flag}")
        return best


# A sentence this much faster than the pace asked for sounds rushed, however calm the rest is.
RUSHED = 1.25
# Closer to the feeling than this, and reading it again is not worth the time.
NEAR = 0.6
# A take with more wrong words than this is a glitch, not a reading. If none is better, the plainer voice steps in.
GARBLED = 0.2


def is_garbled(take: dict) -> bool:
    """Wrong words, or so slow that there is more in the recording than the line."""
    return take["errors"] > GARBLED or take["rate"] < 0.7


def good(take: dict, how: dict) -> bool:
    """Every word right, the right tone, a voice that moves as this feeling should, at a human speed."""
    breathy = bool(how.get("breath"))  # a whisper has no pitch to move
    return take["errors"] <= (0 if len(take["heard"].split()) > 2 else GARBLED) and 0.9 <= take["rate"] <= 4.8 and take.get("tone", 0) <= NEAR and (breathy or (take["melody"] >= 1.5 * how["range"] and take["voiced"] >= 0.4))


_ready: tuple | None = None
_loading = threading.Lock()


def sample(ref: str) -> Path:
    """A voice saying one line of a story, to choose it by ear. Made once and kept beside the models."""
    alive = person(ref)
    if alive:  # what is heard here has to be the person who will tell the film, and not the plain voice of the same name
        path = MODELS / "samples" / f"{ref}-{alive.stat().st_size}.wav"
        if not path.exists():
            import soundfile as sf
            path.parent.mkdir(parents=True, exist_ok=True)
            rough = path.with_suffix(".part.wav")
            write_wav(rough, level(sf.read(alive, dtype="float32")[0], -18))
            rough.replace(path)
        return path
    path = MODELS / "samples" / f"{ref}.wav"
    if not path.exists():
        if not Kokoro.available():
            raise VoiceError("the voices are not installed; run: python -m flick setup")
        path.parent.mkdir(parents=True, exist_ok=True)
        rough = path.with_suffix(".part.wav")
        write_wav(rough, level(trim(Kokoro().say("In my town, nobody is allowed to finish a song. I finished one. By accident!", ref, 1.12)), -18))
        rough.replace(path)
    return path


def equipment() -> tuple:
    """The models, loaded once per process. Call early from a thread: it takes a few seconds."""
    global _ready
    with _loading:
        if _ready is None:
            _ready = (Kokoro(), Chatterbox() if Chatterbox.available() else None, Ear() if Ear.available() else None)
        return _ready


def record(play: dict, folder: Path, takes: int = 3, log=print, patient: bool = False, heard=None) -> dict[str, dict]:
    """Record every line and return {line id: take}. Unchanged lines are reused.

    `heard(take, line)` runs as soon as a line is in the can, for work such as
    lip-sync that need not wait for the others.
    """
    booth, said = Booth(play, folder, takes, log, patient), [line for _, line in lines(play)]

    # Finishing a line uses other cores than reading one, so the next read starts at once.
    with ThreadPoolExecutor(READERS) as readers, ThreadPoolExecutor(3) as finishers:
        runs = passages(said)
        taken = [readers.submit(booth.passage, run) for run in runs]
        done = [finishers.submit(lambda f=f, line=line, i=i: heard(f.result()[i], line)) for f, run in zip(taken, runs) for i, line in enumerate(run)] if heard else []
        for f in done:
            f.result()
        return {line["id"]: take for run, f in zip(runs, taken) for line, take in zip(run, f.result())}
