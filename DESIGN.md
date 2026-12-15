---
name: Flick
description: A clay actor performs the work while a typed idea becomes a finished animated short.
colors:
  ground: "#1f5f4b"
  rail: "#184d3c"
  well: "#133d30"
  lift: "#2a6c57"
  "on": "#f4f7f2"
  on-soft: "#c3d8cd"
  card: "#f4f7f2"
  ink: "#12231d"
  ink-soft: "#4b6056"
  chip: "#dfe9e2"
  chip-over: "#cddbd2"
  clay: "#f0613a"
  clay-over: "#ff7a54"
  clay-ink: "#210b04"
  yolk: "#e8b84a"
  bad: "#a32a12"
typography:
  display:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "34px"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "26px"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "19px"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  idea:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1.4
  body:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
  control:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.45
  chip:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.45
  label:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  frame: "8px"
  option: "14px"
  poster: "16px"
  stage: "18px"
  panel: "22px"
  card: "26px"
  full: "999px"
spacing:
  hair: "4px"
  xs: "8px"
  sm: "12px"
  md: "20px"
  lg: "24px"
  xl: "40px"
components:
  button-main:
    backgroundColor: "{colors.clay}"
    textColor: "{colors.clay-ink}"
    typography: "{typography.control}"
    rounded: "{rounded.full}"
    padding: "11px 20px"
  button-main-hover:
    backgroundColor: "{colors.clay-over}"
  button-main-disabled:
    backgroundColor: "{colors.chip}"
    textColor: "{colors.ink-soft}"
  button-pill:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.full}"
    padding: "9px 16px"
  button-pill-hover:
    backgroundColor: "{colors.chip-over}"
  button-pill-on-card:
    backgroundColor: "{colors.chip}"
    textColor: "{colors.ink}"
  button-quiet:
    typography: "{typography.control}"
    rounded: "{rounded.full}"
    padding: "9px 12px"
  button-round:
    rounded: "{rounded.full}"
    size: "40px"
  button-round-big:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: "48px"
  chip:
    backgroundColor: "{colors.chip}"
    textColor: "{colors.ink}"
    typography: "{typography.chip}"
    rounded: "{rounded.full}"
    padding: "9px 10px 9px 14px"
  chip-hover:
    backgroundColor: "{colors.chip-over}"
  idea:
    backgroundColor: "{colors.lift}"
    textColor: "{colors.on}"
    typography: "{typography.chip}"
    rounded: "{rounded.full}"
    padding: "9px 16px"
  idea-hover:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "22px 24px"
  composer:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    typography: "{typography.idea}"
    rounded: "{rounded.card}"
    padding: "22px 16px 14px 24px"
  option-selected:
    backgroundColor: "{colors.yolk}"
    textColor: "{colors.ink}"
    rounded: "{rounded.option}"
    padding: "9px 14px"
  tab-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.card}"
    rounded: "{rounded.full}"
    padding: "8px 14px"
  panel:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "18px"
    width: "340px"
  notice:
    backgroundColor: "{colors.yolk}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "7px 7px 7px 18px"
  toast:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.card}"
    rounded: "{rounded.panel}"
    padding: "7px 7px 7px 18px"
---

# Design System: Flick

## Overview

**Creative North Star: "The Clay Studio"**

Flick looks like a small stop-motion set. One painted backdrop runs edge to edge, chalk-white cards sit on it, and Pip, a little clay actor, stands on the idea box and acts out whatever the agent is doing: writing, singing, staging, watching, painting. The wait is a performance, so progress is shown by an actor, a plain sentence and a bar together.

The interface is soft and solid. Controls are fully round, cards are generously curved, and surfaces separate by fill, never by outline. Colour has jobs: clay orange is the thing to press, yolk yellow is progress and what is chosen, and everything else stays backdrop, chalk or ink. The films bring the rest of the colour, and on the film page the film is the biggest thing on screen.

It refuses the grey chat app with a spinner, and it refuses the purple gradient look of the old logo. It also refuses technical clutter: the work is always visible, in a filmmaker's words, with detail folded behind a summary or a chip.

**Key Characteristics:**
- A full painted backdrop, with five to choose from.
- Chalk cards without borders or resting shadows.
- One orange action per work area; yolk for progress and choice.
- Round controls, one rounded sans family, weight for hierarchy.
- Pip, a character who reports the agent's real step.

## Colors

A deep painted backdrop under warm chalk, with two plasticine accents that each have a fixed job.

### Primary
- **Clay Orange** (`clay`): the fill of the main action: Make film, Send, Record this line, Save key, Carry on. Also the text caret. It lightens on hover (`clay-over`). Its text is always the near-black **Fired Clay** (`clay-ink`), never white.

### Secondary
- **Yolk Yellow** (`yolk`): progress bars, range fills, the playhead, the running step, the chosen option, the line being spoken, the notice bar, text selection and the focus ring on dark backdrops. Its text is always ink.

### Neutral
- **Moss Ground** (`ground`): the page itself, and the highlighted row in the rail.
- **Moss Rail** (`rail`): the film rail, the small-screen top bar and the work strip on a film.
- **Moss Well** (`well`): sunken places: progress tracks, waiting steps, empty picture slots.
- **Moss Lift** (`lift`): raised places on the backdrop: idea buttons, finished steps, round-button hover.
- **On Ground** (`on`) and **On Ground Soft** (`on-soft`): main and secondary text on any backdrop.
- **Chalk** (`card`): cards, panels, the idea box and pills on the backdrop.
- **Ink** (`ink`) and **Ink Soft** (`ink-soft`): main and secondary text on chalk. Ink also fills the selected tab, a switch that is on, and toasts.
- **Chip** (`chip`) and **Chip Over** (`chip-over`): controls and inset areas on chalk, and their hover.
- **Brick** (`bad`): text of a problem in the conversation.

### Backdrops
`data-backdrop` on the root swaps only the six backdrop tokens. Moss is the default and is in the frontmatter. Chalk, ink, clay and yolk never change.

| Backdrop | ground | rail | well | lift | on | on-soft |
|---|---|---|---|---|---|---|
| Blueberry | `#2b4678` | `#223a66` | `#1a2d51` | `#38558b` | `#f3f6fb` | `#c5d2ea` |
| Plum | `#5d2f50` | `#4c2541` | `#3b1b32` | `#6f3d61` | `#faf4f8` | `#e3c8da` |
| Midnight | `#1c2430` | `#151c26` | `#0e131b` | `#2a3442` | `#f1f4f7` | `#b6c2cf` |
| Daylight | `#d3dfcf` | `#c3d2be` | `#476046` | `#e2ebdf` | `#14251e` | `#3c5247` |

Daylight is the one light backdrop. Its well stays dark so yolk still shows on a track, and its focus ring and slider thumb change to ink.

### Named Rules
**The One Press Rule.** Clay fills one action per card or work area. Everything beside it is a pill, a chip or quiet text.

**The Yolk Means Now Rule.** Yolk marks what is running, chosen or waiting for attention. It is never the fill of a button.

**The Two Grounds Rule.** Text on the backdrop uses `on` and `on-soft`; text on chalk uses `ink` and `ink-soft`. The pairs never cross, which is what lets the backdrop change.

## Typography

**Display and Body Font:** Nunito Sans (with sans-serif), self-hosted as a variable font from 400 to 800. Its round ends match the clay. Install commands use the browser's own monospace; there is no other family.

### Hierarchy
- **Display** (800, 34px, 1.15, -0.03em): the one heading of a page; 27px at 860px and below.
- **Headline** (800, 26px, 1.15, -0.03em): a film's title and the Flick wordmark (the wordmark tightens to -0.04em).
- **Title** (800, 19px, 1.15, -0.02em): section headings. Agent names on account cards are 17px; headings in Notes are 16px.
- **Idea** (400, 20px, 1.4): what the person types on the home screen; 18px at 860px and below.
- **Body** (400, 15px, 1.45): everything else, held to 65ch where it runs on.
- **Control** (700, 15px): buttons, tabs, group legends and names in lists.
- **Chip** (600, 14px): chips and idea buttons. Hints use the same size at weight 400.
- **Label** (400, 13px): the second line under a name, durations and usage. Message times are 12px.

### Named Rules
**The Weight Before Size Rule.** In lists and options, a name is bold and its description is one small step down in a softer colour. The size of the name stays at body.

**The Steady Numbers Rule.** Times, percentages and counts use tabular figures so they do not shake as they change.

## Layout

The window is a fixed frame: a film rail on the left (272px) and one scrolling main area. The rail holds the wordmark, New film, the work in progress, the films, and the model with settings at the foot.

- **Home:** a centred column. The idea box is at most 820px, ideas 940px, the shelf of films 1060px.
- **Making:** at most 1060px. Pip, the step, the live sentence and the bar come first, then the plan (290px) beside a chalk sheet with a 40px gap.
- **Film:** the full height. The player, shot strip and transport take the space; the conversation card is 400px.
- **Settings:** one column of at most 760px, sections 40px apart, with sticky links to each section.

Spacing is tight inside a control group (8px is the most common gap, then 12px and 4px) and open between groups (20px to 40px). Cards are padded 22px by 24px, 18px in settings on small screens.

From 861px to 1180px the rail narrows to 232px and the conversation to 340px. At 860px and below the rail becomes a drawer (at most 300px) under a top bar, columns stack, the main action takes a full row and plain round buttons grow to 44px.

## Elevation & Depth

Depth is paint, not shadow. Four tones of the backdrop do the work: well is sunken, rail is behind, ground is level and lift is raised. Chalk cards lie flat on the ground.

### Shadow Vocabulary
- **Floating** (`0 14px 40px -12px rgb(5 20 14 / .5)`): panels opened from a button, toasts, and the rail when it is a drawer.

### Named Rules
**The Only Floating Things Cast Shadows Rule.** A shadow means the thing is above the page and will go away. Cards, buttons and posters have none.

## Shapes

Everything pressed is fully round (999px, or a circle). Containers curve by size: main cards and the idea box 26px; panels, notices, toasts and the message box 22px; the player and message bubbles 18px; posters on the shelf 16px; options, rail rows and script lines 14px; menu items 12px; thumbnails, frames and shots 8px. Bars are round at both ends.

There are no borders. Selection and grouping are fills. The only outlines are the focus ring (3px) and the ring around the chosen backdrop (4px yolk).

Icons are one drawn set on a 24px grid with a 1.9 round stroke, in the current text colour.

## Components

### Buttons
Soft, solid and quick to the touch.
- **Shape:** fully round, label at weight 700, icon 8px before the label.
- **Main:** clay with fired-clay text (11px 20px). Hover lightens; disabled becomes chip with soft ink.
- **Pill:** the ordinary button (9px 16px). Chalk on the backdrop, chip on a card; hover is chip-over; disabled is 60% opacity.
- **Quiet:** text only, underlined on hover, for cancel, remove and undo.
- **Round:** 40px, icon only, always with a spoken label. Play is 48px chalk; Send is 40px clay.
- **States:** main, pill, idea and round buttons press to 97% scale. Every control shows a 3px focus ring, 2px outside.

### Chips
Each chip states a current setting in words and opens a panel to change it: kind, shape and length, look and care, model. It has a down arrow and darkens while its panel is open.

### Ideas
Whole sentences to tap, in lift on the backdrop and chip on a card. Tapping fills the box and never sends.

### Cards / Containers
Chalk, 26px corners, 22px 24px padding, no border and no shadow. Film posters on the shelf are the exception: no card behind them, only the picture (232px tall, 16px corners) with its title beneath. A poster rises 4px on hover and plays.

### Inputs / Fields
- **Idea box:** a chalk composer with large type that grows with the text, the chips along its foot and the main action at the end. The whole box takes the focus ring.
- **Message box:** the same idea in chip, 22px corners, with a clay Send.
- **One-line fields and menus:** chip fill, fully round, no stroke.
- **Ranges:** an 8px track filled with yolk and a 20px round thumb, chalk on the backdrop and ink on chalk (and on Daylight).
- **Switches:** 46px by 28px, ink when on.

### Options
Choices are shown, not hidden in a menu. Short ones are round segments; ones that need a description are 14px rows. The chosen one is yolk with ink text and a check, so colour is never the only sign.

### Panels
Chalk, 22px corners, 340px wide (420px for models, 620px for the kinds of film). They open beside their button, never over it, rise 6px in 0.18s, and close on Escape or a click elsewhere.

### Navigation
- **Rail:** poster, title and length per film. The open film and hover are both the ground colour. Work in progress sits above the list with its step and a small bar.
- **Tabs:** round, soft ink; the selected one is ink with chalk text.
- **Settings links:** soft text on the ground, with a lift fill on hover.

### Progress and the Plan
A yolk bar in a well (14px on the making page, 10px by default, 7px in the rail), with the percentage and "about" a time left. Below it, the plan lists each step in plain words: a check when done, a yolk disc while running, a well while waiting. "Everything it did" unfolds the full record. When no estimate exists, a short yolk piece moves to and fro.

### Shot Strip
Every shot as a picture, as wide as it is long in time, 58px tall with 3px gaps. A 4px yolk playhead crosses it. Tapping a shot plays from there; in the script, the line being spoken turns yolk.

### Notices and Toasts
A notice is a yolk bar in the page that states what needs attention and holds the pill that fixes it; detail unfolds. A toast is ink, at the top centre, for things that happened elsewhere; problems are dark red and stay longer.

### Pip
The signature component: nine see-through looped acts (idle, type, write, voice, stage, look, draw, done, sorry) rendered by Flick itself. Pip is 330px on the idea box, 340px while making, 260px on an empty page and 84px in the work strip. The act follows the agent's real step, and on the home screen Pip types while the person does. The old act stays until the next has a picture, then they crossfade in 0.24s. Pip is decoration to a screen reader, so the same fact is always in words nearby. Pip can be hidden or held still, and is still when the system asks for reduced motion.

### Motion
State changes take 0.16s to 0.25s, with `cubic-bezier(.16, 1, .3, 1)` for anything that moves. Progress bars take 0.5s. Pip is the only constant movement besides a soft pulse or sway while waiting. Reduced motion removes all of it.

## Do's and Don'ts

### Do:
- **Do** keep clay (`#f0613a`) for the main action and put `#210b04` text on it.
- **Do** mark progress, the running step and the chosen option with yolk (`#e8b84a`) and ink text.
- **Do** build backdrop surfaces from `ground`, `rail`, `well`, `lift`, `on` and `on-soft`, so all five backdrops work.
- **Do** say what the agent is doing in a filmmaker's words ("Watching it back"), with the time left marked "about".
- **Do** give Pip a real step to act, and say the same thing in text.
- **Do** make every pressed control fully round and every card 26px.
- **Do** say what went wrong in a sentence, with the button that fixes it beside it.

### Don't:
- **Don't** separate surfaces with borders or grey lines; change the fill.
- **Don't** put a shadow on a resting card, button or poster.
- **Don't** replace Pip and the plan with a spinner.
- **Don't** use purple gradients or the old logo tile.
- **Don't** put yolk or clay text on chalk; both are fills there.
- **Don't** hide the agent's record; fold it.
- **Don't** add a second type family.
