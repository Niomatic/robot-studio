## 6c. The reference robot (brief 23, 25)

**Hexapod H1** is the sample a fresh install opens on, and the project the software is
debugged against. It is not a saved file: `src/core/samples/hexapod` builds it through
ordinary commands (`buildHexapod`), its made parts through the kernel, and
`src/server/samples/hexapod.test.ts` rebuilds it and checks it whole on every test run.

- `dims.ts` holds every dimension, with the sources of the proportions; `parts.ts` the
  eleven made parts as feature lists with their ports; `mechanics.ts` the body, the six
  legs, every fastener and the 18 joints; `covers.ts` the top cover on its standoffs; `electronics.ts` the boards, the wiring and
  the board layout; `firmware/` the two programs, written from the same numbers;
  `extensions.ts` what was made for it to run on a computer — its remote control — with the
  text of its files (`hexapodFiles`, which the generator writes beside the project: an
  extension's files are not in the project document).
- What it is: 18 × DS3218 servos, three joints per leg (coxa 40, femur 80, tibia 125 mm),
  every joint held on both sides (horn on one, an F693ZZ bearing on the other), two
  printed body plates on standoffs, a carrier board above them, a 2S pack between them,
  a printed cover over the electronics on four standoffs of its own (brief 83),
  ESP32 for the gait and Wi-Fi, Pi Zero 2 W with a camera for vision. About 2.5 kg.
- What must stay true (the tests assert it): no two parts share volume; every joint is
  free over its declared travel (coxa ±45°, femur ±90°, tibia −60 … +90°, found with
  `check_joint_travel`); no leg touches the cover with the joints of all legs moved
  together; the wires are clear and reach, standing and walking; the design rules pass;
  the feet stand on z = 0; the firmware's geometry matches the model, and the robot model generated
  for its gait controller (package C4), which the firmware reads its travel, drivers and channels from, matches the robot; every board and every unit drawn as a box has a picture, and the computers'
  page has IMU_INT and the UART pair drawn by hand, through no symbol, crossing once
  (`shipped.test.ts`, brief 114); its remote control is for the gait controller and sends
  what that firmware reads — the same UDP port, `V` and `S` (brief 133).
- Changing it: edit the numbers or features, run `npm test`, then look at it in a
  sandbox (a fresh sandbox opens it). Do not hand-edit a saved copy and call it the
  sample. **The code comes first** (brief 82): what the robot gains is written into
  `src/core/samples/hexapod` and tested there; the owner's open project is brought up to
  it afterwards through MCP, never the other way round.
- It is meant to grow with the software — routing its board, simulating its gait, more
  covers than the one over its top, none of them limiting a joint (brief 25): each new capability

- **Its board is the one its PCB makes** (brief 181): there is no hand-made carrier among its made parts. `buildBody` says the
  PCB's outline, stack and chassis holes and places the board; `buildElectronics` adds every module and test pad where the PCB
  has it and syncs the board, which seats and holds them — the build stops if a pose and a placement disagree. A new thing on the
  board is a part added at its pose and a `pcb.place`; a new mounting point is a mounting hole of the PCB.
- **It is opened from its package** (brief 92): `samples/hexapod` is the robot as a project package, and
  that is what the app opens — as a copy, through the same reader as any project. `npm run samples`
  writes the package from the code; `src/server/samples/shipped.test.ts` fails when the two differ (the
  copper excepted: the router's answer is only promised to be good, not to be the same on every machine).
  **After changing the robot's code, run `npm run samples` and commit what it wrote.**
- It is meant to grow with the software — routing its board, simulating its gait,
  covers that make it beautiful without limiting a joint (brief 25): each new capability
  is tried on it first, and what it cannot do yet is listed under "Not built yet".

---

### 6c.1. Tripod T2 — the independent Gen 2 sample (briefs 145–147)

`src/core/samples/tripod` builds **Tripod T2 · Gen 2**, shipped as
`samples/tripod-t2`. H1 remains a separate sample and the first-run default. The Home
page and project menu discover both packages; MCP `open_sample` accepts `tripod-t2`.
`npm run samples -- tripod-t2` regenerates only T2; the default generates both in
sequence so one sample's verification never reads another half-written package.

- Three legs at 120°, nine DS3218-driven joints on 75 mm hip radii; proven H1 leg
  interfaces with project-local colours, independent scalloped chassis, low battery
  cradle, six tapered body panels, six spherical roof petals, a removable crown,
  vented collar, fixed central hub and a physically supported Camera Module 3.
  Three removable double-curved shin guards have real screw posts and light seats.
  Nine custom smooth bearing journals and measured
  inner-ring shims replace ordinary fully threaded pivot screws in T2 alone.
- The detailed revision includes two printed electronics decks, real PCB support
  patterns and fasteners, separate purchased controllers/drivers, three independent
  6 V servo supplies, separate logic/light supplies, a fused battery inlet, camera,
  ToF, IMU, 45 addressable pixels and attached moving harnesses. The status ring and
  front/shin lights have separate diffusers. Emissive faces are batched with no
  scene-light or bloom overhead. Purchased module geometry is not a fictional PCB.
- Every new made design exports as one connected STEP solid and STL.
  Manufacturing routes, materials, selective bearing
  fit instructions and tolerances are in the definitions. The engineering basis,
  assembly sequence and hardware release gates are `docs/tripod-t2-engineering.md`.
- Body breathe, Survey turn and Body lean are IK-generated supported poses. Their
  actual joint keyframes also generate `poses.h`; ESP32 firmware drives the real
  PCA9685 and seesaw lighting, starts disarmed, blocks arming until recorded servo
  calibration enables `CALIBRATED`, requires level IMU health and supplies a speed
  limit, timeout, independent USB/UART command buffers, heartbeat and disable command.
  The Pi captures a Picamera2
  still and sends explicit UART controls. The generated sketch compiles with the
  official Espressif Arduino core 3.3.2. ToF is connected but obstacle avoidance is
  not implemented. Physical calibration is required before arming hardware.
- Initial verification and screenshots remain in
  `docs/verification/2026-11-15-tripod-t2.md`; those describe the superseded 255-part
  first pass. The detailed revision's results and actual rendered views are in
  `docs/verification/2026-11-15-tripod-t2-detail.md`.
- Detailed checkpoint: 546 parts, 502 mates, 33 made designs, 43 wires, 44 nets;
  nominal mass 2.028 kg. Neutral exact CAD, nine sampled joint sweeps, eight combined
  corners and 51 supported-pose frames are clear. Three MuJoCo pose cycles do not
  fall (maximum tilt 3°, peak 22% of catalogue stall torque). WireService finds no
  intrusion/shortfall at neutral or five pose extremes; stationary shapes are cached.
  Full preview diagnostics retain 20 guide-route bend warnings and no errors.
- **Brought up to the checks of 2026-11-19 and merged into `main`** (it had been left
  uncommitted since 2026-11-15; `docs/verification/2026-11-19-tripod-t2-checks.md`).
  Every printed part says how it lies on the bed as numbers (`manufacturing.print`,
  brief 183), chosen from its exact solid by bed contact and overhang: the collar and
  the status-ring diffuser print upside down (their arms and ears on the bed), the
  camera cassette face down on its bezel (its bezel hangs below the feet its first
  note stood it on), the shin fairing with its concave inside toward the bed. Under the
  soft-rod wire solver (brief 207) the coxa leads rise 72 mm out between the leg lobe
  and the cover ear instead of through the upper chassis ear and the power tray, the
  front-to-shin light loom passes inside the 30° collar arm, and the camera ribbon
  enters the cassette's rear window level with the connector. The package is
  `project.rsproj` (brief 157). Its four test files pass but for the native host
  firmware tests, which need a compiler that writes a build log (as H1's).
- **Engineering sample, not a released walking robot.** Three point feet cannot use
  H1's alternating-tripod gait. Dynamic balance, power protection coordination,
  battery undervoltage cutoff, bench fit, thermal endurance, PETG creep and retained
  free bearing rotation still require validation. Physics uses the existing
  box-contact approximation; estimated purchased masses are labelled explicitly.

