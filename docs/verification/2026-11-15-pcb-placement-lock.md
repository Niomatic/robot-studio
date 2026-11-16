# PCB placement padlock

Owner brief 125 · 2026-11-15 · Windows desktop and isolated background web UI.

A small open/closed padlock now sits beside **Select** and **Route**, without
opening Properties. It reflects the actual saved position locks of the current
board's placed components. Closed means every placement is locked; open means
some or all are unlocked. Clicking closes all locks or opens them all together.
An empty board disables the control. Existing individual locks remain available
in component Properties.

## Shared behavior

The button sends one `pcb.placements.lock` command with project/board identity
and the complete previous placement map. A changed position, rotation, side,
lock or placement membership rejects the whole update. One Undo restores the
previous locks, including a mixed state. Other boards are untouched.

Closed locks reject movement, rotation, side changes and unplace through the
existing canonical placement checks. The existing drag hook refuses locked
placements and cancels a captured drag if its placement or lock changes.
Selection, inspection, pan/zoom and routing stay available. The toolbar toggle
is disabled while a placement, route or region gesture is active or saving.

Locks change no physical geometry. A previously current native fill keeps its
exact polygons/provenance with an updated matching source stamp; stale fill is
not promoted. Neither tracks, vias nor component poses change when toggling.

MCP parity: `set_pcb_placements_locked` accepts `locked`, optional board/project
scope and an optional guarded `expected` map. Derive that map from the
`get_pcb.placements` array, keyed by `partId`, keeping only `x`, `y`, `rotation`,
`side` and optional `locked`; omit the enriched `partId`/`footprint` fields.

## Actual UI verification

The [mockup](../pcb-placement-lock-mockup.html) preceded the implementation.
Acceptance used the real H1 package on a separate backend, without desktop input
or moving the owner's components.

1. All eight sample placements started locked. A real mouse drag on U1 selected
   it while preserving **x = 35, y = 50 mm**. Position fields remained disabled.
2. Clicking the toolbar padlock unlocked all eight in one command. The same
   mouse drag moved U1 to **x = 44.5, y = 56 mm**. This intentional physical edit
   correctly made fill stale and exposed the disconnected pads in the fixture.
3. Undo restored U1 to **35, 50 mm**, current fill and zero open connections.
   The 127 traces and one via were unchanged throughout.
4. Closing the toolbar lock restored all eight saved locks. One Undo opened
   them; one Redo closed them. Route mode remained available while closed.
5. Both themes showed the correct small padlock with an accessible action name,
   tooltip and pressed state; the finished H1 showed zero local findings.

Observed state records:
[locked drag](2026-11-15-pcb-lock-locked-drag.json),
[unlocked drag](2026-11-15-pcb-lock-unlocked-drag.json),
[restored board](2026-11-15-pcb-lock-restored.json).
Assertions comparing these records passed.

![Closed padlock beside Select and Route](2026-11-15-pcb-lock-closed-dark.jpg)

![Light theme](2026-11-15-pcb-lock-closed-light.jpg)

## Checks

- Full suite: **1,093 passed**, one optional skip; all 205 test files passed
  in 225.83 seconds (`vitest run --maxWorkers=3`). Local-server and Windows
  filesystem tests ran outside the restricted network sandbox.
- 37 targeted canonical/MCP/history/fill/placement tests passed; the two new
  toolbar rendering tests and existing Properties/drag-source tests also passed.
- Typecheck passed.
- Isolated production build passed: 312 main and 4,190 renderer modules. Live
  `out/` was not used for the verification build.
- Live desktop read-only MCP smoke passed: 175 tools, current 476-part H1 healthy.
  The owner's active workspace was preserved.
- Independent Ponytail review found no material defect in board scoping,
  concurrent drag protection, Undo/persistence, fill handling or accessibility.
- The change adds no dependencies and changes no sample geometry or package.

The reviewed scope is the placement padlock, not an editor-wide read-only mode.
Copper editing and native routing intentionally remain usable with components
locked.
