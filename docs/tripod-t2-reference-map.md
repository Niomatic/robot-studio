# Tripod T2 — reference-to-engineering map

This document records the second, detailed design pass requested by the owner. The supplied
image is the appearance reference; its captions and dimensions are not verified product
specifications. The model uses real assembly interfaces and exact Open CASCADE solids.
Hexapod H1 remains a separate, unchanged sample.

## Head design contract

All values are millimetres; X is forward, Y left and Z up. The front camera now looks
along **+X**, aligned with leg T1. This replaces the first T2 study's +60 degree camera
direction. A future vision transform must use the current project geometry.

| Reference feature | T2 implementation | Engineering boundary |
| --- | --- | --- |
| Wide tapered lower body | Six detachable frustum panels, Z185–225, outer radius108–101, 2.4 normal wall | Five plain panels and one camera/light panel; 1.2 degree seams; two M3 screws per panel |
| Low segmented roof | Six exact spherical petals, Z230–272, radius101–26, 2 normal wall | Three plain petals and three with diffuser-ear notches; two lower M3 screws and one crown screw per petal |
| Bright ring between body and roof | Sourced 38-pixel flex strip at Z225–230, neutral radius101, behind three removable frosted segments | Printed rail radius100.65 allows a 0.225 radial adhesive bond line; diffuser radii103.15–104.35, upper edgeZ231.1 |
| Dark lower equipment band | Hollow ventilated collar/skirt, Z173–185, outer radius108 | Forty-eight actual vent slots, six chassis supports and six internal cage columns |
| Prominent black camera assembly | Bolted camera cassette and stepped 44 mm bezel, optical centreZ205 | Real Camera Module3 external model and its four M2 holes; 16 mm rear clearance and 10 mm front optical stop; CSI opening |
| Metallic lens accent | A separate ring in a dimensioned bezel groove | Metallic-colour printed polymer; no claim that the part is machined metal |
| Four short white front lights | Four curved 27 mm windows at azimuth±20.5 degrees and Z202/210 | Four separately wired single-pixel strip segments on physical printed adhesive seats; translucent PETG inserts |
| Crown seams and fasteners | Six removable crown screws, six real vent holes | Crown is a separate made part; its underside nuts are accessible with the roof open |
| Central power/data mount | Fixed hollow underbody conduit at Z113–140, 12 mm bore | Three real flange screws, 3 mm nominal lower-chassis clearance; it is not a slip ring or an electrical connector |
| Joint machinery and pale shin shields | Three separate curved 2.4 mm shin skins, each held by three M3×20 screws, with one actual light pixel and a removable diffuser | The structural tibia remains separate; no decorative piston is represented as a load-bearing linkage or a second actuator |

The internal roof cage uses six columns at radius83, azimuth30+60n. Each column is
40 mm long, assembled from standard spacers specified by the assembly builder. It starts
on the collar at Z185 and carries the status rail at Z225. The purchased electronics
and their decks remain separate from the cosmetic shell.

The crown's upper face is at Z275. The main collar is 216 mm across; the front camera
and range-sensor pod project beyond that circular envelope. The image's approximate
320 × 280 mm caption is not a dimension to copy by shrinking standard actuators or
removing their supports. Overall robot bounds, mass and support margin are measured
from the assembled project, including its actual feet, guards and harness.

## Manufacturing and service

Each printed design has material, print orientation, wall/fill intent and hole clearances
in its own module. The collar is 216 mm across and requires at least 218 mm clear bed
diameter. Print the front panel with support beneath its inside camera bridge and light
seats; keep supports off the visible face. Keep coating out of the seats, panel seams and
electrical contacts. Trial-fit a hole/clearance coupon and the actual purchased camera
before finishing the complete set.

The camera bolts to its own tower on the collar. Removing the white camera panel therefore
does not release the camera or pull its ribbon cable. The camera cassette has two M3
base screws; its four M2 camera screws pass through the real board holes and 3 mm printed
posts into the rear plate. The bezel accent and light inserts are retained by removable
adhesive, with their clearance explicitly modelled. Clear silicone at a diffuser perimeter
does not establish an IP rating.

The status cover consists of three 118.8 degree frosted segments, with service seams
at 60, 180 and 300 degrees. Each has two integral ears. Their undersides are Z230.1,
above the real rail face at Z230, leaving a nominal 0.1 mm removable-adhesive film.
Only the matching roof petals receive the two clearance notches; their screw seats
remain intact. The lens skin clears the nominal pixel corners by about 0.26 mm.
The rear rail has a full-height 8.4 mm service opening for the input/output leads;
the flex strip bridges that opening. Four pairs of Ø4.8 radial passages behind the
front light pads let their real leads turn inward without crossing printed plastic.

Opening a suitable roof petal exposes the status-cover adhesive pads, letting a segment
be removed without tearing the flex strip. Adhesive compatibility, retention, thermal
clearance and diffusion uniformity require a coupon and a powered prototype test.
Never apply opaque primer to a light path or adhesive over solder pads.

Actual light sources remain distinct purchased electrical parts. Their counts, power,
data order and firmware belong to the electrical assignment. Light colours and translucent
material appearance in the viewer do not validate diffuser uniformity, brightness or heat.

## Verification gates

The head preflight checks the actual B-reps, including that every made design contains
one connected solid. The cassette/front-panel, cassette/lower-collar and cassette/status
rail pairs were also checked directly for shared volume and found zero after adding
proper bezel clearance. The complete robot's fasteners, posed leg travel, wiring and
combined CAD/physics checks must be run by the integrating mechanical test suite after
every assembly revision.

This is a detailed, dimensioned engineering sample. Workshop fit, polymer stiffness,
fastener retention, optical field of view, light diffusion, continuous servo temperature
and dynamic walking remain prototype validation gates. A successful STEP export or a
short standing simulation does not prove those gates.

## Sourced forward ToF sensor

The lower front pod carries a purchased **Pololu #2490 VL53L0X carrier**, independent
of the camera. Its [official dimension drawing](https://www.pololu.com/file/0J1194/vl53l0x-vl53l1x-vl53l3cx-vl53l4cd-carrier-dimension-diagram.pdf)
specifies a 12.7 × 17.78 × 1.02 mm PCB and two Ø2.2 mm mounting holes on 12.7 mm pitch.
The published drill-location tolerance is ±0.1 mm and board-edge tolerance ±0.3 mm.
The sensor package follows the [ST datasheet](https://www.pololu.com/file/0J1187/vl53l0x.pdf):
4.4 × 2.4 × 1.0 mm. Unspecified small component interiors are omitted, rather than
presented as a dimensionally sourced complete board model.

The carrier is turned 90 degrees in its own plane so its vertical extent is only 12.7 mm.
Its PCB back is at X112 and its nominal optical centre is at Z176, facing +X. The
two real M2 board screws seat on 2 mm printed posts. Two M3 fasteners secure the separate
pod to flat outer seats and inner nut spotfaces on the black collar; it is removable
without disturbing the camera. Below Z179 every printed pod surface stays at X108 or
farther forward. Below Z173 the shield is relieved back to X110.5, clearing the actual
swept coxa web while leaving the board fixings intact. The isolated actual-solid check
found zero pod/bracket shared volume at coxa−25, 0 and+25 degrees after that relief;
the complete robot's joint and combined-pose checks remain required.

Use 3.3 V on VIN so SDA and SCL share the controller's bus voltage; the default address
is 0x29. XSHUT and GPIO1 are **unshifted 2.8 V** signals: XSHUT may be pulled low and
released, and must not be driven push-pull at 5 V. They remain typed accessible pins even
when unused. The [manufacturer's product description](https://www.pololu.com/product/2490)
states that effective range depends on the target, ambient conditions and configuration;
“up to 2 m” is not a guaranteed collision-detection range. Its optical opening is left
uncovered, so no untested cover glass, seal, point light or sensing performance is implied.
