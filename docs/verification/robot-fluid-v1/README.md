# Fluid Robot place, and editing through the hierarchy (brief 175)

Measured and looked at on 2026-11-19 in an isolated web sandbox (the worktree's own server and renderer, disposable
data, production React), on the reference hexapod: 480 parts, 18 joints, 39 wires. Pointer events were sent from the
page; nothing here touched the owner's window.

## The window: time on its thread

| What | Before | After |
| --- | --- | --- |
| A joint dragged by a part's body, per move of the pointer (the event handler) | ≈ 24 ms (as a store preview) | 0.7 ms |
| A pose tried through the store (a slider, a motion's moment), per step | 23.7 ms (max 41) | 1.4–2.3 ms |
| Every joint moving at once (a motion, the physics), per step | — | 4–8 ms |
| A click on a part | 47 ms (max 78) | 6–7 ms |
| A part on a joint picked (the limb used to be built again) | 47 ms | 4–5 ms |
| The gizmo carrying the whole robot, per move | — | 1.1 ms |
| A frame of the 3D view (937 draw calls) | 2–5 ms | 2–5 ms |

"Per step" is from the change to the end of React's synchronous work, one macrotask later; a frame is the time of the
render callback. Three hundred selections in a row, with no frame between them, raise no error (they tripped React's
update-depth guard while the outline set state on every selection).

## The server: how long its thread stood still

Measured by pinging it over the window's socket every 25 ms after a command.

| After | Before | After |
| --- | --- | --- |
| A part renamed | ≈ 350 ms (worst wait 416 ms) | 50 ms |
| A joint moved | ≈ 350 ms | 50–100 ms |
| The top plate moved (every wire laid again) | ≈ 1.4 s | 50–75 ms |
| A window asking how the wires lie in a new pose | ≈ 1.0 s (answer after 1.5 s) | 0 ms (answer after 1.5 s, worked out in the compute thread) |

## Pictures

- `hierarchy-menu-and-details-dark.jpg`, `…-light.jpg` — the right-click menu of a servo starting with its hierarchy
  (Hexapod H1 › Leg L1 › Tibia › the servo), and the same under the head of its Details, each level with Edit.
- `sub-assembly-window.jpg` — the window of one leg (`?view=assembly:A3`): the leg alone, its own outline.
- `part-window-shape.jpg` — the window of a plate made from a template (`?view=part:…`), on Shape: its dimensions.
- `joint-dragged-by-its-body.jpg` — a leg raised by dragging the tibia servo: the femur joint follows in 5° steps.
- `gizmo-carrying-the-robot.jpg` — the top plate, which carries everything, lifted by the gizmo before it is let go.

## Not looked at

The owner's Electron window and a real mouse; the editor windows opened through the desktop shell (they were opened by
address); the development build of React; a robot larger than the hexapod; the realistic display.
