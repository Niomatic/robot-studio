# Tripod T2 — curved shin fairings

These are new removable covers over the structural tibias. They extend T2 toward the
reference image's broad pale lower-leg silhouette. The dark structural tibia, servo
cradle, knee horn, opposite bearing and TPU sole remain the load-bearing leg. The
fairing is a separate Covers part and moves only with its tibia.

`src/core/samples/tripod/legDetails.ts` defines the parts and their real interfaces.
Its `tibiaOverride()` is a project-local copy of `hexapod.tibia`; it adds the guard
fixings to T2 without editing the H1 sample or its original definition. The guard and
diffuser are new module IDs. Every shape is an Open CASCADE feature-list solid, not a
renderer-only mesh or a decorative mechanism.

## Shape and manufacturing intent

The shield is a 2.4 mm-thick segment between exact concentric spheres, radius 70 and
67.6 mm, centred at tibia-local (−31, 0, −56). Its front faces +X; its approximately
50 mm-wide shoulder tapers to a rounded tip just above the foot at Z ≈ −112. The top
has two rounded shoulders and a shallow central notch. The outline is sampled from
cubic curves; the broad visible surface is an exact spherical CAD face.

The mounting bosses, counterbores and light support are integrated into the guard.
Their geometry must export as one connected manufactured solid. The PETG process
route, print orientation, hole fits and finishing instructions belong to the part.
Coarse general tolerances do not establish a printer's capability: trial-fit the
actual screws and printed nut-pocket coupon before finishing the exterior.

The original structural blade receives a connected upper crossbar below the servo
case and one lower boss. Three tangent-side nut pockets are added to those supports.
The additional holes and slots change the structural part; a CAD clearance pass is
not a strength or creep rating for the modified blade. Check the manufactured part
under the final robot load. Never paint the fixing contact faces or use bolt torque
to pull a distorted guard into place.

## Mechanical interface contract

Coordinates are millimetres in the tibia's own frame: X radially outward, Y tangent,
Z upward with the knee at the origin. Guard and diffuser use this same frame.

| Mount | Structural contact / guard seat | Guard screw-head seat | M3 nut centre |
| --- | --- | --- | --- |
| 1 | (22, +15, −42) | (36.5, +15, −42) | (18.5, +15, −42) |
| 2 | (22, −15, −42) | (36.5, −15, −42) | (18.5, −15, −42) |
| 3 | (16, 0, −98) | (26.5, 0, −98) | (8.5, 0, −98) |

The tibia's `fairing_1` … `fairing_3` faces point +X; the matching guard `seat_1` …
`seat_3` faces point −X. Placing the guard at the tibia's own pose and mating the first
pair must not move it. The other contact faces then coincide by construction.

Three M3 × 20 screws enter from +X through Ø3.4 clearance bores. Ø6.3 reliefs leave
their Ø5.5 heads clear of the surrounding curved surface. Every nut centre is 18 mm
behind its head seat, giving complete nominal 2.4 mm nut engagement and 0.8 mm tip
protrusion. The pockets are 5.8 mm across flats and 2.6 mm deep along X, with loading
slots open at the tangent sides. Their closed front walls retain ordinary M3 hex
nuts; these are not screws driven directly into a printed thread.

The hex-pocket vertices lie along tibia Y. With the current sample assembler, a nut
mated to the guard screw uses offset 18 mm, initial yaw equal to the leg direction,
and a 30° mate spin. The full CAD interference check must confirm this orientation;
putting the hex nut into its correct centre alone does not establish the fit.

## Diffuser and actual light-pixel seat

The central opening is a rounded 5 × 28 mm capsule at Y = 0, Z = −65. Its cut starts
at X = 32 so it opens the skin without deleting the light's backing platform. The
separate translucent PETG diffuser follows the same curvature: a 4.8 × 27.8 mm face
with 0.1 mm side clearance and a nominal 0.2 mm radial recess. Its wider 8 × 31 mm
rear flange sits behind the guard with a 0.1 mm radial clearance. Fit it from inside
and retain the flange with small dots of a removable, material-compatible adhesive.
It remains a passive optical part; the electrically defined light is separate.

The guard's `led` port is (31.5, 0, −65), normal +X. The light's long direction is
−Z and its width direction +Y. A real flat support lies at X = 30–31.5, Y = ±6.5,
Z = −75 … −55. Two side webs connect it to the shell. Four through-slots beside
the bare flex permit two actual 2.5 mm mini ties across the flex ends at Z = −72
and −58, away from the centre light package. Thin compatible adhesive backing also
holds the flex against the platform; ties and adhesive are assembly consumables.

The selected light is one pixel cut at the actual marks of
[Adafruit Mini Skinny 60 LED/m strip #2963](https://www.adafruit.com/product/2963).
Adafruit specifies 5 mm bare-flex width, approximately 16–17 mm per cut segment,
and 7.5 mm width / 4 mm depth with the removable sleeve fitted. The sleeve does not
fit this pocket. The bare package depth is not dimensioned by that page and must be
measured on the purchased strip; it must not be silently treated as the sleeved
depth or a guaranteed 2.4 mm value.

The mechanical reservation uses a flex backing no farther forward than X = 31.75
and a centre light package no farther forward than X ≈ 33.9. Model the thin full
flex and the small centre package separately: a 2.4 mm-deep box over the entire
16.67 mm cut length can intersect the curved diffuser near its ends. Check the
purchased component, solder joints, ties and lead insulation before assembly.
Removing the sleeve also removes its original environmental protection; the new
printed assembly is not claimed waterproof, impact-rated or optically qualified.

## Assembly and service

1. Fit the structural tibia's three ordinary M3 nuts through the loading slots
   before the fairing is installed. Check that each can reach its closed front
   seat without being forced through undersized printed material.
2. Fit the diffuser from behind the guard. Fit the real pixel, insulate its solder
   pads and thread the two ties through the real slots. Keep solder joints and
   lead bends away from fixing bores; provide a service loop to the moving leg.
3. Put the guard onto its three structural contact faces. Insert and retain the
   three M3 × 20 screws; verify actual nut engagement and tip clearance. Do not
   substitute a longer screw toward the servo cradle.
4. Check the complete joint travel with the actual wire loop, diffuser and light
   fitted. For service, disconnect the light and remove these three screws;
   neither the knee bearing nor the servo horn needs to be disassembled.

The declared T2 joint limits are unchanged. The new covers, screws, nuts, light and
leads require a new nominal and swept-interference check, including combined poses.
Final mass/centre of mass and standing loads must also be recalculated. This file
records the design and interfaces; it does not declare a test pass for geometry
that the integrator has not yet checked.

## Isolated CAD check — 2026-11-15

A headless Open CASCADE provider check built the modified tibia, guard and diffuser
and exported each as exactly one `MANIFOLD_SOLID_BREP`. Their measured solid volumes
were 31,896.45, 9,803.63 and 588.44 mm³ respectively. Guard bounds were
X = 6.791 … 38.955, Y = −25.375 … +25.375 and Z = −112.05 … −29.777.

Thirteen exact nominal interference queries reported zero shared volume: guard
against tibia/diffuser/pixel, diffuser against pixel, each of the three screws
against guard and tibia, and each correctly spun nut against the tibia. The pixel
used a 16.67 × 5 × 0.25 mm flex backing and a separate central 3.5 × 3.5 × 2.15 mm
light package. These are a mechanical reservation, not a measured manufacturer
envelope. The integrated robot's joint sweeps, standing loads, actual cable route
and real component fit remain separate checks.

## Integrated harness verification — 2026-11-15

The fresh-source production `WireService` test in
`src/server/samples/tripod.test.ts` passed with all 43 wires in six configurations:
neutral, the extreme of Body breathe, and both extremes of Survey turn and Body
lean. The saved report contains zero solid-intrusion hits and zero cable-length
shortfalls in every configuration. The test also passed equality of cached wire
shapes while the robot was stationary. Its 65.43 s wall time includes model/test
setup; it is not an idle routing cost. Evidence is retained in
`.tools/verification/t2-final-wires.log` and
`.tools/verification/tripod-t2-detail.wires.json`.

These checks use the assembled solid meshes and the production cable-clearance
rules, including the normal exclusion of contiguous contact at actual connection
ends. They include the two real shin-platform lead passages, the front-pixel
passages and the rear status-ring service opening. No cable diagnostic threshold
or endpoint exclusion was relaxed for this sample. A clean sampled-clearance
result does not certify manufacturing tolerances or every point on a physical
cable's surface.

The integrated design check still reports 20 `wire.bend` warnings. That check
rounds the authored routing guides as far as their adjacent runs permit; it does
not qualify the curvature of the subsequently relaxed `WireService` centreline.
The warnings remain visible. Actual wire selection, terminal leadouts, bend
radii, strain relief and moving-loop fatigue require assembly validation before
this harness can be described as build-qualified.

The camera FPC remains a special fit gate: its 3.2 mm round routing/display proxy
does not represent the actual 16 mm flat ribbon width or its orientation. Reserve
the full ribbon envelope and check the purchased cable's bends, connector access
and strain relief in the physical assembly. The zero-intrusion result for that
proxy does not establish clearance for the full ribbon.
