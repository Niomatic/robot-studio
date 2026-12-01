# The Original Prusa i3 MK3S+ built over MCP from its repository (brief 269)

Done on 2026-11-30/12-01 against the owner's running app (`npm run dev` in the main checkout, MCP on 7801), in a new
project **Original Prusa i3 MK3S+** (`%APPDATA%\Robot Studio\projects\original-prusa-i3-mk3s`). Sources:
[prusa3d/Original-Prusa-i3](https://github.com/prusa3d/Original-Prusa-i3) branch `MK3S` (printed parts as STEP, STL
and SCAD; `Frame/*.dxf`; `Frame/Extrusions.pdf`; the MK2S→MK3 parts list) and Prusa Firmware 3.14.1
`Firmware/variants/MK3S.h`. The owner's annotation AN1 (2026-12-01) then renamed it **Robot Studio i3 MK3S+** and put
Robot Studio's mark where Prusa's was (see [Robot Studio marking](#robot-studio-marking-annotation-an1)); Prusa stays
credited as the source.

![Printer at X −70, Y +80, Z 130](v_moved.jpg)

## What the build needed in the Studio

Prusa publishes 22 of the printer's printed parts only as STL and SCAD (x-ends, x-carriage, z-axis-top/bottom, Einsy
box …). `import_step` now also takes an STL: the kernel sews the triangles, merges coplanar ones and closes each shell
into a solid (`src/server/kernel/stl.ts`; replicad's own `importSTL` failed on every mesh in this OCCT build). Files
holding a left and a right part were split into their bodies first; thin print-helper bodies stay with their part.

## Geometry and where each number comes from

| Item | Value | Source |
| --- | --- | --- |
| Y frame | 2 × 3030 × 205 front, 2 × 3030 × 120 rear, front plate 205 × 50, rear plate 278 × 50 | `Extrusions.pdf`, `MK3-front-plate.dxf` (drawn upside down), `MK3-rear-plate.dxf` |
| Y rods | Ø8 × 330 at x ±85, 47 above the table | y-rod-holder STEP: it sits on the extrusion, its 8 mm tab in the top slot |
| Y carriage | 227 × 222, LM8UU ×3 (two left), heatbed holes, U-bolt slots | `MK3v8b.dxf` |
| Z rods | Ø8 × 320, 364 apart, 29.3 in front of the frame | z-axis-bottom/top SCAD; X rods 370 sit 35.5 deep in x-end-motor and 27.5 in x-end-idler (sliced from Prusa's STL) |
| X rods | 15 behind the Z rods, 45 apart | x-end SCAD; mounted print-top down — the only way the bed's 216.5 mm travel fits between the rod holders |
| Nozzle | 23 left of the SuperPINDA, 5 in front | extruder-body STEP, matches the firmware's probe offsets 23 / 5 |
| Extruder | body, motor plate (12 matching holes), cover, idler, filament-sensor cover | hole matching of the STEP files, then Open CASCADE clearance on every candidate pose |
| X carriage back, cable holder | on the carriage's four screws and bearings | x-carriage(-back).scad share bearing and screw positions; cable-holder STL is drawn in the back's frame |
| LCD | two supports on the front plate's holes at ±60, the board in their 45° slots, cover, knob | lcd-supports.scad (the right support is the left one turned in the print plane); cover from its PCB bosses |
| Feet | four rubber feet under the extrusions | owners report the front rests on the LCD case without them |
| Einsy box | floor outward (−X), door inward on Einsy-hinge-top/bottom screwed to the frame; extruder and heatbed cable clips on the box | `Einsy-base.scad` (the "upper" end holds the USB, reset and extruder clip; the heatbed cable enters the rear panel lower down); the clips' STLs are the base's frame shifted by (−70, −110, 0) and (6, −28, −28); kit guide Electronics steps 4–13. The base stands 0.5 mm off the frame so the door's base relation (closing cones, screw, clip notch: 92) and its hinge axis (5 mm off the frame) agree |
| Spool holder | on the middle of the frame's top bar: three crush ribs on the top edge, jaw over the front face, tooth under the bar; tube along X behind the frame | Spool-holder.stl and kit guide Electronics step 43; in front of the frame it hit the X carriage above Z 183. Sets the frame's top bar to 39.6 mm |
| PSU cover | on the PSU's terminal end, its screw bosses on the PSU | kit guide Electronics step 28; the PSU drawn 96.6 wide from the cover's inside, 2 mm off the frame so the cover's wall clears it |
| Fan shroud | round the heater block, centred under the nozzle, on the hotend fan's lower front M3x20 screw; printed in ASA | Prusa's kit guide (E-axis steps 37–38); its tab sits in the cover's slot (0.9 mm³ snug fit) |
| Travel | X 255, Y 216.5 (−4…212.5), Z 210 | `MK3S.h`; Z stops at 212 against z-axis-top |
| Drives | X, Y GT2 16T (32 mm/turn, 100 steps/mm), Z Tr8×8 (400 steps/mm) | `MK3S.h` `DEFAULT_AXIS_STEPS_PER_UNIT {100,100,3200/8,280}` |
| Print settings | PETG, 0.2 mm, 20 % grid, no supports | Prusa's parts list in the repository |

## Checks

| Check | Result |
| --- | --- |
| Project | 102 parts in 9 sub-assemblies, 101 mates, 32 nets |
| `check_joint_travel` | X −125…130, Y −104.45…112.05, Z 0…210 mm: all free |
| `run_checks` | 0 errors, 9 warnings: the four LM8UU pressed 0.1 mm into the x-ends (Prusa's Ø14.8 bore), the Z screw covers gripping the screws, 0.6 mm³ of the simplified hotend, the fan shroud's 0.9 mm³ snug tab. The X carriage back is drawn 0.2 mm out from where its screws clamp the three bearings |
| `simulate_stand` | stands on its feet, 6.6 kg, tilt 0; Z holds 9.8 N at 3 % of the Tr8×8 drive |
| `get_build_plan` | buy ready: 20 kinds, 47 pieces; every printed part with material, print face and settings |

![Build pose](v_build.jpg)
![Extruder](v_ext.jpg)
![LCD](v_lcd.jpg)
![Einsy box on its hinges and the PSU with its cover](v_electronics.jpg)

## Robot Studio marking (annotation AN1)

| Where | What |
| --- | --- |
| Project | named Robot Studio i3 MK3S+; its description credits the Original Prusa i3 MK3S+ and its sources |
| LCD cover | Prusa's engraved "ORIGINAL PRUSA" filled (a 110 × 13.5 × 0.6 box over the STL), the Robot Studio badge (the app's Bot icon) and "ROBOT STUDIO" cut 0.6 mm deep as stroke polygons |
| PSU cover | Prusa's logo filled, the badge and name cut into the top face |
| Drawings | made parts numbered RS-I3-001 … RS-I3-043 (the title block takes the part number), "Drawn: Robot Studio"; Prusa's codes stay in the descriptions |
| Schematic | title block company and drawn-by Robot Studio, revision 1.2 |
| PCB | none designed: the Einsy RAMBo, the LCD board and the MK52 are bought, so there is no copper to mark |

The public repository's README keeps Prusa as the source with its links and the GNU GPL.

## Assumed, not published by Prusa

- **Main frame:** no drawing exists. Derived: 6 mm (the spool holder's 6.5 mm clip slot), top bar 39.6 mm (the spool
  holder's grip), outline estimated, every hole from the part bolted to it (Einsy base and hinges included). Front, rear and Y-carriage plate thickness (6, 6, 3 mm) and alloys assumed.
- Heatbed stack: spacers 5 mm (iFixit guide), MK52 3.175 mm (Prusa shop), sheet 0.8 mm; E3D V6 62.2 mm overall.
- Motor bodies and torques: NEMA 17 class values; Prusa publishes no motor datasheets. Z motor screw 320 mm.
- Einsy RAMBo connectors as named pins (both Z motors in parallel on the Z driver); PSU outline 175 × 96.6 × 40.
- Rubber feet 20 mm, MK52 connector tab 15 mm, LCD board 150 × 53.5 with a 98 × 48 display (fitted to Prusa's cover).
- The hotend model's heater block runs front to back, fitted to the fan shroud's opening.

## Not placed

- **Print fan (5015) and print-fan-support:** the kit guide says the fan slides into the shroud and is held by two
  M3x20 screws (one into the cover's diagonal hole) and the support by an M3x10 with its inclined part toward the
  nozzle. The 5015's hole spacing and outlet are not in Prusa's files, and no pose satisfied the guide's relations
  without colliding.
- **Filament-sensor lever:** pivots on an M3x18 in the body (guide, step 6); no pose cleared both the body and the
  idler.
- Screws, nuts and cables are not drawn; belts are drawn as their free runs. The firmware is Prusa Firmware 3.14.1
  (MK3S variant), not regenerated by the Studio.
