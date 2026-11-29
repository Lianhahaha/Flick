# GPU test plan

Use this on the machine with the stronger GPU. The goal is evidence, not a
finished film: verify that the art plates are good enough to rig.

## 0. Record the machine

```powershell
nvidia-smi
python --version
```

Note the GPU, VRAM, driver, Python, and ComfyUI version.

## 1. Smoke-test the pipeline

```powershell
python scripts/art_check.py --comfy http://127.0.0.1:8188 --see-through C:\tools\see-through
```

Expected: `comfyui` reachable, core nodes present, optional nodes listed. Send
back the full output.

## 2. Generate one character sheet

Pick **cinematic anime cel** first. Use the prompt skeleton in
[ART-PIPELINE.md](ART-PIPELINE.md) and the palette from
`styles/presets/cinematic-anime.md`.

Produce:

- one front / three-quarter / profile turnaround
- one neutral A-pose at the largest resolution the GPU allows
- one close-up face sheet (eyes, mouth shapes, profile)

Save the prompt, seed, checkpoint name/hash, and licence. Do not use a model
whose licence forbids commercial output.

## 3. Generate two background plates

One exterior and one interior, no characters. Keep foreground / midground /
background separable if the model can do it; otherwise paint the depth layers in
Krita.

## 4. Split and rig

```powershell
# See-through: painting -> layers
# then put the layers in build/rig/parts and author rig.json + motion.json
node .claude/skills/rigged-2d/scripts/rig.mjs pipeline <project> --fps 24 --hide plate
```

Check that the frames have alpha 0 outside the character and that the feet land
on the ground line.

## 5. Test the three presets in ReelMimic

Create a 5–8 second project for each preset. Use the same short brief and the
same reference so only the style changes.

For each run, check:

- `style/STYLE_BIBLE.md` exists and matches the preset
- `layout/shotcards.json` passes `layout_check.py`
- `analysis/route.json` names the expected engine
- the cast sheet follows the preset's proportions
- the final frames do not fall back to flat mascot shapes

Record: wall-clock time, failures, and the first frame that looks wrong.

## 6. What to send back

- `art_check.py` output
- the character sheet and two background plates
- one contact sheet per preset
- the three `style/STYLE_BIBLE.md` files
- a one-paragraph verdict: which preset looks production-ready, and what still
  looks childlike

Do not commit model weights or generated plates to the repo. Keep them in the
project folder and record their provenance in `art/manifest.json`.
