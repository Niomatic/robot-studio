# Tripod T2 — mechanical design basis

Status: engineering sample for standing and constrained pose review. This is a second,
independent sample; it does not replace Hexapod H1. It is not a validated walking robot
or a released manufacturing design.

The owner's reference image supplies the design language: a segmented light dome, a
dark chassis ring and three articulated legs with pale lower sections. The dimensions,
mass and interchangeable “Servo / Stepper” caption printed on that image are not a
datasheet. T2 uses explicitly selected PWM servos and dimensions below.

## Geometry and load path

All lengths are millimetres. The model frame is X/Y horizontal and Z up; the floor is
Z = 0. Three identical legs stand at 0°, 120° and 240°. Each leg has a vertical coxa
axis, followed by parallel horizontal femur and tibia axes. The serial chain has three
controlled rotational degrees of freedom; no decorative rod is represented as a
kinematic link or an unimplemented closed-loop mechanism. In the detailed revision,
the camera and ToF sensor face global +X, above the front leg. The camera optical
axis is Z = 205; the ToF optical centre is Z = 176. Their transforms are actual
assembly frames, not an interpretation of the viewport camera.

| Item | Design value |
| --- | --- |
| Coxa axes | Radius 75 about the chassis centre |
| Coxa axis to femur axis | 40 |
| Femur axis to tibia axis | 80 |
| Tibia axis to sole | 125 |
| Femur and tibia axes in the neutral pose | Z = 125 |
| Upper chassis mounting face | Z = 144 |
| Neutral foot-centre radius | 195 |
| Declared coxa travel | −25° to +25° |
| Declared femur travel | −25° to +25° |
| Declared tibia travel | −25° to +35° |

These joint limits are engineering inputs, not proof of clearance. The CAD checks
must test them against the complete new chassis, canopy, hardware and any added leads.
Single-joint sweeps do not prove all combinations are clear.

At neutral, the foot centres are (195, 0), (−97.5, 168.875) and
(−97.5, −168.875). Their triangle has an inradius of 97.5. This is the ideal standing
margin for a centre of mass whose vertical projection is exactly at the origin;
Robot Studio's actual mass/centre-of-mass result takes precedence. The sphere-shaped
feet have an 8 mm geometric radius, but that does not justify treating their complete
16 mm diameter as a flat ground-contact patch. Contact area depends on TPU deformation
and must be measured.

The footprint is larger than the reference image's approximate 320 mm annotation.
The neutral foot envelope alone spans approximately 309 × 354 mm; its circumscribed
diameter is 406 mm. The complete CAD bounds include the joint cradles and lower legs and
must be measured from the model. Compact appearance must not come from shortening an
actuator, omitting its support or letting two solids intersect.

The load path is sole → tibia → knee horn and opposite bearing → paired femur sides →
femur horn and opposite bearing → coxa cradle → upper horn and lower bearing → two
chassis plates and their posts. The canopy is a removable cover; it carries no
primary joint load and does not substitute for the frame. Dark structural tibias
carry separate pale, spherical curved shin fairings, three M3 fasteners each and
separate retained light diffusers. Their mounting bosses and captive nuts are modelled.

## Purchased interfaces and actuator budget

T2 reuses the H1 library's DS3218 servo, 25T disc horn and F693ZZ bearing interfaces.
This preserves inspectable joint geometry and a known assembly pattern. It also
preserves their stated dimensional limitations: a nominal model is not a substitute
for measuring the particular purchased variant.

| Interface | Verified source and limit |
| --- | --- |
| DS3218 case | Manufacturer table: 40 × 20 × 40.5, 60 g. The existing nominal CAD case uses 40.4 mm height from the case drawing; allow for the actual part, and measure the mounting-tab thickness/hole size before freezing the print. |
| DS3218 power | 4.8–6.8 V. Use a regulated 6 V servo rail. A 2S LiPo reaches 8.4 V fully charged and must not connect directly to these servos. The image's 12 V label is not their supply rating. |
| DS3218 performance | Manufacturer gives 18 kg·cm at 5 V and 21.5 kg·cm at 6.8 V **stall** torque, and 1.8/2.2 A stall current. It gives no continuous load/temperature curve. |
| DS3218 travel | Both 180° and 270° variants exist with 500–2500 µs control. The selected mechanical/firmware calibration must identify which was bought. A 1500 µs signal does not establish the assembled joint's zero without calibration. |
| F693ZZ | NSK: bore 3, OD 8, width 4, flange OD 9.5, flange width 0.9. NSK gives 179 N static radial rating. That rating does not qualify the surrounding printed housing or an unsuitable journal. |
| 25T disc horn | Existing library: nominal Ø20, four M3 holes on Ø14, axial stack 6. This is a common retail pattern, explicitly not a verified drawing for every brand. Select a particular horn and verify its spline, bolt circle, threads and screw depth. |
| Camera Module 3 | Standard-lens module, mounted through its four Ø2.2 holes on 21 × 12.5 pitch. The library model is a nominal envelope. Verify the purchased module, rear connector and optical clearance against Raspberry Pi's mechanical drawing; Wide is a different lens envelope. |

Sources: [DSSERVO DS3218 manufacturer datasheet](https://www.dsservo.com/d_file/DS3218%20datasheet.pdf),
[NSK F693ZZ product data](https://www.nsk.com/eu-en/engineering/products/bearings/ball-bearings/deep-groove-ball-bearings/extra-small-ball-bearings-and-miniature-ball-bearings-metric-series-with-flamge/f693zz-esm-md-wf.html).
Camera reference: [Raspberry Pi Camera Module 3 Standard mechanical drawing](https://pip-assets.raspberrypi.com/categories/1207-design-files/documents/RP-008153-DS-1-camera-module-3-standard-mechanical-drawing.pdf).

A simple screening example, not a measured robot rating: a 2.0 kg body load shared
equally among three legs gives 6.54 N per foot. An 80 mm horizontal distance from
femur axis to foot gives 0.523 N·m at the femur joint, before link mass, acceleration,
friction or imbalance. Sharing the same load between two feet raises this term to
0.785 N·m. Multiplying either by a dynamic factor is a design assumption, not a
manufacturer-approved operating torque.

Stall torque must not be used as continuous torque. For comparison only, ROBOTIS
publishes 4.1 N·m stall and 0.82 N·m recommended/continuous torque for its
[XM430-W350-R at 12 V](https://robotis.us/products/dynamixel-xm430-w350-r).
That 20% relationship belongs to that actuator; it is not a rating that can be
transferred to the DS3218. T2 requires a load/temperature test of its actual servos,
or a new design using an actuator with an adequate documented continuous rating.

Nine DS3218 servos can demand up to 19.8 A using the manufacturer's 6.8 V stall-current
figures. This is a fault/transient screening bound, not an expected walking current
and not a specified 6 V measurement. The regulator, distribution wiring, connectors,
protection and battery must be designed from measured loads and a stated concurrent
load case. A PCA9685 logic board is not assumed to carry this current. Power returns
and signal reference must remain connected correctly when servo power is disabled.

## Bearing journal and selectively assembled inner-ring clamp

The inherited H1 assembly represents pivot screws as nominal smooth cylinders. A
short ISO 4762 M3 screw is normally threaded where the F693ZZ would run. Its threads
are not a precision bearing journal. T2 replaces those passive pivot fasteners with
custom turned nominal models: a Ø3 g6 × 4.1 smooth journal and Ø4 slotted head, with
an M3 retaining thread after the journal. Each passive support also has its own
nominal 3.1 ID × 4 OD × 0.1 thick stainless shim. The complete nominal clamp stack is
head → bearing inner ring → shim → stationary support → retaining nut. The rotating
structure carries the bearing outer ring. The shim is an actual separate part in the
model, not a note asking the maker to fill an unexplained gap.

There are three 12 mm under-head coxa journals and six 8.5 mm under-head femur/tibia
journals. The short journal's nominal M3 nut occupies depths 5.7–8.1 below the head;
the 8.5 mm tip therefore passes all 2.4 mm of the nut and protrudes 0.4 mm. Its tip
clears the adjacent nominal servo back by only 0.2 mm. Measure that clearance on the
actual case, shim and printed support; manufacturing tolerance can consume it. Do
not substitute the original 8 mm screw or lengthen a journal into the servo case.
The Ø3 g6 journal requires Ra 0.8 µm finish; its head abutment stays within Ø4.3 and
its under-head root radius is at most 0.15, following the bearing's abutment limit.

The current catalogue does **not** contain a suitable precision 3 mm pivot journal
or a small inner-ring spacer. Its M3 plain washer is Ø7, and its brass standoffs are
5.5 mm across flats. Both are wider than NSK's 4.3 mm maximum shaft-abutment diameter
for this bearing. Adding one against the bearing is not a valid repair.

The nominal shim fills the 0.1 gap between the inner ring and the fixed support:
Y = 27.5–27.6 at the femur and tibia supports, and Z = 105.9–106 at the lower coxa
support. Both shim and head stay inside NSK's Ø4.3 maximum bearing-abutment diameter.
A positive journal shoulder is not required when the inner ring is correctly held
between a head and this complete, stationary clamp stack.

Actual assembly is selective. Measure the installed bearing-to-support gap while the
servo and opposite bearing axes are aligned. Choose flat, burr-free 0.05, 0.1 or
0.2 mm precision shim stock to fill that measured gap without pulling the inner ring
relative to the outer ring. The bearing width, flange and printed seat are not
assumed exact. A negative gap requires correcting or reprinting the support; bolt
torque must never be used to pull the bearing into alignment. Record the fitted shim
thickness. The general ISO 2768-m class does not by itself control a 0.1 mm shim's
gauge, below its general linear table's 0.5 mm lower bound; the measured stock and
fitted gap establish this selective-assembly dimension.

The retained inner ring is clamped; it is not deliberately left with 0.1–0.2 mm free
movement. Leave the outer ring and shields free, and do not preload the servo output
bearings by pulling misaligned supports together. Verify free turning with the
actuator detached, then check again after retaining the nut. The Ø4 shim contacts a
small annulus on a printed support: ordinary M3 tightening torque can crush or creep
the PETG. Establish and record a retention load that holds the stack without damage,
then bench-test loosening and creep. A metal compression insert/backing seat is a
further design change if that load cannot be sustained. An M3 Nyloc nut is not a
drop-in substitute for the modelled 2.4 mm-high captive nut; its taller body requires
checking the pocket, screw length and full thread engagement. The nominal CAD stack
is complete; physical fit, retention and load endurance remain validation gates.

## Manufacturing intent

Structural printed parts retain the sample's specified PETG process, fill estimate,
orientation, per-feature fits and ISO 2768-c general dimensional class. Since
2026-11-19 every printed part states its orientation as numbers (`manufacturing.print`:
the face on the bed, layers, walls, infill, supports), chosen from its exact solid —
the side with the most flat contact and the least surface steeper than 45° above the
bed. Three parts print differently from their first notes because their geometry
said so: the vented collar and the status-ring diffuser print upside down, which
puts their inward arms and ears on the bed instead of on supports, and the camera
cassette prints face down on its lens bezel, because its bezel hangs 2 mm below the
two base feet the first note stood it on. ISO 2768-c is
an explicit drawing instruction here, not a claim that a particular printer can
achieve it. Coupon-print the bearing seats and horn pattern using the production
material, printer and orientation, then update their explicit tolerances from the
measured fit. Do not force an undersized polymer bearing seat or substitute a
different servo case without checking it.

TPU soles provide grip and compliance. Their socket retention and compressed contact
height must be checked under the intended load. Covers are separate serviceable
parts: their fasteners and support seats must exist in the assembly, and their
removal must give access to horn screws, pivot retention and electronics. A cover's
external silhouette does not justify cutting away a structural bracket.

The current sample is not a release of machined aluminium parts, a sheet-metal flat
pattern or a moulded enclosure. Those require their own stock, material grade,
process route, tool access and drawings. No such outputs are implied by a metallic
colour in the viewport.

## Assembly sequence for the modelled hardware

This is the proposed workshop sequence. Its access and fits still need a physical
assembly trial. Keep the battery disconnected throughout mechanical assembly.

1. Print and finish the chassis, brackets, paired femur parts, structural tibias,
   cradle and shell pieces in their stated orientations. Print the TPU soles
   separately. Manufacture the turned journals and precision shims from their own
   routes. Trial-fit the actual bearings, servos and horns; clean the holes and
   remove every battery-contact or ribbon-contact burr.
2. Insert the M3 captive nuts into the coxa-bracket and tibia pivot pockets before
   fitting the servos. Seat the three lower-coxa and six femur bearings with their
   flanges against the indicated locating faces. Apply insertion force to the ring
   being fitted, not through the bearing's balls. Leave passive retention loose
   until its actual shim gap has been measured.
3. Assemble each femur from its drive plate and bearing-side frame. Its M3 × 16 tie
   screw and captive nut secure the cross-post. Fit the femur and knee horns with
   the modelled four M3 × 6 peripheral screws at each horn; check the selected
   horn's thread depth rather than assuming a longer screw is harmless. Install
   the servo-tab screws and nuts, then the two 8.5 mm passive journals, measured
   shims and captive nuts. Fit the lower-leg servo and structural tibia, and push
   the TPU sole fully onto its designed peg/socket. Repeat for all three legs.
4. Fit the three coxa servos in the upper chassis windows with their four M3 × 10
   tab screws and nuts per servo. Tie the chassis plates together on the three
   M3 × 30 female–female standoffs, using an M3 × 8 screw at each end. Attach each
   leg's coxa horn and bracket with its central horn screw and four M3 × 8
   peripheral screws; install its lower 12 mm journal, measured shim and M3 nut.
   Align each opposite bearing with its servo axis before retaining the stack.
5. Check all nine passive supports for secure inner-ring retention and free
   rotation, with the servo horns disconnected where needed to separate gearbox
   resistance from bearing binding. Verify full short-journal nut engagement and
   tip clearance. Establish the neutral horn positions using the actual servo
   variant's calibration; reconnect the horns with the femurs level and soles on
   the floor. Retain the horn-centre screws at the selected horn/servo's permitted
   depth. Do not drive an uncalibrated joint against a mechanical stop.
6. Fit the strapped 2S pack and fused supply bracket to the lower cradle. Install the
   three independent Hobbywing UBEC supplies at their 6 V setting on the lower
   power tray, then the separate logic/light regulators. Positive servo rails are
   not paralleled. The installed fuse is not a substitute for coordinated branch
   protection or a battery undervoltage cutoff.
7. Assemble the upper electronics tray on its joining studs. Install the real PCB
   support patterns, POM M2 supports and fasteners; fit the ESP32 retention rails,
   camera Pi, PCA9685, IMU, NeoDriver, regulators, capacitor and antenna. Keep
   programming access and airflow clear. Remove the ESP32 before USB programming
   while installed supplies could backfeed its USB rail.
8. Fit the six 35 mm head supports, vented collar, six two-piece cage columns and
   upper light rail. Fit the separate camera cassette, camera, bezel insert and
   front ToF pod with their actual screws and captive nuts before closing the body.
   The camera remains attached to the frame when a body panel is removed.
9. Fit six tapered body panels and six spherical roof petals, then the bolted crown.
   Retain the real 38-pixel ring, four front pixels and three shin pixels in their
   designed seats. Diffusers are manufactured covers over the emitters. Actual
   optical spread, LED temperature and adhesive retention require a bench check.
10. Route the typed harnesses, including the CSI standard-to-mini ribbon and the
   moving servo/shin-light service loops. Endpoint overlap is intentional only at
   actual electrical connections. Check the exact cable width, bends, strain relief
   and full joint envelope before connecting power. The CSI round display proxy
   reserves a 16 mm ribbon corridor; it does not validate ribbon bending stiffness.
11. Calibrate actual servo sign, neutral and pulse range with the robot supported.
   Firmware boots disarmed with PCA9685 OE high. Explicit A arms only with a healthy
   IMU and level body after the recorded calibration enables CALIBRATED in drivers.h;
   D disables outputs, S requests neutral, M 0/1/2 selects the supported pose and
   L 0/1 switches lights. H refreshes the ten-second host watchdog without restarting
   a pose. Check protection on restrained hardware
   before enabling any free motion.

## Detailed revision — 2026-11-15

The reference-driven revision adds twelve body/roof panels, a low 42 mm roof, a
44 mm camera bezel, vented black lower frame, fixed hollow central hub and three
curved removable shin guards. It also contains physical electronics decks,
source-defined camera/ToF boards, nine servos, an ESP32, a Pi Zero 2 W, I²C servo
and lighting drivers and 45 purchased addressable pixels. Standard parts remain
purchased modules; printed trays are not fictional circuit boards.

The three supplied motions are Body breathe (8 mm heave), Survey turn (±5° yaw)
and Body lean (±3° roll). Their 17-keyframe tracks are solved from the same nine
mechanical joints used by the studio; the generated ESP32 pose table uses those
tracks directly. All three soles retain the same support triangle under the body
transform. A 20°/s output slew limit, a ten-second command timeout and IMU fault
disable are implemented, but require hardware validation. The ToF is connected on
I²C; it does not yet provide an obstacle-avoidance controller. Pi code captures a
real Picamera2 still and can send the documented UART commands.

The actual generated sketch compiles for esp32:esp32:esp32 using Espressif Arduino
core 3.3.2: 309,615 bytes flash and 22,328 bytes RAM. It uses Wire and a small
PCA9685/seesaw register driver; no board was connected or programmed for this check.
The final detailed verification is recorded separately in
[the revision report](verification/2026-11-15-tripod-t2-detail.md). Earlier screenshots
and the 255-part standing checkpoint describe the superseded first-pass geometry.

## Stability and verification boundaries

With three point contacts, standing has a finite support triangle. Lifting one foot
leaves a line between the other two contact points, whose support polygon has zero
area. A six-legged robot's alternating-tripod gait is therefore not transferable to
this robot. Three articulated legs can change stance and body pose; reliable walking
requires a separately designed and demonstrated dynamic balance controller, contact
model and actuator/power budget. A viewport animation does not establish this.

Before claiming a manufacturable, functional robot, close these release gates:

1. Verify the exact servo/horn variants, measure and select the inner-ring shims, and
   validate the turned journals' fit, retained free rotation and PETG clamp endurance.
2. Check nominal and swept solid interference, simultaneous leg poses, foot contact
   height, covers and connector/wire service loops with the exact parts included.
3. Measure the complete mass and centre of mass; check the standing support margin
   for every permitted body pose and any payload.
4. Check print anisotropy, creep, fastener pull-out and cradle deflection, then perform
   an instrumented static proof-load/temperature test of the physical assembly.
5. Validate the implemented regulated 6 V branches, connector current ratings, fuse
   coordination, undervoltage protection and controller calibration. The current
   electronics use purchased modules and point-to-point wiring, not a custom PCB.
6. Produce and inspect per-part manufacturing files, fit dimensions and an assembly
   sequence; physically build and fit the robot before declaring the design released.
7. If walking is added, first demonstrate stable contact transitions and controlled
   recovery in physics and then on restrained hardware. Until then the sample
   advertises standing and pose articulation only.

The test report and the actual model are evidence for what has been checked. This
document records engineering intent and outstanding decisions; it does not turn an
unperformed test into a pass.
