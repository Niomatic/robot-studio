# KiCad Push and Shove integration

The native helper compiles KiCad's actual C++ `PNS::ROUTER`, line placer, shove,
walkaround, optimizer, node topology and geometry code. It is not a JavaScript
router, an inspired reimplementation, a Freerouting job or automation of a hidden
KiCad window.

- Upstream: [KiCad source mirror](https://github.com/KiCad/kicad-source-mirror/tree/10.0.8).
- Release: **10.0.8**, commit **e432beac2668303194ba2040274f9e5efe773fc0**.
- Routing source: `pcbnew/router`; geometry: `libs/kimath`, `thirdparty/clipper2`.
- Build: [native/pns](../../native/pns/README.md).
- GPL notices: `LICENSE`, `LICENSE.GPLv3`, `LICENSE.README`, `AUTHORS.txt`; dependency
  archives and digests: `dependencies.json`.

## Adaptation boundary

`native/pns/prepare.mjs` rejects another source commit and creates build-directory
copies. The original upstream checkout remains untouched. All math sources and
the shove, walkaround, node, line placement, optimization and topology algorithms
retain their upstream implementation. The preparation step only:

1. removes unused GUI/painter/preview includes from `pns_router.cpp` and supplies
   the same numeric preview flag;
2. removes preference-file registration/loading from the routing-settings
   constructor, retaining its upstream defaults; settings arrive through JSON;
3. disables the unused KiCad GUI diagnostic-log writer;
4. removes the unused tuning-profile editor include;
5. extracts the exact pinned pad/via clipping functions from
   `length_delay_calculation.cpp` into a build-directory compilation unit, without
   the editor's board/delay services.

Host headers under `native/pns/shims` implement the narrow metadata hooks the
algorithm reads: physical item kind, net identity, pad technology, original
source identity, layer and the upstream advanced-option defaults. The process
builds native `SOLID`, `SEGMENT`, `VIA` and drilled-hole objects from the canonical
snapshot, with a custom `ROUTER_IFACE`/`RULE_RESOLVER`. Rectangular pads are real
rotated polygons, not axis-aligned envelopes. All current vias span the configured
copper layers. The actual board rules supply widths, copper/hole clearances and
edge clearance.

The host now selects the actual upstream single/differential router and
single-length, pair-length and skew meander placers. Explicit physical pair rules
supply native net polarity, coupling widths and gaps. Physical source pads supply
native polygons for the original pad/via clipping code. The host's length service
sums native path geometry and actual configured layer traversal distances;
`TuningLengthResult` and `TuningStatus` come from the upstream placer.

Time-domain tuning is not exposed. Its unused diagnostic delay hook returns zero
only while the native settings enforce length-domain mode. No propagation-delay,
die-length, material or impedance estimate is presented as engineering data.
Empty GUI display/log functions carry no engineering data.

## Session and identity

One helper process owns one native world. Pointer motion runs native `Move`;
fixed corners, posture and via placement use the router's own operations.
Via completes native placement into this private world and resumes from the actual
through-via anchor. An unchanged cursor can produce a zero-head via, which lacks
an independent native Undo stage: Back restores the exact bounded pre-Via gesture
prefix using native replay. Differential corners also use native prefix replay
because the upstream pair placer commits each corner into its private world.
Ordinary single-track corner Back still uses `UndoLastSegment`.
Cancel reloads the original snapshot, including copper fixed into the private
world at previous vias. These operations never write the user's project.
Each answer contains the entire candidate copper plus current route heads.
`GetSourceItem` retains existing-copper lineage when shoving splits an old segment.
Candidate IDs belong to the current native frame and are never canonical part IDs.
Only fixed solids retain source pointers; native private commits can replace
copper objects, so track/via anchors resolve against each current frame.
Tuning fragments whose upstream line objects lose source pointers inherit the
actual native original member's source identity only after net/layer/width match.
P/N pad endpoints come from `FindDpPrimitivePair`, not geometric guesses.

Endpoint intents owned by a volatile preview node are cloned before the next
native `Move` deletes that node. An identical preview is fixed directly, following
the native editor event sequence. A finish checkpoint records at most 20,000
semantic operations / 8 MiB; restore reconstructs the native world and replays the
exact operations. Snapshot anchors retain stable source IDs; new route strokes are
resolved by same-net geometric intent instead of replaying obsolete native UIDs.
This supports recovery when the independent final DRC gate rejects a candidate.
During a paired-via corner rewind, an internal dynamic endpoint that now belongs
to the unfixed native head is replayed as cursor intent. Named source/physical
anchors retain their normal validation.
Rounded final tuning copper is measured separately through native topology in a
fresh helper. The active process is preserved because upstream `ROUTER` is a
process singleton.

The host also follows upstream `syncZone` by triangulating only keepout rule
areas into PNS solids, preserving polygon holes and configured copper layers.
Track/via/pad restrictions feed the native resolver independently; ordinary
filled zones remain passable as in KiCad. This host metadata adaptation does not
replace the original polygon triangulation, collision or routing algorithms.
