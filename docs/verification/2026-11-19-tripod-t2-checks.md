# Tripod T2 brought up to the checks of 2026-11-19

T2 (briefs 145–147, AGENTS.md section 6c.1) was built on 2026-11-15 and left uncommitted
while `main` gained three checks it did not meet. This is what was changed to meet them,
and how. The robot's mechanics, electronics and firmware are otherwise as the detailed
revision of 2026-11-15 left them (`2026-11-15-tripod-t2-detail.md`).

## 1. Every printed part says how it lies on the bed (brief 183)

22 printed T2 parts said their orientation only in words, and some words did not match
the solid. Each now carries `manufacturing.print` — the face on the bed, layers, walls,
infill, supports — and its print note says only what the numbers do not.

The face was chosen from each exact solid: for each of its six sides, the flat area that
would touch the bed and the area facing the bed steeper than 45° above it (what needs
support), measured on the kernel's STL.

| Part | On the bed | Supports | Why |
| --- | --- | --- | --- |
| Upper chassis | `+z` (top face) | none | 13,593 mm² on the bed, nothing overhangs; the seating face prints flat |
| Lower chassis | `-z` | none | flat plate |
| Vented underbody frame (collar) | `+z`, upside down | from the bed | 9,168 mm² on the bed and 612 mm² over (as modelled: 2,664 and 7,114). Its first note stood it on the skirt with its twelve inward arms on supports; upside down the arms lie on the bed and only the short ledge beside the camera opening needs a support |
| Power and data hub | `+z` | none | on its flange, the tube up, as its note said |
| Status ring and roof rail | `-z` | none | flat ring and arms |
| Roof petals (both) | `-z` | from the bed | on the rim; the inside of the dome needs support whichever way — from the bed keeps it off the outer face |
| Crown | `-z` | none | flat |
| Body panel | `-z` | none | on its rim; its tabs lie on the bed (its note asked for supports under them, which the solid does not need) |
| Camera and front light panel | `-z` | from the bed | on its rim; the inside bridge and window tops need support |
| Front light diffusers | `-z` | none | on a long edge, as noted |
| Status-ring diffuser | `+z`, upside down | none | its ears lie on the bed (300 mm² on the bed, nothing over) instead of on supports |
| Camera cassette | `+x`, face down on the bezel | everywhere | its note stood it on two base feet, but the bezel hangs 2 mm below them (6 mm² on the bed). Face down: 1,241 mm² on the bed, the bezel's rings print flat and the camera M2 holes round; the tower front behind the bezel needs supports in the gap |
| Lens bezel trim ring | `+x` | none | flat, the visible face on the bed |
| Range-sensor pod | `-x` | from the bed | on its back, as noted: the pads that seat on the collar print flat and the holes round |
| Shin fairing | `-x` | from the bed, 5 mm brim | its note said "concave side up" but described supports under the stand-offs and a brim at the tip, which is the concave inside toward the bed; the visible skin then prints support-free |
| Shin diffuser | `-y` | from the bed | on its side: the visible face prints as a smooth wall |
| Power tray | `-z` | none | flat |
| Electronics tray | `-z` | from the bed | antenna seat and clip lips need support |
| Fuse cradle | `-z` | none | its ears stand on the bed with the shelf |
| Battery cradle | `-z` | from the bed | the flanges and strap channels need support |

The reused H1 leg parts already carried their print settings.

## 2. Wires under the soft-rod solver (brief 207)

With the new solver ten wires met solids at neutral and at every checked pose, and the
camera ribbon was 1.9 mm short:

- **Coxa PWM and power leads** (three legs) rose through the 45° cover ear of the upper
  chassis and into the power tray. Their riser now stands 72 mm out, between the leg lobe
  and the cover ear, behind the coxa axis (outside the upper chassis, the 68 mm power tray
  and the coxa bracket's sweep); the run under the chassis turns there along the servo
  side instead of doubling back. Their tightest corner went from 3.6 to 7.5 mm.
- **Light loom 6** (front light → T1 shin) cut its corner under the 30° collar arm. It now
  passes inside the arm's inner end, 70 mm out at 176 mm.
- **Camera ribbon**: the point beside its connector end, which holds its direction, lay in
  the cassette's back wall above the window. A tie behind the cassette, level with the
  connector, makes it enter the rear window straight.

At neutral and at the five pose extremes the test checks, no wire runs through a solid
and none is short. The rule checks keep 20 bend warnings of guide routes, as before
(the coxa power pairs' corners improved; nothing new), and nothing else.

## 3. The package

`samples/tripod-t2` was written with the manifest `project.robotstudio`; it is now
written by `npm run samples -- tripod-t2` as `project.rsproj` (brief 157), with the
print settings, the routes and the catalogue parts as `main` now has them.

## Tests

`npx vitest run src/server/samples/tripod*.test.ts` on top of `main` (14a393f): 30 tests,
24 pass, 6 are skipped. `tripod.test.ts` (12: mechanism, poses, feet, exact interference
at neutral, every joint's travel, combined travel corners, every pose keyframe and three
MuJoCo pose cycles, making and drawings, wires at neutral and five pose extremes, STEP and
STL of every new design, standing), `tripodCatalog.test.ts` (3: the package is what the
code builds, found beside H1 and opened as a copy) and `tripodElectronics.test.ts` pass.
`tripodFirmware.test.ts` runs the generated Python program and skips the native C++ host
tests, whose suite then fails at its build log: they need an MSVC compiler that writes
one, which this machine's sandbox does not give — H1's `firmwareSafety.test.ts` fails the
same way. `npm run typecheck` is clean.

The sample was also opened in an isolated web sandbox (`open_sample tripod-t2`, its own
data folder and port) and looked at with the covers hidden: the coxa leads, the light
looms and the camera ribbon as the solver lays them.
