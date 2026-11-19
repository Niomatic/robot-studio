# A pose costs what moved: the wires' mesh and the forward kinematics (brief 175, its open points)

Measured and looked at on 2026-11-19 in an isolated web sandbox (the worktree's own server and renderer, disposable
data, production React, the Browser pane at 1500 × 900 with a canvas of 2250 × 1278 pixels). The machine was quiet
(2–12 % load) while the numbers below were taken. Pointer events were sent from the page; nothing here touched the
owner's window.

Two robots, as in `../robot-instancing-v1`: the reference **hexapod** (480 parts, 18 joints, 39 wires) and a **robot of
4,366 parts** — the hexapod with one leg copied 58 more times through MCP (`duplicate_assembly`): 192 joints, 387 wires.

## What was measured, and how

- **A step**: from the change (`setJointPreview`) to the end of React's synchronous work. It is timed three microtasks
  after the change — checked: the wires' buffers are written by the second. (The earlier measurements waited one
  macrotask; in a pane that is visible that takes the browser's own rendering in, and reads ten times too high.)
- **The frame after**: the render callback of the frames that follow — the page's share of a frame — and, separately,
  **the whole frame**: the same plus waiting for the graphics card (a pixel is read back after the frame).
- **Old against new in one page**: a switch, there for the measurement only and taken out before the commit, brought
  the code back as it was — the forward kinematics for every part of the robot (`attachedParts` for every joint), the
  tube builder as it was, all wires of a look in one mesh, its whole buffers sent and its bounding sphere measured over
  every vertex. Old and new were run one after the other, five rounds each (three for every joint at once) of 40–60
  steps; the tables give the median of the rounds' medians. The rounds agreed within a few per cent.
- **What moves**: one joint at the root of a leg (it carries 50 parts), one deep in a leg (13 parts), a motion playing
  (the hexapod's "Walk forward": 18 joints, a moment every sixtieth of a second), every joint at once (what the physics
  drive does), and one joint moving while every joint is away from where the project has it (a slider while a pose is
  shown).

## Hexapod, 480 parts

39 wires as the server laid them (36,690 vertices, one bunch), 106 draw calls. Old → new, in ms.

| What moves | A step | The frame after: the page's share | the whole frame |
| --- | --- | --- | --- |
| One joint, at the root of a leg | 1.0 → **0.3** | 0.7 → 0.5 | 2.5 → 2.0 |
| One joint, deep in a leg | 0.8 → **0.2** | 0.7 → 0.5 | 2.5 → 1.9 |
| A motion playing (18 joints) | 3.0 → **0.9** | 0.6 → 0.6 | 2.6 → 2.1 |
| Every joint at once (18) | 3.0 → **0.9** | 0.6 → 0.6 | 2.6 → 2.0 |
| One joint, while every joint is posed | 3.0 → **0.4** | 0.6 → 0.5 | 2.5 → 2.0 |

A frame while orbiting, for comparison: 0.4–0.6 ms the page's share, 1.6 ms whole.

## Robot of 4,366 parts

387 wires along their routes (405,486 vertices in 9 bunches; the count was the same before, between and after the
runs), 114 draw calls. Old → new, in ms.

| What moves | A step | The frame after: the page's share | the whole frame |
| --- | --- | --- | --- |
| One joint, at the root of a leg | 45.0 → **1.9** | 4.6 → **1.1** | 7.7 → 4.2 |
| One joint, deep in a leg | 39.1 → **1.1** | 3.0 → **1.1** | 6.9 → 3.7 |
| A motion playing (18 joints) | 51.6 → **2.5** | 4.1 → **1.1** | 8.3 → 4.1 |
| Every joint at once (192) | 123.9 → **18.0** | 3.7 → 4.5 | 8.1 → 10.5 |
| One joint, while every joint is posed | 123.5 → **2.5** | 3.6 → 1.9 | 6.9 → 4.7 |

A frame while orbiting: 0.5–0.7 ms the page's share, 2.6–3.0 ms whole. So a joint dragged or a motion playing now
costs a step of 1–3 ms and a frame that is the frame the view draws anyway. Run once more on the code as it was
merged (rebased onto `main`): one joint a step of 1.7 ms (the worst of 40: 2.7) and a frame of 1.2 ms (2.3), a motion
playing 2.3 ms (3.4) and 1.0 ms (1.2). `robot-4366-parts-posed.jpg` is that robot with seven joints posed: the copied
legs stand in a grid beside the hexapod, and every one of their wires runs to the one body.

Those numbers are with the wires **along their routes**: when they were taken, the sandbox's server could not lay 387
wires — most of them over a metre long, from a copied leg to the one body — within its limit ("The background
computation did not finish within 120 s and was stopped"), so the page kept drawing them along their routes. Along its
route a moving wire often changes its number of points (a corner is drawn with a point every ten degrees), and its mesh
has to be made anew: all wires in the old code — which is why its step is 45 ms here — and the wire's bunch of 48 now.

## Robot of 4,366 parts, the wires as the server lays them

Taken afterwards, the same day, once the server's wire laying had been mended (commit ef74b5d, `../wire-laying-v1`): the
merged code on top of it, the 387 wires laid — **2,067,198 vertices in 17 meshes**, the count the same before, between and after the runs —, 245 draw calls, a canvas
of 2250 × 1278. The new code alone (the switch back to the old code is no longer in it): five rounds of
40 steps (three of 20 for every joint), the median of the rounds' medians, and the worst single step or frame of all
rounds. In ms.

| What moves | A step (worst) | The frame after: the page's share (worst) | the whole frame |
| --- | --- | --- | --- |
| One joint, at the root of a leg | **0.7** (1.9) | **1.1** (2.5) | 3.4 |
| One joint, deep in a leg | **0.7** (1.1) | **1.0** (1.4) | 3.2 |
| A motion playing (18 joints) | **1.3** (3.4) | **1.2** (2.6) | 3.7 |
| Every joint at once (192) | 24.9 (34.5) | 8.7 (14.0) | 15.3 |
| One joint, while every joint is posed | **1.0** (2.1) | **1.1** (2.1) | 3.9 |

A frame while orbiting there: 0.9 ms the page's share, 3.0 ms whole. So with five times the vertices of wire, a joint
dragged or a motion playing costs what it cost with the wires along their routes — a step of about a millisecond and
the frame the view draws anyway. A first run before the change described next (a canvas of 2250 × 1215, 266 draw
calls) gave the same within the noise: 0.6, 0.6, 1.3, 19.5 and 0.9 ms a step.

What the code as it was cost in this state was timed before the work began, in another page (below): one joint a step
of 16.2 ms and 14.2 ms of the page in the frame after, a motion playing 21.5 and 12.2 ms, every joint at once 152 and
12.8 ms. It is not an interleaved comparison — the old code is not in the page any more — but the same robot, the same
laid wires and the same pane.

### A wire keeps its shape until its new one comes

Timing this showed something the eye would have: since the server answers `wires.shapes` in pieces, a pose that came to
rest lost, with the first answer, every wire that was still being laid — the window kept only what the answer named —,
and drew those along their routes until their shapes came. Sampled every 25 ms after a pose of the first leg was set:

| | Before | Now |
| --- | --- | --- |
| Hexapod, three joints of a leg posed (36,690 vertices of wire) | at 284 ms the leg's wires jump onto their routes (37,074 vertices), at 1,005 ms to how they are laid | carried from 26 ms on; at about 1,000 ms to how they are laid — one change |
| 4,366 parts, seven joints posed (2,067,198 vertices) | a second after the pose 980,550 vertices: over a million vertices of wire gone, the wires still being laid drawn along their routes — those of legs that had not moved among them (a long wire is laid again when anything in the box of its ties moves); 1.55 million after 14 s, still coming back | 2,067,198 throughout: every wire keeps its shape, carried by its ties, and takes its new one as it is laid |

Each wire the window holds now carries where its parts stood when it was asked for (`heldAfter` in
`features/robot/wireCarry.ts`), so it goes on being carried from there whatever came with later answers.

### Before the work, and half-way

Before the restart that stopped the server laying them, it had laid the wires once (the page then drew 2.07 million
vertices), and two things were measured in that state:

- The committed code, before anything was changed (one of its two wire meshes had 528,288 vertices; 290 draw calls,
  172 of them clash markers): one joint — a step of 16.2 ms, a frame of 14.2 ms the page's share, 15.3 ms whole; a
  motion playing — 21.5, 12.2, 21.1 ms; every joint at once — 152, 12.8, 17.6 ms. A profile of 60 steps of one joint
  named `computeBoundingSphere` of the wires' mesh (752 ms), `bufferSubData` (438 ms) and `poseAt` (97 ms, 81 of them
  in `attachedParts`).
- An interleaved run of old against new in that page (five rounds; the new code then still one mesh for all wires):
  one joint 15.6 → 0.6 ms a step, 10.4 → 1.1 ms the page's share of the frame, 13.8 → 5.9 ms the whole frame; a motion
  playing 21.5 → 1.3, 10.1 → 1.2, 13.6 → 6.2 ms; every joint at once 187.9 → 26.3 ms a step. The vertex count was not
  recorded during that run, so it is given as an indication.

## Why the wires are in bunches, and their buffers are not "dynamic"

With one mesh for all wires, a leg that moved still cost the whole frame some 3 ms more than a frame costs although
only 481 kB went to the graphics card in a step (16 calls: the matrices of the batches the leg's parts are in, and the
stretches of three wires). The driver, sent a stretch of a buffer, seems to copy the whole buffer. Measured in one page,
two rounds, the whole frame after one joint moved, in ms:

| The wires' buffers | Round 1 | Round 2 |
| --- | --- | --- |
| No wires shown (what a frame costs there) | 5.3–5.6 | |
| One mesh, usage "dynamic" | 15.2 | 16.6–18.5 |
| One mesh, three's default usage | 5.1–5.4 | 7.9–9.2 |
| Bunches of 48 wires, default usage | 5.5–5.7 | 5.4–5.5 |
| Bunches of 16 | 5.5–5.8 | 5.4–5.5 |

So: bunches of 48 (the hexapod's 39 wires are one bunch and one draw, as before; 387 wires are nine), and no usage hint.

## Under the pointer

three tries a ray on every triangle of a mesh. On the 4,366-part robot one ray through the middle of the view cost
185 ms on the robot's group with the committed code — 33 ms in one of its two wire meshes alone, while the parts take
under a millisecond. Now a wire is looked at only when the ray crosses its box, and then stretch by stretch:

| One ray through the middle of the view | Before | Now |
| --- | --- | --- |
| The wires' meshes (405,486 vertices), three's own test called on the same meshes | 41.9 ms | **0.46 ms** |
| The whole robot (parts and wires) | — | 1.2 ms |

A joint dragged by the body of a part with made-up pointer events (the lower-leg servo of one leg, 5° steps): with a
part on a joint selected, a pointer move over the robot costs 1.2–2.3 ms and the press 3.2 ms; while the drag goes on
the view is no longer asked what is under the pointer (the drag follows the pointer by itself), and a pointer move
costs **1.1 ms** (mean 1.3, the worst of 24 moves 3.7) with a frame of 0.9 ms the page's share. Half-way through this
work — the poses already cheap, the wires tried by their boxes only — the same move cost 18–37 ms and the press 70 ms:
the view looked through the whole robot at every move.

## What was tried, on the hexapod, in both themes

With made-up pointer events on the wires as they are drawn now:

- **A click** on a wire selects it (the outline unfolds to it), **Shift+click** adds a second wire, a click on the
  first again leaves it alone selected; the selected wire is drawn in its own mesh (`wire-picked-dark.jpg`,
  `wire-picked-light.jpg`).
- **Right-click** on a wire opens its menu — its name and id, the hierarchy, Details, Specifications, Hide, Delete
  (`wire-menu-dark.jpg`).
- **A pose** on four joints: the wires are carried along by the parts they are tied to (`pose-wires-follow-dark.jpg`,
  `pose-wires-follow-light.jpg`), and a wire is picked where it now lies.
- **An opened sub-assembly**: the wires of the leg as they are and picked by a click; the others ghosts that a click
  goes through (`opened-leg-ghost-wires-dark.jpg`, `opened-leg-ghost-wires-light.jpg`).
- **The Wires group see-through**: drawn faintly, a click goes through (`wires-faded-dark.jpg`,
  `wires-faded-light.jpg`); **hidden**: no wire mesh is left in the scene.
- **Display styles**: shaded (`wires-shaded-dark.jpg`), wireframe (`wires-wireframe-dark.jpg`,
  `wires-wireframe-light.jpg`), realistic with the wires' shadows (`wires-realistic-dark.jpg`,
  `wires-realistic-light.jpg`).
- **The Home page's picture** of the robot holds its wires, framed by the boxes the tubes keep
  (`home-snapshot-dark.jpg`, `home-snapshot-light.jpg`).

## Not looked at, and what is left

The owner's Electron window and a real mouse; a weak or integrated GPU; development React. On the large robot: old
against new in one page with the wires as laid (the new code alone was timed there, see above); the physics drive
(every joint at once is its case: a step of 18–25 ms there, nearly all of it building 387 tubes again, and a frame in
which every buffer goes). A wire that keeps its shape while its new one is laid keeps it for as long as the laying
takes — on the large robot up to a minute. A joint turned by its ring and parts carried by the gizmo still have the view look under the pointer at every
move; only the drag by a part's body switches that off. Hovering and clicking parts is three's own test, a copy at a
time, as before.
