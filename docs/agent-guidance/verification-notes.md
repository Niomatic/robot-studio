# Verification evidence and conditions

<!-- Original text follows. -->

`npm run mcp:smoke -- --demo` builds a complete small robot through MCP and asserts the
results (mate geometry, net naming, pin map, program flow, real compile, a compile error
pointing at the right line, checks, BOM). It passes.

**PCB v2 acceptance, brief 89 (2026-11-14).** The generated H1 now has 476 parts,
39 wires, eight mounted sourced carrier interfaces, 31 system nets, and checked
127-segment/one-via reference copper. Full native rerouting also passes with 123
segments/one via. Exact pads, NPTH, mating/header assemblies, current budgets,
source courtyard routing, local libraries and models reach the same native board.
Native DRC, parity, carrier/system ERC and engineering failures are zero. The
self-contained 67-file fabrication ZIP and STEP/GLB are in
`docs/verification/pcb-v2/`; model accuracy, assembly and fabricator conditions are
explicit. Hardware validation is false; some model details are dimensional envelopes
or nominal, and current Arduino cross-compilation was not available. The immutable
core acceptance passed 693 tests/one intentional skip in 124 files, typecheck and
isolated production build. Later concurrent UI/Build/Package changes have a separate
bounded typecheck/build record, not that full-suite claim. A subsequent privileged
MSVC run of the current firmware safety fixture passed all four cases; the earlier
restricted run described in the Tests row failed before creating its compiler log.
See `docs/verification/2026-11-14-pcb-v2.md` for exact source hashes and coverage.
The owner's existing 457-part project was not overwritten; open the sample to load
the new reference. The live window remains healthy.

**PCB rendering (brief 101, 2026-11-14).** The board canvas itself now uses familiar
EDA colors and fine outlines in 2D, and satin mask faces, FR4 edges, plated pads,
masked traces, local studio reflections and shadows in 3D. Actual copper, pads,
bores and component transforms are unchanged. CAD faces batch by material (the
Adafruit 815 model: 2,087 draws to 18 with identical bounds/triangles). Derived IDs
and corner marks are explicitly review artwork, controlled by `showReferences`;
native export remains the source of fabrication silkscreen. Source material colors
are preserved, and only exact substrate-envelope matches inherit a declared PCB
color. Detailed Pi/ESP32 and several other component interiors are still absent;
envelopes remain identified. Mockup: `docs/pcb-rendering-mockup-v4.html`.
Evidence: `docs/verification/2026-11-14-pcb-rendering-v4.md` (745 full-suite passes,
one optional skip; final rendering delta 122 passes; typecheck, isolated build,
live read-only smoke and dark/light 2D/3D browser inspection passed).

**Checked PCB routing (brief 105, 2026-11-14).** The Route tool now exposes
45/90/free legs, alternate bends, net-rule/custom widths, cursor grid, enabled via
destination, Back/Finish/Cancel and exact pad/track/via anchors. Upstream worker
checks preview candidate copper and gate atomic path commits, including net width,
clearance, holes, edges and all-layer through-vias. Existing defects are compared
by physical identity; revision/catalog/copper changes reject stale results.
Repeated in-place destinations and existing same-net through-vias are reused.
`check_pcb_path` / `route_pcb_path` match the UI, and routing preferences are shared
through `set_ui_state`. Project/catalog source changes cannot leave old diagnostic
markers on another board. This does not embed KiCad PNS or add pours/differential
pairs. Full checkout suite: 800 passed / one optional skip; final routing regression
set 42 passed, typecheck, isolated production build and live read-only smoke passed.
Evidence and limitations: `docs/verification/2026-11-14-pcb-routing-v5.md`,
`docs/pcb-core-capabilities.md`.

PCB placement padlock (brief 125, verified 2026-11-15): the small open/closed
icon beside Select/Route locks or unlocks all placed component positions on the
current board in one guarded command/Undo. It reflects actual saved locks, keeps
selection and routing usable, rejects stale placement snapshots and preserves
current native fill without moving copper or components. Actual locked/unlocked
mouse drags and both themes were inspected in an isolated web H1; the live
desktop's current workspace/project were retained. Evidence:
`docs/verification/2026-11-15-pcb-placement-lock.md`.

Native PCB Drag/Slide, units and Board Setup v2 (briefs 130–132, 2026-11-15):
actual KiCad DRAGGER powers connected track Slide, free-angle corner Drag and
multilayer via Drag, with native previews, source guards, final DRC/refill,
recovery, Cancel and one Undo per edit. Track free-angle Drag uses Highlight;
vias support Drag, not Slide. UI tools and `begin_native_pcb_drag` share the core.
One saved mm/mil/in preference converts PCB entry/readouts without rescaling
canonical mm/nm geometry or invalidating physical fill. Board Setup v2 was mocked
up first, has actual perspective via/stack leaders, stable pages and a native
caption safe area. H1 code/package/live use checked Drag and Slide copper:
129 segments, one via, current fill, zero opens/native DRC findings. Acceptance:
1,191 full-suite passes/one optional skip, 77 direct native proofs, typecheck,
isolated production build, 42 responsive/theme/unit layout measurements and
actual UI commit/Undo/rejected-Finish/correction/Cancel. Evidence:
`docs/verification/2026-11-15-pcb-drag-units.md`.

Native PCB Net Classes and visual Board Setup (briefs 127–128, 2026-11-15): named
board-local classes save explicit membership, min/preferred/max widths, clearance
and inherited/custom through-via dimensions. Actual KiCad PNS, native fill/DRC,
DSN/SES and portable outputs share those rules; lower global floors never replace
the per-net constraints. The enlarged Board Setup keeps a stable header/navigation/
footer across its six pages, with actual draft isometric stack and rule diagrams.
H1 code/package use Logic power and Control and data over 29 nets, retaining its
127 tracks, one via, native pours, keepouts and component locks. UI class edits,
CAS/Undo, both themes and fixed bounds were checked in a private web workspace.
Evidence: `docs/verification/2026-11-15-pcb-netclasses.md`.

