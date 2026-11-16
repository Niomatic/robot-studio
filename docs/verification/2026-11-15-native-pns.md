# Native KiCad Push & Shove integration

Verified on Windows x64 on 2026-11-15 for owner brief 108. The app's compact PCB
routing controls now call the actual KiCad C++ PNS engine. This is an in-app
integration over Robot Studio's shared model, not an embedded KiCad editor.

## Source and runtime

- KiCad **10.0.8**, exact official source commit
  `e432beac2668303194ba2040274f9e5efe773fc0`.
- `native/pns/` contains the host, adaptations, CMake/PowerShell build and actual
  process verification. `third_party/kicad-pns/` contains provenance, dependency
  pins, GPL/copyright and dependency notices. The routing/geometry algorithms are
  upstream PNS/kimath/Clipper2, not a new TypeScript router.
- Official wxWidgets 3.3.3 and Boost 1.90.0 inputs are hash-verified. A fresh
  `native/pns/build.ps1 -Acquire -BuildOnly` build succeeded independently of the
  exploratory spike directory. The managed runtime is `.tools/kicad-pns/`.
- The app validates the exact source/version/platform and every executable/DLL
  hash before launch. No runtime downloads or global installation changes occur.
  A fresh clone must build/provision this optional runtime; missing or modified
  native files are reported explicitly. Generated tool binaries are not committed.
- Final verified EXE SHA256:
  `4db58827165e76d1145096a1918d4b743ec7d2f66943b2bfb22f9e0b3e05e3ef`.

## Canonical design and safety gates

Routing runs in a private process/session over actual board pads, copper, holes,
local net identities, rules and enabled layers. Geometry at this boundary is
integer nanometres, top-left origin, +Y down, with safe integer extents. Source
lineage remains attached to displaced/split existing tracks. The full candidate,
including foreign-net displacement, is shown without changing the project.

Every final candidate is strictly validated and converted through the same
canonical command rounding used for storage. Existing connected pad groups must
remain connected; an explicitly requested start/end pad pair must become
connected. An equal number of open connections cannot hide a newly broken pair.
Local clearance/hole/edge/width checks and an independent native KiCad DRC delta
gate run on the exact rounded candidate. Project revision, board and catalog
changes invalidate the draft. A successful finish stores one `pcb.route.set`
command, preserving other boards and supporting atomic Undo/Redo.

Incremental routing allows an intentionally unfinished track stub. Native
`track_dangling` and unconnected-net findings are not treated as new copper
clearance violations for that gesture. They remain visible in whole-board
diagnostics and manufacturing checks. Shorts, clearances, hole/edge violations
and broken pre-existing connections are not exempted. The Walkaround fixture
with an intentional stub demonstrated this distinction: zero open pad pairs,
one local dangling finding.

A rejected finish leaves canonical data unchanged and restores the editable
native fork from a bounded checkpoint. Native process failure, malformed replies,
timeout, stale source, cancel and late responses do not commit copper.

## UI and MCP

`PCB → Route` uses the verified native provider by default. Controls expose
Push & Shove, Walk around and Highlight collisions, angle, width, grid, via
destination, posture, Back, Finish and Cancel. Behavior/angle are selected before
starting; width/posture can change during a gesture. Free angle is available in
Highlight mode. Displaced existing segments stay visible with an actual count.
Both light and dark themes retain the same controls. Via and track/pad anchors
use physical geometry and native current-frame identities.

The matching tools are `get_native_pcb_router_status`, `begin_native_pcb_route`,
`update_native_pcb_route`, `finish_native_pcb_route` and `cancel_native_pcb_route`.
The server owns serialization, source validation and the commit gates for both
the UI and MCP. Cursor traffic retains one request in flight and only the latest
pending position. The checked manual path remains a distinct explicit fallback
when native PNS is unavailable; it is not labelled as native shove.

## Actual acceptance evidence

All mutations used disposable project data on the separate web sandbox, port
7892. The owner runtime on 7801 was read-only; its open project was not replaced.

- Actual native Shove displaced one foreign-net straight segment into three
  connected descendants. Finishing the A route produced six total segments,
  zero open pad pairs and zero local findings. Actual native KiCad DRC passed;
  one Undo restored the original B copper exactly. This was exercised through
  MCP and the rendered UI. See
  [MCP result](2026-11-15-native-pns-mcp.json),
  [live displacement](2026-11-15-native-pns-shove-preview-dark.jpg) and
  [committed route](2026-11-15-native-pns-shove-committed-dark.jpg).
- Walkaround avoided the same foreign-net trace without displacing it. A fixed
  detour and explicit pad finish produced seven total segments and zero open
  pad pairs. [Preview](2026-11-15-native-pns-walkaround-dark.jpg),
  [result](2026-11-15-native-pns-walkaround-committed.jpg).
- Four-layer UI routing fixed a top segment, placed an actual through-via to
  Inner 2, and finished on the target THT pad. Result: three total traces, one
  via, zero open pad pairs, zero local findings. Undo restored one original B
  trace/no vias; Redo restored all three traces/one via. The same saved copper
  rendered in 3D. [Dark](2026-11-15-native-pns-four-layer-dark.jpg),
  [light](2026-11-15-native-pns-four-layer-light.jpg),
  [3D](2026-11-15-native-pns-four-layer-3d.jpg).
- The exact same-cursor sequence Corner → Via → Back → Via → target pad was
  repeated in the UI against the final runtime. Back preserved the fixed top
  prefix and removed only its layer transition; the repeated Via was physical.
  Final result: three traces, one via, zero open pad pairs and zero local findings.
  [Result](2026-11-15-native-pns-via-back-committed.jpg).
- Five consecutive reloads with an active real native draft, followed by a sixth
  successful start/cancel, confirmed WebSocket ownership cleanup. Reload/close
  releases its native processes, including a Begin that completes after close;
  independent stateless MCP sessions are not adopted by a window.
- The actual H1 board opened a native session on U1 physical pad 1 with the
  configured +3V3 width/clearance, retaining all 127 segments/one via. Cancel
  left its canonical copper unchanged. [Dark](2026-11-15-native-pns-h1-dark.jpg),
  [light](2026-11-15-native-pns-h1-light.jpg).
- Direct native tests include the actual H1 source: 111 physical pads, 29 local
  nets, 127 copper source segments, one via and 22 holes. Those engine tests do
  not substitute for canonical commit/DRC tests.

## Verification and live development

- Complete shared-checkout regression: **901 passed, one optional skip**, 156
  test files. Subsequent routing changes were checked with targeted tests.
- Typecheck and an isolated production build passed. The build wrote only
  `.tools/verification/pcb-native-pns-build/`, never the live `out/` directory.
- Initial targeted routing/core/renderer run: **101 passed in 12 files**.
- Final server PNS suite: **80 passed in nine files**, including actual native
  service/CLI checks, exact four-layer Back/Via regression and socket ownership.
  The final core/renderer/socket subset passed **31 tests in six files** (four
  socket tests overlap the server suite). Final typecheck/build passed again.
- **23 actual helper-process cases passed**, including real H1 source, two-via
  foreign-net shove, source-pointer lifetimes and pre-finish checkpoint recovery.
- The live dev supervisor, Electron/Vite and MCP 7801 remained running. Final
  read-only MCP smoke passed with **150 tools** and the owner's existing Hexapod
  H1 project. The captured live Robot view is healthy, not a loading/error screen.
  Existing owner-project diagnostics are still visible; this task does not claim
  they are all resolved. [Live window](2026-11-15-native-pns-live.jpg).

## Supported scope

Single-track Shove/Walkaround/Highlight, 45-degree/orthogonal posture, free-angle
Highlight, width/posture changes and through-vias on the current rectangular
2/4/6-layer THT model are integrated. Differential pairs, length/skew tuning,
polygon zones/pours, blind/buried/microvias, general SMT footprint authoring and
impedance-qualified stacks are not exposed. Format import and arbitrary KiCad
editor round trips remain the separate brief 107 roadmap.

See [core boundaries](../pcb-core-capabilities.md),
[native source research](../pcb-native-routing-research.md) and
[reproducible build](../../native/pns/README.md).
