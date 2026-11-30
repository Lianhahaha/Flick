# Short-film fast lane

A 10-second film should not run the same production shape as a 30–60 second
film. The measured `Paper Crane` run took **~11.3 hours of agent time / ~13 hours
wall clock**. The breakdown:

| Block | Time |
|---|---:|
| Cast gate (pre-cast, two character reviews, fixes, line-up) | ~5 h |
| Shot building and reviews | ~3.6 h |
| Plan-frame polish | ~1 h |
| Setup, planning, assembly | ~1.7 h |

The model was not the main cost. The process was.

## What changed

When the plan says `format.duration_s <= 15`, the ReelMimic patch now uses a
short-film lane:

1. **One combined cast review**, not per-character reviews plus a line-up.
2. **One shot per builder chunk**, so five shots mean up to five parallel
   builders instead of one builder owning two shots.
3. **Smaller character sheets**: 3 expressions and 2 poses, no full turnaround.
4. **One key-vs-reference frame + one style frame**, not three.
5. **One shot-fix round** per chunk (review → fix → review).
6. **Smaller setup**: only the sets, props and FX the plan uses.
7. **Pre-cast reuse on retry**: existing character art is not redrawn.

The normal lane is unchanged for films longer than 15 seconds. Disable the lane
with `SHORT_LANE=0` and restart ReelMimic.

## Target

**2–3 hours** for a 10-second film, down from 13. It is a scope cut, not a
quality bypass: the combined cast is still reviewed, every shot still gets an
independent review, and the final review still sees the whole film.

See [rig-c.md](rig-c.md) for the character path and
[ART-PIPELINE.md](ART-PIPELINE.md) for the GPU art plates.
