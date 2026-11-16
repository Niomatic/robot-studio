# Actual native KiCad routing integration

Verified on Windows x64 on 2026-11-15. The implementation is
[`native/pns`](../native/pns/README.md); its source and adaptation boundary are
documented in [`third_party/kicad-pns`](../third_party/kicad-pns/README.md).

## Engine and integration seam

The helper compiles KiCad **10.0.8**, exact official source commit
`e432beac2668303194ba2040274f9e5efe773fc0`. Its `PNS::ROUTER`, line placer,
shove, walkaround, optimizer, topology and geometry implementations come from the
upstream source. A local console process exposes their native gesture operations
over bounded JSON lines. It opens no KiCad window and runs no online service.
[Pinned router source](https://github.com/KiCad/kicad-source-mirror/tree/e432beac2668303194ba2040274f9e5efe773fc0/pcbnew/router).

This is a source integration, rather than an IPC invocation. KiCad 9/10 IPC needs
a running editor and is not a standalone routing library; the CLI's DRC command
is a separate checker. The native host instead implements `ROUTER_IFACE` and
`RULE_RESOLVER` around Robot Studio's actual board snapshot.
[Official IPC documentation](https://dev-docs.kicad.org/en/apis-and-binding/ipc-api/for-addon-developers/index.html),
[KiCad CLI manual](https://docs.kicad.org/10.0/en/cli/cli.html).

Each snapshot includes integer-nanometre pads, existing segments, through-vias,
NPTH, board edges, layer order, opaque net IDs and configured rules. Existing
copper retains source lineage through native clones and splits. Every response
contains the complete candidate world and its active heads. The server validates
that result independently before making one canonical Undo command; previews do
not mutate the project.

## Reproducible build

`native/pns/build.ps1 -Acquire -BuildOnly` was executed successfully using a new
default source checkout, the default dependency directory and the verified archive
cache. It compiled 78 C++ build steps using MSVC x64 14.35, CMake 3.25 and Ninja.
The source checkout remained clean at the exact pinned commit. Dependency
acquisition also passed with a new extraction directory and on a repeated run.

The build uses official **wxWidgets 3.3.3** and **Boost 1.90.0** archives with fixed
SHA256 values in `third_party/kicad-pns/dependencies.json`. Generated files stay
under `.tools`; the application never fetches these dependencies at runtime.
The packaged executable and both wxWidgets runtime DLLs are covered by a strict
SHA256 manifest. Upstream GPL, copyright and dependency notices accompany it.
[wxWidgets release](https://github.com/wxWidgets/wxWidgets/releases/tag/v3.3.3),
[Boost release archive](https://archives.boost.io/release/1.90.0/source/).

## Direct native verification

`node native/pns/verify.mjs --executable .tools/kicad-pns-build/build/robot-pns.exe --h1 .tools/pns-spike/h1-snapshot.json`
passed **23 actual helper-process cases**:

- Foreign-net shove: one existing B segment becomes three displaced B segments,
  preserving its source identity, while a three-segment A route is completed.
- That displaced B copper also survives two private via commits with its source
  lineage preserved; current copper anchors are resolved from live native frames.
- Walkaround with a fixed detour and terminal pad connection, plus a separate
  NPTH walkaround case; the foreign trace remains unchanged.
- Pre-finish checkpoint recovery, including a subsequent width change and finish.
- Cancel after fixed corners and native undo of a fixed corner.
- Finish at the last fixed corner in each of the three behaviors, while rejecting
  a finish that has placed no copper. Native Highlight mode returns false for an
  empty new head; the host still commits its valid fixed tail, as the editor does.
- Four-layer routing through a real through-via to an inner layer.
- Back after a fixed inner-layer via removes the via and its pending native
  placement mode, returns to the top layer, and supports posture/width changes,
  another via and a successful finish.
- Repeating that via at the identical cursor position after an automatic Move
  preserves the fixed top-layer prefix, creates a real replacement via and
  survives terminal checkpoint recovery. Nested corner/via Back and cancellation
  after private via fixation are also checked.
- Active width changes and an arbitrarily rotated rectangular pad.
- Blocked board edges and explicit rejection of inaccessible-layer anchors and
  source geometry beyond the router's safe integer extent.
- A current-frame generated-segment anchor surviving further pointer motion,
  terminal fixation and checkpoint replay using fresh native IDs.
- Actual H1 source: 476 project parts, 29 board-local nets, 111 physical pads,
  127 source segments, one via and 22 holes survive init/start/cancel.

Detailed request/reply evidence is written under
`.tools/pns-spike/native-proof/`. Canonical server commit, native DRC and UI
verification are separate integration checks; this direct suite does not stand
in for them.

## Exposed scope

The bridge exposes single-track **Shove**, **Walk Around** and **Highlight
collisions**, 45-degree/orthogonal posture, free angles in Highlight mode, width
updates, posture changes, through-vias, gesture back/cancel and safe recovery after
an independent final check fails. Behavior and angle are chosen before starting a
gesture. The checked model currently supports rectangular 2/4/6-layer boards and
the project's existing through-hole physical pad interfaces.

The 2026-11-15 advanced integration additionally exposes the actual upstream
`DIFF_PAIR_PLACER`, `MEANDER_PLACER`, `DP_MEANDER_PLACER` and
`MEANDER_SKEW_PLACER`. P/N identities are explicit saved real net IDs rather than
names invented by the host. Differential routing uses the native 45-degree
gateways; native single/paired vias span the configured copper stack. Tuning makes
chamfered copper with the original KiCad algorithm, preserves native source
lineage/dimensions, and changes its actual native settings when target, tolerance,
amplitude, spacing or side changes.
[Pinned native placers](https://github.com/KiCad/kicad-source-mirror/tree/e432beac2668303194ba2040274f9e5efe773fc0/pcbnew/router).

`node native/pns/verify-advanced.mjs` passes **28 additional actual native cases**:
pair routing from either member, both physical pad connections, paired inner-layer
vias, fixed-corner/via Back and repeat, all three tuning modes with target/retry/
configure/cancel, exact member source lineage, negative-member signed skew,
unreachable targets, wrong mode/angle rejection and recovery from impossible
paired-via placement. Along with the original 23 cases, this is **51 native checks**.
Active layer state comes directly from `ROUTER::GetCurrentLayer`, including a
paired Via → Back with empty heads; clients need no inferred layer history.
An actual dynamic-frame test also anchors to the retained Top copper after Back,
places paired vias again and completes Finish plus checkpoint retry. When native
via replay intentionally unfixes that corner, its internal dynamic endpoint can
refer to the same unfixed head; named physical/source anchor validation remains
strict.
The detailed advanced evidence is `.tools/pns-spike/advanced-proof/`.

Geometric path lengths use native topology and line geometry, native original
pad/via clipping and configured copper layer elevations. A real multilayer case
measures 70 mm of planar tracks plus 1.6 mm of via traversal as 71.6 mm. Pair length
means the longer member, with P and N also reported separately. Signed skew and
its target always mean **P minus N**, regardless of the selected member.

A separate `measure` operation runs on a fresh helper and inspects the actual
rounded canonical candidate. It discovers the companion along the selected native
connected line, even if the chosen fragment is an uncoupled meander leg. A tight
tolerance regression demonstrates that canonical 0.001 mm rounding can move a
result outside its target; the rounded measurement reports that failure. It never
replaces or destroys the active routing fork or its final-check checkpoint.

`hello.capabilities` reports the five implemented modes so an older runtime with
the same upstream KiCad version cannot silently claim new adapter capabilities.
Fresh source builds use the same original pinned routing and clipping code;
their runtime remains covered by the verified manifest.

Polygon pours use a separate actual KiCad zone filler; the routing host follows
upstream by triangulating only keepout rule areas into native obstacles. Its
eight additional actual keepout cases brought that phase's direct native suite to 59 checks.
See [native zones and keepouts](pcb-zone-native-research.md) for filling, exact
layer/flag behavior and independent contour extraction.

It does not expose curved copper, blind/buried/microvias, a general footprint
editor or an impedance-qualified stack. Lengths describe the physical
copper centerline path; unknown package/die distance and propagation delay are
excluded. Time-domain tuning is disabled. Compiling an upstream algorithm does
not make its unavailable host metadata or UI a supported Robot Studio feature.
[Upstream PCB Editor routing manual](https://docs.kicad.org/10.0/en/pcbnew/pcbnew.html).


## Native Drag and Slide (2026-11-15)

The pinned original `PNS::DRAGGER` now supplies connected 45-degree track Slide,
free-angle corner Drag and multilayer via Drag. Its free-angle mode forces
Highlight collision checking; via Slide is rejected. The host does not emulate
these geometry operations. The adapter reads the dragger's actual validity flag
because native `Drag` can return true while drawing a blocked Highlight preview.
Move/terminal Fix/checkpoint recovery feed the existing canonical final
DRC/refill/connectivity/source guard and one-Undo commit. Window-owned BeginDrag
sessions have the same disconnect and late-start cleanup as routing sessions.

The final executable and dependencies are manifest-verified; executable SHA256
is `b4bf2f941d80d9437142761a59a8654a986b9a630d6b8d12e5be5b328d9bcc68`.
The direct native suite now contains 77 proofs, including current H1, all earlier
routing/tuning/classes/keepouts, and 8 actual Drag/Slide cases. Final service,
UI, H1 sample/package/live and unit/caption evidence is recorded in
[the acceptance report](verification/2026-11-15-pcb-drag-units.md).

[Pinned upstream dragger](https://github.com/KiCad/kicad-source-mirror/blob/e432beac2668303194ba2040274f9e5efe773fc0/pcbnew/router/pns_dragger.cpp).
