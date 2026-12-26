# Quickstart

## Make a film

```bash
pip install -r requirements.txt            # plus FFmpeg, Node.js 22+, espeak-ng and Chrome
python -m flick setup                      # voice models, about 950 MB, resumable
python -m flick doctor                     # says what is missing
python -m flick voice night-shift          # record, score and mix the showcase film
python -m flick render night-shift --draft # films/night-shift/build/draft.mp4
python -m flick web                        # the studio in your browser: type an idea, then keep talking
python -m flick                            # the same in a terminal
python -m flick make "your idea here"      # one film, no conversation
```

## The older 2D demos

None of this is needed to make films.

```bash
cd rig-demo/walk && ./build.sh       # .\build.ps1 on Windows; needs Bun and Pillow
```

A checked Spine 4.3 skeleton, transparent walk frames and a frame manifest. [Watch the 4-second clip](rig-demo/rig-walk.mp4).

On Windows, `powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1` downloads Piper, Rhubarb and an English voice. Then:

```powershell
cd voice
python tts_lipsync.py "Your new line here" --out out/line1
```

That gives `out/line1.wav` and `out/line1.json`, the mouth shapes. More in [voice](voice/README.md).
