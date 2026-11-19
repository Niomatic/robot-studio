# Tripod T2 detailed reference revision — 2026-11-15

Source: `src/core/samples/tripod`, package: `samples/tripod-t2`.
This report supersedes the first-pass T2 geometry evidence, not the H1 robot.
The owner's open H1 project was checked read-only and left open.

## Implemented design

- Three legs and nine driven revolute joints at 120°; real horns, opposite F693ZZ
  bearings, turned smooth journals, selected inner-ring shims and retaining hardware.
- Separate dark structural tibias and pale curved claw fairings, three fasteners per
  fairing, captive nuts, light backing platforms and actual cable exits.
- Six tapered body panels, six low spherical roof petals, a bolted crown, vented
  black collar and a fixed hollow power/data hub. Camera/ToF mounts stay on the
  frame when a white panel is removed.
- Real Camera Module 3 and Pololu VL53L0X carrier, a stepped camera bezel with a
  clear optical stop, four front bars, three shin lights and a 38-pixel ring behind
  three serviceable frosted segments. All 45 pixels are purchased strip sections.
- Two printed electronics decks, real PCB mounting patterns, POM supports, an ESP32,
  Pi Zero 2 W, servo driver, IMU, lighting driver, three independent regulated 6 V
  servo branches, separate 5 V logic/light supplies, capacitor, antenna and main fuse.
- Forty-three attached harnesses; actual LED pad passages and moving service loops.
  Purchased parts, manufacturing materials, routes, tolerances and explicit mass
  provenance remain typed data. This is point-to-point module wiring, not an
  invented custom carrier PCB.

## Motion and firmware

Body breathe (8 mm heave), Survey turn (±5° yaw) and Body lean (±3° roll) use 17
IK-generated frames each. Their nine-joint targets also generate the ESP32 pose
table; no six-leg gait was copied. Forward-kinematic checks require sole target
error below 0.1 mm under the corresponding body transform, loop closure and target
speed below 20°/s. These are supported poses on level ground; physical contact is
not inferred from a joint-only preview.

The actual emitted ESP32 sketch compiled using the official Espressif Arduino
core 3.3.2, FQBN `esp32:esp32:esp32`: **309,615 bytes flash, 22,328 bytes RAM**.
No port was opened and no device was programmed. The toolchain and build/cache
directories were confined to `.tools/verification/t2-arduino`.

The generated C++ itself also ran through native MSVC with deterministic Arduino,
Stream, Wire and time stubs. Six scenarios cover empty/invalid motion input,
independent interleaved USB/UART streams, overflow recovery, invalid-input watchdog
behavior, heartbeat phase preservation/expiry and the uncalibrated arming gate.
The generated Pi program passes Python compilation and its no-hardware self-check.
It supports Picamera2 snapshots and explicit UART commands; vision navigation and
ToF obstacle avoidance are not implemented.

Boot leaves PCA9685 OE disabled. The shipped `CALIBRATED=false` blocks arming until
all actual servo signs, neutral trims and pulse scale are recorded. An IMU fault
disables outputs; `D` disarms, `S` requests neutral, and `H` refreshes the ten-second
watchdog without resetting pose phase. Arduino's generated-prototype/type ordering
was tested with the real compiler, not only a host compiler.

## Verification scope

The assembled sample has **546 parts, 502 mates, 33 made designs, 43 wires, 44
electrical nets and five firmware source files**. Its 503 non-wire parts form one
connected mechanical tree with nine driven joints.

| Check | Final result |
| --- | --- |
| Neutral exact CAD, including mounting hardware | No solid interference |
| Nine individual joint sweeps | All declared ranges clear at sampled values |
| Eight combined travel corners | No inter-link collision |
| 51 supported-pose keyframes | No inter-link collision; FK support/closure/speed checks pass |
| Previously unstable posed shin-light interfaces | Three actual guard/pixel pairs clear after adding the adhesive allowance |
| Standing, MuJoCo, 3 s | Nominal model 2.028 kg; 0° tilt; 1 mm settling; no fall |
| Three complete MuJoCo pose cycles | No fall; maximum tilt 3°; maximum load 22% of catalogue stall torque |
| Manufacturing | Materials/routes/tolerances complete; new/revised parts export as single STEP solids plus STL |
| WireService, six configurations | 43 wires each; zero intrusions and zero shortfalls; stationary geometry unchanged |
| Generated C++ / Python | Seven behavioral/self-check tests passed; real ESP32 compilation passed |
| Shipped package | Three source-equality/discovery/independent-copy tests passed |

There are 30 targeted T2 checks. The complete integration/electrical/firmware run
passed 26 checks and identified the last static coxa-power route intrusion. After
correcting that source route, the isolated fresh-source cable check passed all six
configurations. Export coverage also includes the revised project-local H1-ID tibia.
The package was regenerated after the correction. These reruns retain the original
failure log rather than erasing it.

An independent later source/package comparison found non-deterministic symbol edit
timestamps. The sample packer now gives those metadata fields the same fixed authored
date as its project identity; live command timestamps are unchanged. After regeneration,
all three package tests passed again in a separate non-writing run (41.22 s), including
byte-for-byte source equality and independent-copy round trip. The four packaged ESP32
source files also match the SHA-256 hashes of the successfully compiled sketch.

Final export check: all **29 new/revised made designs**, including that tibia, passed
the single-connected-STEP and STL checks. Four unchanged made designs reuse H1.

Neutral interference includes standard fasteners. Sampled joint sweeps cover all
nine declared ranges; combined corners and motion keyframes check pairs in different
rigid groups, since their fixed internal interfaces are already checked at neutral.
Routes use WireService instead of their catalogue display cylinders.

A flush shin-pixel seat exposed FK rounding of approximately 0.0013 mm and unstable
coplanar OCCT common results. The manufactured seat now reserves a real 0.2 mm
adhesive layer. A separate regression checks the actual posed guard/pixel pairs at
the previously failing combined corner. No collision threshold was relaxed.

Cable checks use the production mesh/grid solver and its existing 0.75 mm grid
uncertainty, including normal endpoint-connection exemptions. They cover neutral
plus five supported-motion extreme poses. Repeated stationary shape requests must
return identical geometry. They do not qualify wire insulation, current ratings,
strain relief or every possible combination of joint positions.

The complete final preview's `run_checks` returns **ok: true, zero errors and 20
visible `wire.bend` warnings**. These concern tight authored guide-route corners;
they are not a certification of the relaxed physical centre-line's bend radius.
The warnings remain visible. Minimum bend, terminal leadouts and moving-loop fatigue
are open harness qualification work; the collision tolerances were not changed.

Broader regression: **149 files / 859 tests passed**, covering all core, renderer,
MCP and solid-service tests at that checkpoint. An additional real MCP probe checked
emissive solid creation, invalid-material rejection, normalization/disk reload and
the M2×8 catalogue geometry. An isolated production build passed without overwriting
the live development output.

Runtime inspection uses `http://localhost:5173/?port=7863`, separate Node backend,
build `.tools/web-sandbox`, and disposable project data
`.tools/web-sandbox/data-TgSult`. The renderer source is shared with the live app;
the project state and backend are separate. The live MCP endpoint at port 7801 was
used only for project/catalog reads and a captured healthy H1 viewport.

Actual assembled views were inspected in dark/light themes and Realistic mode.
Controls mode was entered with MuJoCo physics on, the breathing key was tried and
the design view restored. No physical robot moved.

![Detailed T2 in the studio, dark theme](2026-11-15-tripod-t2-detail-dark.png)

![Detailed T2 in the studio, light theme](2026-11-15-tripod-t2-detail-light.png)

![Supported control mode with physics](2026-11-15-tripod-t2-detail-controls.png)

![Mechanical interior with Covers hidden](2026-11-15-tripod-t2-detail-mechanics.png)

## Physical release gates

The three-foot support triangle is unsuitable for H1's static alternating-tripod
walk. Dynamic walking, exact purchased variant fits, servo calibration/temperature,
printed-part strength/creep, bearing retention, battery undervoltage cutoff, branch
fuse coordination, connector ratings and optical/adhesive performance remain
prototype work. The MuJoCo screen uses the studio's existing box-contact model and
explicitly labelled mass estimates, not a measured hardware endurance result.

The CSI cable is currently checked as a Ø3.2 mm round display proxy. Its actual
16 mm flat width, bend direction and connector strain relief require physical
ribbon routing verification. A clean centre-line check does not close that gate.

Source details and manufacturer links are in `docs/tripod-t2-engineering.md`,
`docs/tripod-t2-reference-map.md` and `docs/tripod-t2-leg-details.md`.
