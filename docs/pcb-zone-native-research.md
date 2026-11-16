# Native polygon pours and keepouts

Robot Studio uses **KiCad 10.0.8** to fill copper. The fixed `pcbnew` adapter creates
native `ZONE` objects from the canonical board's explicit net IDs, layer, outline,
cutouts, priority, clearance, minimum thickness, thermal/solid connection and
island policy. Rule areas retain their independent track, via, pad and pour flags
on their configured copper layers. Native objects receive JSON data; project text
is never executed as Python or a shell command.

The provider writes one private temporary board with the same real footprints,
copper, holes, stackup, project rules and differential-pair constraints as native
exports. It then runs:

```
kicad-cli pcb drc --refill-zones --save-board --format json --units mm 
  --severity-all --exit-code-violations --output drc.json robot.kicad_pcb
```

KiCad actually computes thermals, clearances, zone interactions and islands. The
matching bundled `pcbnew` runtime reloads that saved board and extracts
`ZONE::GetFilledPolysList` through native `Unfracture`, preserving separate outer
contours and holes. A physical-geometry fingerprint verifies that filling did not
move or change source pads, tracks, vias or board edges. Original DRC findings
remain visible. A successfully computed fill is derived geometry, not a claim
that the board has passed manufacturing checks.

Coordinates returned to the shared model are millimetres from the board's exact
top-left Edge.Cuts datum. Polygon validation checks identities, enabled layers,
finite bounded rings and the complete source stamp; it does not generate or
repair copper. Empty native zone results remain empty. KiCad's actual policy
preserves a wholly unconnected pour even with `ALWAYS`; an isolated fragment of a
partly connected plane is removed according to its configured policy. Robot
Studio keeps that upstream distinction.

The small `ZoneFillService` captures the project revision, immutable catalog and
physical source before starting. Project/catalog changes abort work and prevent
late results from being published. The canonical `pcb.zoneFill.set` compare-and-
swap checks the source again. One fill runs at a time; native execution has a
120-second native-work deadline, bounded output, cancellation and retained pollable
job failures. Temporary files belong only to that operation and are cleaned up.
A stored fill is one Undo step. Copies of the same physical board can reuse its
source-bound fill; later geometry changes make it stale.

## Routing

The native PNS host follows KiCad's pinned `syncZone` behavior: **only keepout
rule areas become router obstacles**. Ordinary copper pours remain passable and
are refilled when routing changes the board. Turning an entire ground plane into
an immutable PNS solid would prevent normal routing and would diverge from KiCad.

The original `SHAPE_POLY_SET::CacheTriangulation(false)` triangulates each rule
area, including cutouts. Actual `PNS::SOLID` primitives are added only on its
configured layers; the resolver independently enforces track/via/pad flags with
native exact-boundary collision handling. Through-vias also meet rule areas on
intermediate copper layers. `hello.keepouts: true` distinguishes this host from
older builds with the same upstream version. Routing, shoving and meanders still
come entirely from the original pinned KiCad algorithms.

Freerouting receives track/via/pad restrictions through the same canonical
`RouteRequest` and actual KiCad DSN export. Pure pour exclusions are omitted
because they cannot affect that routing job. Pad-only rule areas remain in the
private native board for final DRC, but are removed from the in-memory DSN export:
DSN has no equivalent pad-only restriction and KiCad otherwise exports it as a
track/via keepout. Fixed pads never move during autorouting. After SES import,
the adapter verifies every saved rule area's flags, layers and contours, and
native DRC rejects blocked or invalid copper before returning a result.

## Verification

- Actual fill tests cover thermal cutouts, foreign-net clearance, an explicit
  polygon hole, a pour keepout, solid inner-layer filling, priority/area settings
  and real disconnected-island removal. An existing through-via checks the native
  per-layer diameter API, preventing a layerless `PCB_VIA::GetWidth` assertion.
- The actual service test fills a connected plane, resolves its real pad group,
  publishes one guarded Undo and confirms the completed job is current.
- Source-race tests cover project identity, revision, physical geometry and
  catalog changes, explicit cancellation, retained native failures and retries.
- `node native/pns/verify-keepouts.mjs` runs eight native cases: detour, flags,
  layer isolation, an intermediate-layer via restriction, pour-only allowance,
  a polygon cutout, Back/Cancel and rejected out-of-board geometry.
- The existing 23 single-track/H1 and 28 differential/tuning native cases still
  pass. Direct keepout request/reply evidence is in `.tools/zone-spike/pns-proof`.
- Real DSN/SES tests check a routed detour with keepouts, an entirely blocked
  board refusing invalid copper and unchanged request identity for pour-only
  exclusions.

The implementation currently exposes solid fills on the existing rectangular
2/4/6-layer board model. Hatch patterns, arbitrary board outlines, per-pad thermal
overrides and general KiCad editing remain outside this integration.

## Primary sources

- [KiCad 10 CLI DRC/refill/save-board](https://docs.kicad.org/10.0/en/cli/cli.html)
- [KiCad 10 PCB zones and rule areas](https://docs.kicad.org/10.0/en/pcbnew/pcbnew.html)
- [Pinned original zone filler](https://github.com/KiCad/kicad-source-mirror/blob/e432beac2668303194ba2040274f9e5efe773fc0/pcbnew/zone_filler.cpp)
- [Pinned PNS keepout synchronization/resolver](https://github.com/KiCad/kicad-source-mirror/blob/e432beac2668303194ba2040274f9e5efe773fc0/pcbnew/router/pns_kicad_iface.cpp)
- [Pinned native polygon implementation](https://github.com/KiCad/kicad-source-mirror/blob/e432beac2668303194ba2040274f9e5efe773fc0/libs/kimath/src/geometry/shape_poly_set.cpp)
- [Pinned native DSN export](https://github.com/KiCad/kicad-source-mirror/blob/e432beac2668303194ba2040274f9e5efe773fc0/pcbnew/specctra_import_export/specctra_export.cpp)
