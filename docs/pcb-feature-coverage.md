# Professional PCB capability coverage

Owner brief 119 · audited 2026-11-15 · KiCad 10.0.8 pinned source
`e432beac2668303194ba2040274f9e5efe773fc0`.

This is an integration backlog, not a claim that embedding a router embeds an
entire PCB editor. The comparison uses Altium as a workflow reference. A matching
KiCad feature may require another native tool, richer saved objects and renderer
work before Robot Studio can expose it. The table records those dependencies.

## Evidence and interpretation

The official KiCad 10 manual documents zones, rule areas, net classes, track
dragging, teardrops, custom outlines, tuning profiles, footprint editing, repeat
layout and board import. Its CLI documents native checks and exports, including
zone refill. These capabilities establish upstream support; the integration
status below is determined from this checkout and its tests.
[KiCad PCB Editor](https://docs.kicad.org/10.0/en/pcbnew/pcbnew.html),
[KiCad CLI](https://docs.kicad.org/10.0/en/cli/cli.html).

Altium's documented workflows include contextual routing properties and scoped
constraints, polygon management, object-specific keepouts, teardrops and automated
via stitching/shielding. Similar purpose does not imply identical algorithms or
file compatibility.
[Routing](https://www.altium.com/documentation/altium-designer/pcb/routing),
[rules](https://www.altium.com/documentation/altium-designer/pcb/design-rule-types),
[polygons](https://www.altium.com/documentation/altium-designer/pcb/signal-layer-polygons),
[keepouts](https://www.altium.com/documentation/altium-designer/pcb/object-specific-keepouts),
[teardrops](https://www.altium.com/documentation/altium-designer/pcb/removing-unused-pads-adding-teardrops),
[via stitching](https://www.altium.com/documentation/altium-designer/pcb/via-stitching-via-shielding).

## Coverage and remaining implementation

Priority means implementation order after the delivered routing, region and net-class integration, not
importance to every board. Native, UI, sample and live acceptance evidence is in
the [zone verification report](verification/2026-11-15-pcb-zones.md).

| Capability / Altium-style workflow | Upstream KiCad support | Robot Studio evidence / remaining gap | Next implementation and acceptance |
| --- | --- | --- | --- |
| Single-track Shove / Walk Around / collision highlight | Native PNS | Delivered: `native/pns`, `server/pns`, five-mode UI | Retain checked source lineage, native DRC, atomic Undo and MCP parity. |
| Differential pair, paired vias, length and skew | Native placers | Delivered: explicit pairs and physical length targets; chamfered canonical copper | Curved geometry and delay calculations remain separate gaps. Never label UART TX/RX as a differential pair. |
| Copper pour, priority, thermals, island handling, polygon holes | Native zone filler | Delivered: canonical zones, actual fill, optional Zones panel; native thermal/clearance/island tests, dark/light UI and H1 ground/power pours. Brief 157: pad connection none and through-hole-only reliefs, corner smoothing, every property on a double-click | Hatch patterns and per-pad overrides remain absent. |
| Repour on demand | Native zone filler | Delivered (brief 158): `pcb.regionRebuild` — absent, an edit is checked against the board as it stands and the last fill stays the copper, hatched as out of date, until "Rebuild regions"; `auto`, as before, every path is refilled before its commit and other changes are rebuilt in the background | An edit in manual mode on H1 is stored in about 2.8 s against 9.1 s refilled. A stale fill counts for connectivity, as in KiCad and Altium; an exported or ordered board is always filled afresh. |
| Design-rule check panel and violation overlay | Native DRC | Delivered (brief 158): `DrcService`, `run_pcb_drc` / `get_pcb_drc`, the Rule check panel, the violating copper marked on the board | KiCad's JSON gives an item's anchor, not the spot: the mark is put where the two named items come closest. Zones and footprints named by a violation are not outlined (only tracks, vias, pads). |
| ODB++, IPC-2581, IPC-D-356, drill map, assembly PDFs, statistics | kicad-cli exports | Delivered (brief 158) in the fabrication package; `outputs-native.test.ts` checks each with KiCad 10.0.8 | Not sent to a board house yet. |
| Object-specific layer keepouts | Native rule areas | Delivered: tracks/vias/pads/pours flags, exact layer/polygon/cutout handling, actual routing/DRC checks; four H1 mounting pour exclusions | Retain flag/layer and through-via regressions; do not describe pour-only exclusions as track prohibitions. |
| Polygon manager, shelf/unfill and automatic refill | Zone objects / filler | Partial: optional region list, explicit refill and checked routing commits with refill; no independent shelf/general automatic policy yet | P1: named visibility and fill policy without treating hidden copper as deleted; debounce/cancel stale work. |
| Drag/slide existing tracks and vias | Native PNS dragger | Delivered: actual track Slide, free-angle corner Drag and multilayer via Drag, native preview/DRC/refill/source guards, UI/MCP and one Undo; H1 code/package/live exercise both edits | Track free-angle Drag uses Highlight; via Slide is unsupported. Preserve connected groups, foreign clearances and rejected-edit recovery. See [acceptance](verification/2026-11-15-pcb-drag-units.md). |
| Edit copper where it lies, size in Properties | Native PNS dragger; checked copper commit | Delivered (brief 152): with Select a segment's body slides (KiCad Slide), a corner or a via drags (KiCad Drag) on press-and-move, with the pointer turned to the segment's angle and corner handles on the selected track; the same native final gate and one Undo. A double-click opens Properties: a track's width and a via's diameter/drill go through the routed-path gate (local check of what it adds, KiCad refill and DRC) as `pcb.copper.set`, also `set_pcb_copper_size`. | Not there: multi-select of copper, end handles on pads, 45° corner drag, breaking a segment by its middle. |
| Standard PCB measurement units | Native integer geometry; explicit EDA units | Delivered: one saved mm/mil/in preference, consistent numeric entry/readouts and draft-driven setup figures; canonical mm/nm and exact physical caches stay unchanged | New geometric UI must use the shared conversion helpers; native diagnostic prose and explicit export units remain authoritative. |
| Net classes: widths, clearance and via dimensions | Native net classes and custom constraints | Delivered: named board-local classes, explicit membership, min/preferred/max widths, copper clearance and inherited/custom through-via sizes; actual PNS, CLI DRC/fill, DSN/SES, UI and MCP | Retain class-to-foreign maximum clearance, scoped pair exceptions and independent default/class via limits. General custom expressions and region rule editing remain separate. See [acceptance](verification/2026-11-15-pcb-netclasses.md). |
| Per-region electrical constraints | Rule areas and custom rules | Delivered (brief 159): scoped rules — nets, two net classes, copper layers, areas written as named KiCad rule areas — with a clearance and track widths, only tightening, compiled after the net classes' rules; KiCad's check, filler and the routed-edit gate enforce them; a native test puts every scope in one file (KiCad drops a whole file it cannot read). | Via, hole and length rules in a scope; the interactive router reading them while it routes. |
| SMD footprints / pad stacks / footprint authoring | Footprint objects/editor | Partial: sourced THT interfaces and aligned models; no general SMD editor | P1: lossless native footprint objects, logical/physical pad mapping, mask/paste, courtyard, bottom transforms; SMT fabrication fixture. |
| Board perimeter and internal cutouts | Native Edge.Cuts | Delivered (brief 159): rounded corners, an outline of its own inside the box, slots, round windows and outlines as cutouts; KiCad cuts, fills and checks against them. Brief 161: the outline is a layer edited on the board, each corner with its own radius. | Arcs as arcs (they are short lines); several corners moved together. |
| Native board open and external-format import | Native board/import plugins | IMP0 format spike only; product import and roundtrip remain absent | P1: follow `pcb-kicad-plan.md`, preserve unknown native objects, import preview, explicit supported edits, save/reopen and foreign-board fixtures. |
| Teardrops | Native generator | Delivered (brief 151): a board setting (`pcb.teardrops`: vias, pads, length/width ratios and limits, curved) set on every target pad and via in the private native board; KiCad's own `TEARDROP_MANAGER` makes them when `kicad-cli pcb drc --refill-zones` fills, the board is filled twice so KiCad judges pads in same-net pours on a real fill, and the teardrop zones' fill comes back as copper by net/layer for 2D, 3D and connectivity; fabrication plots KiCad's own board. H1: 40 teardrops on signal/power joints, none on ground pads in ground pours; DRC clean | Per-pad overrides and track-to-track teardrops (KiCad's `TARGET_TRACK`) are not exposed; teardrops exist only in a current fill. |
| Via stitching | Free vias + zone filler + DRC (no automatic stitcher in the core) | Delivered (brief 151): `pcb.stitching` specs and marked free vias; the native job fills, intersects the net's fills on every poured layer with KiCad's own `SHAPE_POLY_SET` (deflated by via radius and margin), places a grid/staggered field clear of every pad and via (clearance and KiCad's hole-to-hole), refills and runs KiCad's DRC, removes every via the DRC names, fills again; vias and fill commit as one guarded Undo. Autoroute keeps clear of stitching vias (track/via keepout disks in the private DSN board); route commits keep their mark. H1: GND poured on both sides, 125 vias at 10 mm staggered, none rejected | Via fencing / shielding along a net, stitching inside a drawn area only, per-via editing in the window and automatic restitching after a route change are not built. |
| Track arcs and rounded tuning | Native geometry / router | Current canonical traces are straight polylines | P2: retain arcs losslessly, native measurements and snapping, both renderers and all outputs; remove host rejection only after roundtrip tests. |
| Board stack: copper count, layer weights, dielectrics, per-side mask and silkscreen, single-sided | Native board stackup (2–32 even copper layers, dielectric material/εr/tan δ, mask and silkscreen colours per side) | Delivered (brief 156): `pcb.stackup` with 1, 2, 4, 6, 8 or 10 copper layers (weight, use, display colour), every dielectric (thickness, core/prepreg, material, εr, tan δ), each side's mask (colour, thickness or none) and ink; written row by row into KiCad's stackup; a single-sided board as a two-layer native board with the empty side under a full-board keepout for Freerouting and native PNS, no vias; only the stack's copper, masks and silkscreens plotted; ten layers and single-sided checked by KiCad 10.0.8 (`stack-native.test.ts`); a stack editor in Board setup and MCP parity. See `docs/pcb-altium-plan.md` | 12–32 layers (a native writer for the deeper copper), impedance profiles and widths, rigid-flex, fabricator stack templates. |
| Blind/buried/microvias and layer-specific pad shapes | Native via/pad-stack objects | Through-vias span all enabled layers | P2: typed start/end layers and fabrication constraints, native PNS adapter, DRC/3D/drill files; suitable separate HDI fixture. |
| Controlled impedance and delay targets | Native tuning profiles | Physical copper length only; equal-gap FR4 stack, no qualified dielectric data | P2: sourced dielectric/material stack, native calculator/profile and measured delay targets; no fabricated impedance or vendor qualification. |
| Repeated channel layout | Native Repeat Layout tool | No exposed topology matching or repeat-layout command | P2: native topology matcher plus scoped source/target regions and net remap; a real repeated actuator-interface fixture. |
| Placement alignment, grouping and placement areas | Native editing tools | Delivered in part (brief 159): several components selected, dragged together, aligned and distributed as one guarded step. | Placement groups and placement areas (rooms with membership). |
| Silkscreen and solder-mask openings | Native board graphics (`gr_line`, `gr_rect`, `gr_circle`, `gr_poly`, `gr_text` on F/B.SilkS and F/B.Mask); board mask settings | Delivered (brief 155): `pcb.graphics` (lines, rectangles, circles, polygons, text on top/bottom silkscreen and mask, a mask graphic being an opening) and `pcb.mask` (pad expansion, minimum web, tented vias), written into every native board in KiCad 10's own form with stable UUIDs, plotted by KiCad into the Gerbers (also for boards without pours), checked by KiCad's DRC; four layers in the Layers list and the status strip, a Silkscreen & mask panel, drawing tools, Select drags, a form, lock, delete, MCP parity; 2D and 3D (ink, bare copper); H1 carries its name, battery polarity and a bottom ground probe pad | Dimensions, fabrication notes on user layers, arcs, real test-point footprints, logos from images, per-pad mask overrides and KiCad's own stroke font in the window remain. |
| Dimensions, fabrication notes and test points | Native dimension objects, user layers, footprints | Absent | P2: native dimension and text objects on Fab/User layers and real test-point footprints; preview/DRC/output agreement. |
| Batch copper cleanup and unused pad removal | Native tools | No user-facing native cleanup operation | P2: show a proposed diff; apply checked cleanup atomically; preserve connectivity and retain intentionally routed stubs when configured. |
| Full manufacturing-rule review | Native DRC / output jobs | Partial: native DRC/ERC, fabrication readiness and actual engineering screening | P2: contextual rule browser and deliberate waivers bound to source; never hide findings to make an export pass. |
| Rich fabrication documentation / assembly variants | Native plot/BOM/position/variant facilities | Partial: Gerber/drill/BOM/positions/STEP and integrated Build place | P3: explicit variants, DNP, assembly drawings and native plot presets with checked filenames and provenance. |
| Multi-board electrical / mechanical review | Native interchange plus Robot Studio shared model | Delivered independent boards and robot integration; richer board-to-board connector review absent | P3: connector mates, pinout/voltage checks and assembly collision review, tied to the same physical instances. |

### Features that must not be described as ready-made equivalents

KiCad can place free vias, which permits manually designed stitching; the pinned
core has no automatic stitching/shielding tool. Robot Studio's stitching (brief 151)
places the grid itself on KiCad's fill polygons, and KiCad connects and checks the
vias; via shielding (a fence along a net) is not built. Likewise Altium xSignals, rigid-flex bending,
3D component clearance workflows, signal/power-integrity solvers, managed-library
services and ODB++/IPC-2581 handoff are not assumed supported by the current native
helpers merely because a format or another product advertises them. They require
individual primary-source and runtime checks before entering the implementation
queue. No imitation control belongs in the UI.

## Sample coverage policy

Every delivered engineering capability needs both a meaningful native regression
and appropriate real sample usage. H1 now contains actual bottom and top GND
pours (the local top 3V3 zone wins over the top one), four mounting pour keepouts,
eight position-locked seated components, KiCad teardrops and a staggered field of
ground stitching vias that ties the two ground pours together. Its code and regenerated `samples/hexapod` package agree; a checked
source-bound native fill is bundled so first load displays real copper. Native
filled copper is reproducible derived design data; every physical source change
invalidates it until refill.

H1 has single-ended I²C, UART, PWM and an external-antenna module. Its UART TX/RX
are separate directions, not P/N. No invented USB/DDR differential pair, timing
constraint, RF antenna clearance or unnecessary microvia may be added merely to
make a screenshot demonstrate a tool. Differential/tuning and future HDI features
use electrically meaningful dedicated fixtures when H1 does not need them.

Before each later row is marked delivered: extend the canonical/native contract,
command and MCP, then the contextual UI; add native and persistence regressions;
demonstrate suitable sample usage; regenerate sample packages; inspect the actual
web UI in both themes; retain the owner's current live project and publish
evidence. Optional details remain in one panel at a time, not new permanent bars.

Implementation ownership: [execution plan](implementation-plan.md).
Current boundaries: [core capability report](pcb-core-capabilities.md).
