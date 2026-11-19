# Parts drawn as copies: instanced batches in the 3D view (brief 175, its open point)

Measured and looked at on 2026-11-19 in an isolated web sandbox (the worktree's own server and renderer, disposable
data, production React, the Browser pane at 1500 × 900 with a canvas of 2250 × 1278 pixels). Pointer events were sent
from the page; nothing here touched the owner's window.

Two robots: the reference **hexapod** (480 parts: 441 solid parts and 39 wires) and a **robot of 4,366 parts** — the
hexapod with one leg copied 58 more times through MCP (`duplicate_assembly`), 3,979 solid parts and 387 wires.

## What was measured, and how

- **Draw calls**: the WebGL draw functions are wrapped and counted per frame.
- **The page's share of a frame**: the time of the render callback (three walking the scene and issuing the calls).
- **The whole frame**: the same, plus waiting for the graphics card to finish (a pixel is read back after the frame).
- The machine is shared with other agents and its load swings, so the old drawing and the new one were measured **in
  one page, one after the other, three rounds each**; the table gives the median of the three medians. The old
  drawing is every part drawn by itself — the same code path the view had before (one object per part: a mesh for
  each kind of material, a line object for its edges) — switched on for the measurement only.

## A frame while orbiting

Hexapod, 480 parts:

| Display | Draw calls | The page's share | The whole frame |
| --- | --- | --- | --- |
| Shaded with edges | 937 → **106** | 1.7 → 0.4 ms | 2.1 → 1.3 ms |
| Shaded | 496 → **70** | 0.9 → 0.3 ms | 1.7 → 1.1 ms |
| Wireframe | 459 → **54** | 1.4 → 0.3 ms | 1.9 → 1.1 ms |
| Realistic (shadows, ambient occlusion) | 1,931 → **227** | 3.2 → 0.7 ms | 4.6 → 3.4 ms |

Robot of 4,366 parts:

| Display | Draw calls | The page's share | The whole frame |
| --- | --- | --- | --- |
| Shaded with edges | 8,360 → **290** | 16.4 → 1.1 ms | 19.2 → 3.2 ms |
| Shaded | 4,381 → **249** | 7.0 → 0.9 ms | 8.3 → 2.9 ms |
| Wireframe | 4,170 → **232** | 8.7 → 0.9 ms | 9.2 → 3.4 ms |
| Realistic (shadows, ambient occlusion) | 16,955 → **427** | 20.6 → 1.6 ms | 21.0 → 7.8 ms |

Those are the numbers of a quiet machine. Earlier the same day, with other work loading it, the old drawing took 50 ms
a frame with edges and 95 ms realistic on this robot, and the new one 5 and 11.

Of the hexapod's 106 draw calls, 88 are its parts — 36 batches: 52 instanced meshes (a shape has one to three kinds
of material) and 36 instanced line sets — and the rest the wires, the grid, the origin and the view's gizmo. The large
robot has 41 batches (99 draws); 172 of its draw calls are the markers of its clashes (the copied legs' wires run
through each other), one draw each.

## When something changes

Old drawing → batches, the median of the rounds; shaded with edges.

| What | Hexapod: a step | the frame after | 4,366 parts: a step | the frame after |
| --- | --- | --- | --- | --- |
| One joint moved (a drag, a slider) | 1.3 → 1.2 ms | 1.9 → 0.7 ms | 23.2 → 22.9 ms | 23.1 → 10.1 ms |
| A part picked | 4.2 → 4.4 ms | 3.2 → 1.4 ms | 14.6 → 16.3 ms | 21.0 → 3.4 ms |
| Every joint at once (a motion, the physics) | 4.1 → 4.1 ms | 2.0 → 0.8 ms | 190 → 188 ms | 24.4 → 10.7 ms |

"A step" is from the change to the end of React's synchronous work, one macrotask later; "the frame after" is the
render callback of the frames that follow.

The steps did not change: a step is React's work, and on the large robot working out where every part of the robot
stands for the joints that moved (`poseAt`, 192 joints there) and laying the wires along their ties. What the frame
after a pose still costs there is the **wires**: all 387 tubes are one mesh, whose bounds are measured again and whose
buffers are sent whole whenever one wire moves (a profile of a joint moved names `computeBoundingSphere` of that mesh
and `bufferSubData`). Neither was changed here.

## What was tried, on the hexapod, in both themes

With made-up pointer events on copies in batches:

- **Click** selects the part, **Shift+click** adds one, **double-click** opens its Details, **right-click** its menu
  with the hierarchy.
- **A joint dragged by the body** of a part it carries: grab cursor over it, 5° steps while the pointer moves, stored
  on release (`joint-dragged-by-a-copy.jpg`).
- **The gizmo** carrying everything fixed to the top plate: a carried screw is drawn 59 mm up while it is held, and
  stored there once on release (`gizmo-carrying-the-robot.jpg`).
- **A pose on every joint** (a motion's moment, a slider): the parts follow, and a click finds a part where it now is
  (`pose-on-every-joint.jpg`). **Physics** in control mode: the robot walks 381 mm on W (`physics-walking.jpg`).
- **Tab** hides the part under the pointer, again the one behind it; **Shift+Tab** shows both. A click where a hidden
  part was goes to what is seen there (`tab-hidden-cover-and-driver.jpg`).
- **Pick faces**: every part is drawn by itself on its exact solid while faces are picked; a face of the top plate is
  lit and picked, "Make it a mounting point" is offered; the batches are back when it is left (`face-picked.jpg`).
- **Display styles**: `hexapod-batched-dark.jpg`, `hexapod-batched-light.jpg` (shaded with edges), `shaded-dark.jpg`,
  `wireframe-dark.jpg`, `wireframe-light.jpg` (a part is still picked by its body: `wireframe-part-picked.jpg`),
  `realistic-dark.jpg`, `realistic-light.jpg` (soft shadows and ambient occlusion on instanced copies).
- **Group eyes**: Structure see-through — a click on a faded plate goes through to the battery behind it
  (`structure-faded.jpg`); Motion hidden (`motion-hidden.jpg`).
- **An opened sub-assembly**: the rest of the robot as ghosts that are not clicked; a part inside is
  (`opened-leg-ghosts.jpg`).
- **Windows of a piece**: one leg (`window-of-a-leg.jpg`), one part with its mounting points (`window-of-a-part.jpg`).
- **The Home page's picture** of the robot (`home-snapshot.jpg`).
- **Development React** (effects run twice, as in the owner's `npm run dev`): the same picture, a click selects.
- `robot-4366-parts.jpg`: the large robot.

## Not looked at

The owner's Electron window and a real mouse; a weak or integrated GPU; a robot whose parts are mostly different
shapes (the large robot is copies of one leg: 41 batches for 3,979 parts); Pick faces on the large robot (it draws
every part by itself, as slowly as the view was); the Parts place, the Details panel's picture of a part and the PCB's
3D board, which do not use the batches.
