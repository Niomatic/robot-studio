# Native net classes

The canonical board saves explicit class definitions and net-ID assignments.
`pcbNetRules` resolves minimum, preferred and maximum width, copper clearance and
optional via dimensions. Unassigned nets retain the established signal/power
defaults. No net membership is inferred from its name.

## KiCad project and native checks

`nativeProject(circuit, pcb, nets)` writes actual KiCad 10.0.8 net classes using
their saved friendly names and literal `netclass_assignments`. It removes
wildcard-sensitive generated patterns for class-bearing boards. Generated routing
classes remain for unassigned nets, with collision-free names if a saved class
uses the same title. The canonical net IDs stay in Robot Studio; explicit local
net names bridge them to KiCad.

Pinned `NET_SETTINGS` supports these literal assignments directly. Native DRC
already takes the larger of the two effective net-class copper clearances. The
zone filler uses the same loaded native project, footprints and rules, so the
same larger clearance creates real copper cutouts. Physical board minima are
lowered only to the lowest configured class values; unassigned defaults and
scoped constraints still enforce their own rules.
Unassigned supply minima come from the canonical circuit's resolved source-net
width, so adding an unrelated data class cannot weaken existing power routing.

KiCad net-class track width is a routing preference, not a minimum/maximum range.
The generated `.kicad_dru` therefore adds actual `track_width` min/opt/max and
per-net `via_diameter`/`hole_size` minima. A legal width below the preferred value
passes; widths outside the range fail native CLI DRC. A class can choose a smaller
via than the board default while retaining the canonical minimum drill and
annular copper requirements.
Via copper diameter and annular width are also scoped: lowering absolute floors
for a smaller class cannot weaken an unassigned net's defaults or another
class's ring. Native `annular_width` uses each resolved `(diameter - drill) / 2`.

Explicit differential-pair exceptions are appended after class rules and match
only the actual two member nets. Their mutual copper/via gap can relax the larger
member clearance; foreign copper still satisfies its applicable class clearance.
The target gap does not become a global exception. Names that KiCad cannot
express unambiguously in a literal custom rule are rejected explicitly.

## Interactive routing

The native PNS snapshot carries resolved integer-nanometre min/preferred/max
width, clearance and via dimensions for assigned nets. The original algorithms
receive those values through the host resolver and size settings. Collision
clearance is the larger applicable net value. The world's clearance search bound
also includes every class, so a large rule cannot be missed by spatial queries.

Default single routing uses the preferred width. Active width changes are checked
against the class range before mutating native settings. Differential width must
fit both members, and paired vias use dimensions satisfying both members' drill,
diameter and annular copper requirements. A combined via beyond the canonical
5 mm diameter limit is refused without changing the active planar gesture. Pair
copper exceptions retain a separate physical hole-clearance floor. Source copper
lineage/dimensions stay unchanged; native final checks judge the exact rounded
candidate before a single canonical commit.

`hello.netClasses: true` distinguishes this adapter from older verified helpers
with the same KiCad version/source commit. A class-assigned session refuses an
older helper. The runtime manifest and SHA256 checks remain mandatory; no runtime
network downloads or substitute routing algorithms were added.

## Freerouting

The routing request carries resolved per-net class rules only for assigned nets;
legacy unassigned requests retain their existing serialized identity. The private
KiCad template creates real net classes and custom rules before native DSN export.
KiCad emits class width, clearance and allowed via padstacks into DSN, and the
original Freerouting engine routes them. After native SES import, the existing
UUID-bound pad/keepout identity guards and actual KiCad DRC run before any result
can be returned. Interchange validation preserves distinct minimum/preferred/
maximum widths and per-net via requirements.
An explicitly classed foreign single-pad net with a nondefault clearance also
enters the private board as constraint metadata. It remains outside the routable
net count, but the real DSN planner must detour around its larger clearance.
Identical resolved class definitions are shared rather than creating one class
per assigned net, preserving the canonical 128-class/4096-assignment distinction.

## Verification

- All **59** earlier direct native routing/keepout cases still pass.
- Ten additional actual PNS cases prove larger foreign-net shoving clearance,
  width range rejection/recovery, class-specific through-vias with Back and
  checkpoint recovery, paired via dimensions/annuli and both-member width limits.
  Together with the previous cases, all 69 direct native checks pass.
- Actual CLI/filler tests prove literal assignments, the larger foreign copper
  clearance in real pour geometry, width min/max versus preference, class via
  minima and pair-only clearance exceptions.
- Actual native via regressions reject an undersized default via and insufficient
  default/class annular copper beside an unrelated smaller class, while accepting
  valid default and explicitly smaller-class controls.
- A real service session selects the preferred width, rejects an excessive width,
  commits a smaller legal width through native DRC and restores one exact Undo.
- Actual DSN/SES routing proves the preferred class width; pure unassigned and
  pour-only routing identities retain their established behavior.
- An actual foreign single-pad class forces a clearance detour, and malformed
  metadata or returned copper on that obstacle-only net is rejected.

These are geometric copper and fabrication-rule settings. No impedance,
propagation delay, electrical rating or fabrication qualification is inferred
from a class name.

## Primary sources

- [KiCad 10 net classes and custom constraints](https://docs.kicad.org/10.0/en/pcbnew/pcbnew.html)
- [Pinned NET_SETTINGS assignments and patterns](https://github.com/KiCad/kicad-source-mirror/blob/e432beac2668303194ba2040274f9e5efe773fc0/common/project/net_settings.cpp)
- [Pinned native DRC class preferences and maximum clearance](https://github.com/KiCad/kicad-source-mirror/blob/e432beac2668303194ba2040274f9e5efe773fc0/pcbnew/drc/drc_engine.cpp)
- [Pinned PNS constraint resolver and separate hole checks](https://github.com/KiCad/kicad-source-mirror/blob/e432beac2668303194ba2040274f9e5efe773fc0/pcbnew/router/pns_kicad_iface.cpp)
- [Pinned DSN net-class/routing-rule export](https://github.com/KiCad/kicad-source-mirror/blob/e432beac2668303194ba2040274f9e5efe773fc0/pcbnew/specctra_import_export/specctra_export.cpp)
