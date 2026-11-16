# Native KiCad routing provider

This Windows x64 console helper links the real KiCad 10.0.8 Push and Shove code.
It owns no project files. Robot Studio's server owns the source snapshot, validates
the entire returned copper, runs independent rule checks and commits one canonical
Undo step. A native preview alone never changes the design.

## Build and verify

Requirements: Node.js, Git, Visual Studio 2022 C++ Build Tools with Windows SDK and
CMake/Ninja. On the first build, run from the repository root:

```powershell
& native/pns/build.ps1 -Acquire
node native/pns/verify.mjs
node native/pns/verify-advanced.mjs
node native/pns/verify-drag.mjs
```

`-Acquire` fetches the official pinned KiCad release and the exact official
wxWidgets 3.3.3 / Boost 1.90.0 archives, verifies them and builds locally. It changes
no global settings. Later builds need no download. The source tree must remain
clean and match the pinned commit. The generated runtime is `.tools/kicad-pns/`:
`robot-pns.exe`, two wxWidgets DLLs, licences and a SHA256 manifest. The app performs
no runtime downloads. `-BuildOnly` compiles without replacing a running runtime;
close active native sessions before packaging an updated executable.

The generated build tree and dependencies live in `.tools/kicad-pns-build/`.
`-SourceDirectory`, `-DependencyDirectory` and `-ArchiveDirectory` can reuse a
verified developer cache. Do not check generated executables or source checkouts
into the application repository. The source, exact pins and build scripts travel
with a fresh clone.

`verify.mjs` runs the actual process against foreign-net shove, gesture cancel/back,
four-layer through-vias, NPTH walkaround, live width changes, arbitrary rotated
rectangular pads, blocked edges, current-frame endpoint identity and native
checkpoint/restore, wrong-layer starts and unsafe source-coordinate extents.
It writes detailed evidence under `.tools/pns-spike/native-proof/`.
`--h1 <snapshot.json>` also checks the real sample board source; server native tests
exercise the canonical snapshot and final manufacturing checks.

`verify-advanced.mjs` exercises the real differential router and all three native
meander placers, paired vias and Back, endpoint pairing, tuning recovery/configure,
source lineage, signed skew, native measurement after canonical rounding, and
unreachable targets. Evidence is written to `.tools/pns-spike/advanced-proof/`.

## Process protocol

One JSON object per line, at most 16 MiB. Inputs are
`{id, method, params}`; replies are `{id, ok, result}` or `{id, ok:false, error}`.
Every result includes `engine:"kicad-pns"`, `version:"10.0.8"`, the exact
`sourceCommit`, and a complete `state` matching `src/server/pns/contract.ts`.
All geometry uses integer nanometres, board top-left origin, +Y down.
An active gesture always reports `state.activeLayer` directly from the native
router, including after Back when there are no preview heads to inspect.

| Method | Params | Resulting operation |
| --- | --- | --- |
| `hello` | `{}` | Version/source handshake and the actual supported `capabilities` modes. |
| `init` | `{snapshot}` | Actual pads, copper, holes, nets, stack and rules. |
| `start` | `{netId,atNm,anchorId,layer,widthNm,mode?,pair?,tuning?,behavior?,angle?,alternate?}` | Start on actual copper. Mode defaults to `single`; tuning requires a source track. |
| `start-drag` | `{netId,atNm,anchorId,layer,kind,behavior?}` | Edit one existing source segment or through-via using the original KiCad DRAGGER. |
| `move` | `{atNm,anchorId?}` | Run the native router and return current preview. |
| `fix` | `{atNm,anchorId?,finish}` | Fix a corner or finish the complete native candidate. |
| `via` | `{layer}` | Place real single/paired through-vias and continue on the destination layer. Tuning does not change layers. |
| `back` / `flip` | `{}` | Undo the last routing stage / change native posture or meander side. Pair/via boundaries use exact native replay. |
| `configure` | `{widthNm}` or `{tuning}` | Update routing width or the active native tuning settings. |
| `checkpoint` / `restore` | `{}` | Save / restore the active gesture before external final validation. |
| `cancel` | `{}` | Drop the unfinished native gesture, including its fixed corners. |
| `measure` | `{snapshot,mode,netId,atNm,anchorId?,pair?,tuning?}` | On a fresh helper, measure native paths in the actual rounded snapshot. It cannot replace an initialized gesture. |

Behavior is `shove`, `walkaround` or `highlight`. Angle is `45`, `orthogonal` or
`free`; KiCad allows free angles only in Highlight collisions mode. Change behavior
and angle before starting; use `flip` for active posture and `configure` for width.
Current model vias are through-vias across every enabled copper layer. Curved
copper and blind/buried vias are not enabled by this adapter.

## Existing copper Drag and Slide

The native handshake advertises `editing:["slide","drag"]`. Slide uses KiCad's
45-degree connected segment/corner drag and supports Shove, Walkaround and
Highlight. Track Drag uses the original free-angle corner drag, which KiCad runs
with Highlight collisions; Shove and Walkaround are rejected for this gesture.
Via Drag moves the actual through-via and its native connected fanout. Via Slide
is unavailable. The start point must touch the named source copper on its layer.

An edit has one cursor preview and one terminal fix. It cannot add routing corners,
vias, flip posture or change width. The original DRAGGER commits its node during
FixRoute; the adapter then stops the gesture without a second commit. External
validation failure restores the real pre-finish gesture using the bounded native
checkpoint. Source lineage preserves all existing net, width, layer and via sizes.
The server runs rounded geometry, connection, native class/keepout and zone-refill
checks before one canonical Undo step. `verify-drag.mjs` exercises the native
operations directly; service tests also check actual H1 track Slide and VI1 Drag,
zero native findings, fresh fill and exact Undo without editing sample sources.
Behavior follows the [KiCad 10 PCB Editor manual](https://docs.kicad.org/10.0/en/pcbnew/pcbnew.html#modifying-tracks)
and the pinned [`pns_dragger.cpp`](https://github.com/KiCad/kicad-source-mirror/blob/e432beac2668303194ba2040274f9e5efe773fc0/pcbnew/router/pns_dragger.cpp).

## Differential routing and length tuning

Modes are `single`, `differential`, `tune-length`, `tune-pair` and `tune-skew`.
Differential routing uses native 45-degree gateways. Its `pair` object contains
explicit real `positiveNetId`, `negativeNetId`, `gapNm` and `viaGapNm`; names do not
invent a pair. Coupling gaps drive the native pair sizes. A smaller pair gap can
relax the global copper clearance between these two nets; larger coupling targets
do not impose an excessive pad-breakout clearance. Hole clearances stay global.
Final pad-to-pad differential candidates carry native `connections` for both
actual P/N primitive pairs. The server checks both physical connections.

Tuning uses existing source tracks and preserves net, layer and width. Its
`tuning` object contains `targetNm`, `toleranceNm`, `spacingNm`,
`minAmplitudeNm` and `maxAmplitudeNm`. The upstream meander generators make
chamfered straight copper; they are not reproduced in the host. Dragging selects
the tuned region and initial side; `flip` changes the native side. Tuning commits
one preview, so `fix.finish` must be true. The native target can remain too short
or too long; that status is reported rather than claiming a target was reached.

Optional `state.metrics` carries the native tuning result, target, tolerance and
status. Single length is the selected native path length. Pair length is the
longer of P/N, with both `positiveLengthNm` and `negativeLengthNm` available.
Signed `skewNm` and the skew target always mean **P minus N**, even when N is
selected. `layerZNm` supplies the actual configured copper elevations used for
via traversal. These are geometric copper centerline lengths, with native pad/via
clipping; no unknown package/die length, propagation delay or impedance is invented.

Before a final tuning commit, the server must measure its **rounded saved copper**
in a fresh helper. Native `TOPOLOGY` follows the selected actual connected line to
find its coupled member, including when the anchor lies on an uncoupled meander
leg. This separate probe preserves the active fork/checkpoint and catches target
drift caused by canonical 0.001 mm precision.

The source adaptation and licence boundary are documented in
[third_party/kicad-pns](../../third_party/kicad-pns/README.md).

## Keepout rule areas

`hello.keepouts` is true. Optional `snapshot.keepouts` contains
`{id,layers,polygonNm:{outer,holes},tracks,vias,pads,pours}`. The original native
polygon triangulator supplies rule-area solids on only the requested layers;
native collision handling enforces track/via/pad restrictions independently.
Ordinary pours are not routing obstacles, matching upstream `syncZone`.
`node native/pns/verify-keepouts.mjs` adds eight real native cases, including
cutouts and through-via restrictions on an intermediate layer. Native copper
filling is documented in [pcb-zone-native-research](../../docs/pcb-zone-native-research.md).

## Net classes

`hello.netClasses` is true. A snapshot net may provide `preferredWidthNm`,
`maxWidthNm`, `clearanceNm`, `viaDrillNm` and `viaDiameterNm` beside its existing
`minWidthNm`. The resolver uses both nets' larger clearance, actual width ranges
and class-specific vias. Explicit pair copper exceptions remain scoped to the
two members and retain the separate hole-clearance floor.
Paired via dimensions also preserve each member's required annular copper; an
impossible shared size is refused while the planar route remains editable.
`node native/pns/verify-netclasses.mjs` adds ten actual cases. All five direct
suites total 76 native checks, plus the optional actual H1 source check (77).
See [native net classes](../../docs/pcb-netclass-native-research.md).
