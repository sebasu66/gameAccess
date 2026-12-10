# Designing a Game Access collection page (JSON)

A collection page is described by **one JSON document**. You write it, Game Access applies it, and you look at the result
with `collection_preview`. Nothing else is needed: no code, no files to edit by hand.

## Workflow

1. `collection_design_guide` — this document (read it once).
2. `collection_design_list` — the examples that come with the app (`carreras`, `minimo`), the designs saved before, and the
   pictures you can use (`gallery` = built into the app, `uploaded` = sent through MCP).
3. `collection_design_get` with `name: "carreras"` — read an example and start from it. With `collection: "<id>"` it returns
   the design a collection has now.
4. `collection_asset_upload` — send each picture you need (PNG, WebP, JPEG or GIF, up to 6 MB; cut-outs with transparent
   background work best). It answers with the reference to put in the design: `asset:<file>`.
5. `collection_design_set` — send the document. It validates (values out of range are brought back to their range),
   applies it to a collection, optionally saves it as a file and returns `warnings`. Read them: they list pictures that
   do not exist, elements that were dropped, etc.
6. `collection_preview` — a picture of the page. Look at it, change the JSON, `collection_design_set` again, repeat.

## The document

```json
{
  "format": "gameaccess-collection-design", "version": 1,
  "name": "Carreras",
  "layout": "mosaico",
  "grid":   { "order": "added|az|za", "size": "s|m|l", "art": "cover|wide" },
  "mosaic": { "banner": FRAME, "left": FRAME, "right": FRAME, "grid": { "kind": "regular|event", "bg": "none|image", "art": "<picture>" } }
}
```

Only `layout: "mosaico"` can be designed this way for now. The page is: a **banner** anchored to the top of the screen
(behind the breadcrumb, reaching the top edge), a **left column**, a **right column** (it is the left one mirrored: its
pictures come out flipped, its texts stay readable) and the **grid of games** in the middle. The grid's own `bg` is `"image"` (the picture `art` is drawn behind the games, filling the grid area) or `"none"`; `kind: "event"` is a reserved value that still draws a regular grid. Games are not part of the
design (they are chosen with `games` in `collection_design_set`).

### FRAME (banner, left, right)

| property | meaning |
|---|---|
| `on` | `true` shows the frame; `false` hides it (its content is kept) |
| `size` | banner: height in % of the screen height (8–60). Columns: width in % of the screen width (6–40) |
| `bleed` | columns only. `true` lets the elements go past the column's box into the grid (a character that reaches over the games, for depth). The background stays inside the box. Default `false` |
| `fade` | 0–100. Feathers one edge of the background over that % of the frame, so it blends with the page instead of ending in a hard line. Default `0` |
| `fadeEdge` | `"top"`, `"bottom"`, `"left"` or `"right"`: the edge that dissolves. Default: the edge that meets the grid (`right` for the left column, `left` for the right one, `bottom` for the banner) |
| `border` | `{ "show": bool, "color": "#rrggbb", "width": 0.5–8 }` |
| `bg` | the background, see below |
| `adorn` | `{ "layers": [LAYER…], "focus": 0–20, "focusDepth": 0–100, "parallax": 0–2, "smoke": 0–1.5 }` |

`bg`: `{ "kind": "none|solid|gradient|image", "color": "#rrggbb", "color2": "#rrggbb", "angle": 0–360, "alpha": 0–1, "alpha2": 0–1, "art": "<picture>" }`.
`solid` uses `color`/`alpha`; `gradient` goes from `color` (opacity `alpha`) to `color2` (opacity `alpha2`) at `angle`
degrees; `image` uses `art` with `alpha` as its opacity. Use alpha below 1 so the page behind shows through.

`adorn.parallax` is how much the layers move with the pointer (0 still, 1 normal). `focus` blurs layers that are far
(in `depth`) from `focusDepth` — an auto-focus effect; 0 turns it off.

### LAYER — the elements inside a frame

Layers are drawn in **depth** order (0 = far background, 100 = nearest) and a nearer layer moves more with the pointer.
Positions are **percentages of the frame's box** (`x`: 0 left … 100 right, `y`: 0 top … 100 bottom, of the layer's
center; values outside 0–100 push it partly out of the box). Every property is optional; the defaults are shown.

Common to all kinds:

| property | default | meaning |
|---|---|---|
| `id` | random | any short unique text |
| `kind` | — | `image`, `text`, `icon` or `smoke` |
| `x`, `y` | 50, 50 | center, in % (−50…150) |
| `size` | 40 image, 18 text, 5 icon, 50 smoke | image/icon/smoke: width in % of the box width. **text: the letter height in % of the box height** |
| `depth` | 50 | 0–100 |
| `hidden` | false | kept but not drawn |
| `opacity` | 1 (smoke .7) | 0–1 |
| `blend` | normal | `normal screen multiply overlay soft-light lighten color-dodge darken color-burn hard-light difference exclusion hue saturation color luminosity` |
| `blur` | 0 | px, 0–40 |
| `rotate` | 0 | degrees, −360…360 |
| `stretch` | 100 | height as % of the width (100 = not deformed), 10–400 |
| `skewX`, `skewY` | 0 | degrees, −80…80 |
| `flip`, `flipY` | false | mirror horizontally / vertically |
| `brightness`, `contrast`, `saturate` | 100 | %, 0–300 |
| `hue` | 0 | degrees, −180…180 |
| `gray`, `sepia`, `invert` | 0 | 0–1 |
| `shadowAlpha` | 0 | 0 = no shadow; 0–1 |
| `shadowColor`, `shadowBlur`, `shadowX`, `shadowY` | #000000, 8, 0, 4 | the shadow follows the drawn shape (also text); X/Y 0 gives a glow. Sizes are tenths of % of the box width |
| `motion` | float (text: none) | `none float sway spin spin-back`; `time` = seconds per cycle (0.2–60, default 6) |

`image` — `src` is the picture (see *Pictures*). `radius` 0–50 (% rounded corners, 50 = circle), `fade` 0–50 (% soft edges),
`strokeWidth`/`strokeColor` (a border), `tint` 0–1 with `color` (colorize the picture).

`text` — `text` (up to 200 characters, `\n` for new lines), `font`, `weight` 100–900, `italic`, `underline`, `upper`,
`align` (`start|center|end`), `spacing` (letter spacing, hundredths of em, −20…100), `leading` (line height 0.5–3),
`color`; gradient fill: `gradient` 0–1 (0 = off, 1 = full) from `color` to `color2` at `angle`; outline: `strokeWidth`
(0–40, tenths of %) and `strokeColor`; text box: `boxAlpha` (0 = none), `boxColor`, `boxPad` (0–20), `boxRadius` (0–50).
Fonts: `display` (the app's titles), `text`, `mono`, `scene` (Anton), `round` (Outfit), `tech` (Audiowide),
`condensed` (Barlow Condensed), `narrow` (Saira Condensed), `slab` (Teko), `sport` (Rajdhani), `retro` (Archivo Black),
`ui` (Inter), `serif`, `script`.

`icon` — `icon`: `star heart gamepad trophy flame zap crown skull ghost sword shield rocket`; `color`, `line` (stroke
weight 0.25–4), `fill` (true = filled).

`smoke` — an animated cloud: use `blend: "screen"`, `color`, `opacity`, `size`, `time`.

### Pictures

A picture is one of:

- `gallery:<set>/<kind>/<name>` — built into the app (`collection_design_list` shows them: set `carreras` has `fondos/bandera`,
  `recortes/auto-27`, `recortes/piloto-27`, `recortes/rueda-27`).
- `asset:<file>` — one you uploaded with `collection_asset_upload`.

A path of a file on one PC is not valid in a design.

**Style packs built into the app.** For each of `rpg scifi terror shooter tactico moba supervivencia carreras deportes
plataformas arcade estrategia retro anime`:

- `gallery:<style>/personajes/heroe`, `heroe-2` (left column) and `antagonista`, `antagonista-2` (right column). All face
  right: the right column mirrors them, so they face each other.
- `gallery:<style>/fondos/banner` (3:1), `columna` (tall, behind a character) and `grilla` (dim, behind the games).
- `gallery:<style>/iconos/emblema` (no text) and `gallery:<style>/varios/titulo` (a lettered title of the style, in Spanish).

For a column background use `bg: { "kind": "image", "art": "gallery:<style>/fondos/columna" }` with `fade` 40–70: the edge
next to the grid dissolves.

## Design advice

- Think in layers of depth: far background picture (depth 10–20, `overlay`/`soft-light` blend, low opacity), the subject
  cut-out (60–85) with a soft shadow, the title (65–90) on top. Different depths give the pointer parallax.
- A title reads better with `shadowAlpha` 0.6+ and `shadowBlur` 10–20, or a thin `strokeWidth` (0.8–1.5) in a dark color.
- Banners are very wide (about 6:1): put the title on one side (`x` 25–30) and the subject on the other (`x` 70–75).
  Columns are tall and narrow (about 1:2.8): stack a picture and a label.
- Frames' `bg` with `alpha` < 1 lets the page's own background through; keep text contrast in mind.
- Keep each uploaded picture below ~1.5 MB; WebP with transparency is the best format for cut-outs.

## Covers of one collection

The design is only the look of the page. To show a **different cover for a game only inside this collection** (its general card and
the other collections keep theirs) use `collection_cover_set` with `collection`, `app_id` and `cover` (a `gallery:` or `asset:` reference, a web
address or a file path; empty removes it). Covers are 600×900 (2:3). `collection_design_list` shows each collection's `covers`.

## Entrance timeline (`mosaic.intro`)

An optional cinematic sequence that plays every time the collection's page opens: an **array of steps**; each one animates one thing
from its own start second, so steps that overlap in time run together and steps that begin when another ends are chained.

```json
"intro": [
  { "target": "banner:title", "effect": "fade",       "start": 0,   "duration": 1.2, "ease": "soft" },
  { "target": "banner:title", "effect": "zoom-out",   "start": 1.2, "duration": 0.8, "ease": "smooth" },
  { "target": "left",         "effect": "slide-right","start": 1.6, "duration": 0.9, "distance": 15 },
  { "target": "right",        "effect": "slide-left", "start": 1.6, "duration": 0.9, "distance": 15 },
  { "target": "games",        "effect": "fade",       "start": 2.4, "duration": 0.8 }
]
```

| field | meaning |
|---|---|
| `target` | `banner`, `left`, `right` (a whole frame, background and elements), `grid` (the grid's picture), `games` (the games themselves) or `<frame>:<layer id>` (one element, e.g. `banner:title`, `left:image`). Layer ids come from the design's layers |
| `effect` | `fade`, `slide-left` (comes in from the right), `slide-right` (from the left), `slide-up` (from below), `slide-down` (from above), `zoom-in` (grows), `zoom-out` (shrinks into place), `wipe` (revealed left to right) |
| `start` | seconds after the page opens, 0–20 (default 0) |
| `duration` | seconds, 0.1–10 (default 0.8) |
| `ease` | `smooth` (default), `soft`, `snap`, `bounce` |
| `distance` | slides only: how far it travels, in % of the screen width, 0–60 (default 12) |

Before its `start`, an animated thing is held at its first look (e.g. invisible for `fade`), so "reveal the logo, then the rest" is
just later `start` values for the rest. At most 40 steps. A `target` that does not exist is skipped. When the sequence ends everything is as designed.

## Games as a slider (`mosaic.grid.view`)

By default the games are the usual grid. Set `mosaic.grid.view` and the games become **big pictures between the banner and the side columns**;
touching one opens it (logo, description, Play and details buttons) while the others stay as bars. Layout is the same design: banner + left/right columns + slider.

| `view` | look |
|---|---|
| `"grid"` | the usual grid of covers (default; no `slider` needed) |
| `"diagonal"` | tall bars leaning sideways, like the Racing page |
| `"vertical"` | narrow **straight** vertical sticks (no lean), for straight columns at the sides, like the strips of the Game Access page |
| `"horizontal"` | horizontal strips stacked, using the landscape picture; the open one grows taller |

Use `diagonal` (leaning bars) when the page has a banner above like Racing; use `vertical` with straight side columns. Any view can lean with `slant`.

`mosaic.grid.slider` customizes it (every field optional; defaults depend on the view). Three levels: the grid, the open game, the container's background — and the picture of each game.

| field | meaning |
|---|---|
| `art` | `"wide"` the game's landscape picture, `"cover"` its portrait cover (a cover set with `collection_cover_set` wins) |
| `count` | 2–10 bars at once; arrows page through the rest |
| `height` | 30–100: height of the slider in % of its space (the rest shows the container's background) |
| `slant` | −30…30 degrees of lean (diagonal/vertical lean sideways; horizontal tilts up). 0 = straight |
| `open` | 1–10: how many times wider (taller) the open bar is |
| `gap` | 0–8: space between bars |
| `transition` | narrow→open: `"grow"` (eases), `"spring"` (bounces a little), `"fade"` (same width, only the picture and info change), `"none"` |
| `labels` | number and name on closed bars |
| `logo`, `icon`, `text`, `buttons` | each `{ "show": true, "at": "top" \| "center" \| "bottom" }`: what the open bar shows (the game's logo, its icon, the description, Play/details) and where |
| `parallax` | the picture drifts slightly against the pointer |
| `back` | the container's background, see below |
| `fit` | `{ "closed": {x,y,scale}, "open": {x,y,scale} }`: how every picture sits in its bar |
| `fits` | `{ "<app id>": { "closed": {…}, "open": {…} } }`: a game's own fit; what it leaves out uses `fit` |

A fit is `{ "x": 0–100, "y": 0–100, "scale": 0.5–4 }`: `x`/`y` is the part of the picture kept at the centre (50/50 = middle), `scale` enlarges it (1 fills the bar).

`back` is `{ "kind", "texture", "color", "color2", "angle", "strength" }`: `kind` is `"none"`, `"texture"` (`texture`: `stripes`, `dots`, `grid`, `carbon`, drawn in `color2` over `color`, `strength` 0–100 its opacity), `"gradient"` (`color` to `color2` at `angle` degrees), `"game"` (a gradient from the colours of the open game's cover; `color`/`color2` show until they are read) or `"reflect"` (the bars are reflected below, like Racing; `strength` is how dark the reflection is; the bars use 78 % of the height so it fits).

```json
"grid": { "kind": "regular", "bg": "none", "view": "vertical", "slider": {
  "art": "cover", "count": 7, "height": 85, "transition": "spring",
  "logo": { "show": true, "at": "top" }, "icon": { "show": true, "at": "top" }, "text": { "show": true, "at": "center" }, "buttons": { "show": true, "at": "bottom" },
  "back": { "kind": "game", "color": "#3a0b0b", "color2": "#07090d", "angle": 180 },
  "fits": { "1086940": { "open": { "x": 30, "y": 50, "scale": 1.2 } } } } }
```

## Pictures: where they can come from

A picture reference (`art`, a layer's `src`) is one of: `gallery:<set>/<kind>/<name>` (built in), `asset:<file>` (uploaded with `collection_asset_upload`)
or a web address `https://…`. In the editor the player also picks pictures from **SteamGridDB** (a button beside every "choose picture"; it needs their
key in Settings › Appearance): the picture is kept as its web address. An AI can use SteamGridDB pictures too through `game_art_options` (then pass the `url`).
