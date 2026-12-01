# Prompt-only projects

You do not need a reference video. A project can start from a written brief, a
locked art style, and a target length.

## How it works

```text
brief + Art style + length
        │
        ▼
style (no analyse.py)
  STYLE.md · route.json · peaks.json=[]
  STYLE_BIBLE.md · layout/shotcards.json
        │
        ▼
original plan (no reference matching)
        │
        ▼
characters → shots → final review
```

The reference-clone path is unchanged.

## In the app

1. In the composer, click **Prompt only**.
2. Describe the story.
3. Pick **10 / 15 / 30 / 60 s**.
4. Click **Art** and choose a locked style — **Auto from reference** is disabled.
5. Start.

For Minecraft, choose **Minecraft 3D**.

## What is different

- `analyze.py` is skipped.
- `plan.peaks` is empty; the film is judged against the style bible and layout
  cards, not a reference clip.
- `compare.py`, `key_vs_ref` frames and `ref_better` scoring are skipped.
- Characters, shots and the final film are still reviewed.

## Limitations

A reference is still better for cloning a specific edit, camera rhythm or colour
arc. Prompt-only is for original work; it cannot measure what it has never seen.
