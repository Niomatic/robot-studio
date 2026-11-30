# A CNC table part built over MCP from photos (brief 266)

Done on 2026-11-29/30 against the owner's running app (`npm run dev` in the main checkout, MCP on 7801), in a new
project **CNC dual-carriage belt drive** (`%APPDATA%\Robot Studio\projects\cnc-dual-carriage-belt-drive`). Every step
went through MCP tools: `new_project`, `create_solid_part`, `define_module`, `set_making`, `set_tolerances`,
`add_part`, `mate_parts`, `set_joint`, `connect_pins`, `write_firmware`, `set_motion`, `set_assembly_steps`.

## The part

The owner's three photos show a motor block: four 3 mm steel plates on round spacers and M3 tie rods, two
CW-Motor 42BHH60 NEMA 17 steppers facing each other on the outer plates, a GT2 20-tooth pulley on each shaft on its own
level, guide idlers on Ø5 axles at the other end, and a 2040 rail. Asked what moves, the owner answered that the block
is fixed at the end of the rail and each motor drives its own belt loop to its own carriage.

The design: the inner plate pair clamps the rail end with eight M5×8 screws in slot nuts; belt A runs in the rail's
centre plane, belt B 38 mm beside it; each passes an F625ZZ guide idler, runs to a toothed idler on a sliding idler
end (which tensions both belts) and back to its own POM carriage. 153 parts in 5 sub-assemblies, 12 made parts with
material, stock, route and tolerances, an Arduino Nano with two TMC2209 drivers (1/16 microstepping) and a 12 V supply.

![Motor block](motor-block.jpg)

## What the design proved missing, and the result

| Check | Before the tools | After |
| --- | --- | --- |
| `set_joint` prismatic with motor M1 | info `actuator.transmission_missing`; MuJoCo dropped the motor model | `transmission: T1` (GT2 20T, 40 mm/turn); each carriage pushes 92.7 N (0.59 N·m × 2π / 0.04 m) |
| `simulate_stand` | error `physics.falls`: sank 4.8 mm and tipped 22° | `fixedBase`: dropped 0, tilt 0, the note says it is fastened |
| `run_checks` | 48 `mate.fit` "loose fit" warnings on spacers and washers | spacers are clearance holes; a washer's standard clearance is not reported; **0 issues** |
| `robot_model.h` | no travel per turn | `per_rev` = 40.0 for both carriages; the firmware computes 80 steps/mm from it |
| `check_joint_travel` | both carriages free over −23…120 and −58…63 mm | unchanged |
| `check_motion` "Independent carriages" | — | 34 moments, no collision, fastest 80 mm/s |
| `get_build_plan` | — | buy, make and assemble ready (10 steps, every part fitted once) |

![Carriages moving](carriages-moving.jpg)

## Limits

- No datasheet was found for the 42BHH60: holding torque (0.59 N·m) is the 42BHH58 sibling's, the rated current
  (2.3 A) is read from the model code, speed and rotor inertia are typical values. All are marked assumed.
- Plate size, spacer lengths (20 / 12 / 20 mm) and idler positions are estimated from photos, not measured.
- The firmware was not compiled: the `arduino:avr` board package is not installed and needs the owner's approval to
  download. There are no end stops yet; the firmware starts from the build position.
- The carriages are POM sliders keyed into the rail slots, not V-wheel carriages.
- The Add joint dialog's transmission picker and the project form's Base selector were type-checked and the Base
  fact was seen in the Project overview; the two forms were not clicked through in the owner's window.

## The complete table (2026-11-30, brief 268)

The module became the gantry of a fixed-gantry, moving-table CNC, built over MCP in the same project and published at
[robot-studio-projects/cnc-dual-carriage-table](https://github.com/robot-studio-projects/cnc-dual-carriage-table)
with its renders, the project folder, the exported build package and a `.robotstudio` release.

![The complete table](complete-table.jpg)

| Check | Result |
| --- | --- |
| Parts | 307 in 9 sub-assemblies: 245 bought (36 kinds), 62 made (19 designs with material, stock, route, tolerances, drawing) |
| `run_checks` | 0 issues: no interference, every joint free, fixed base stands |
| `check_joint_travel` | Carriage A −23…120, carriage B −10…63, Table Y −200…0, Spindle Z −30…28 mm: all free |
| `check_motion` | "Independent carriages" 31 moments and "Frame the job" (tool 1 mm above the blank, inside the clamps) 57 moments: clear |
| `simulate_stand` | fixed, 11.36 kg; Spindle Z holds the spindle with 6.7 N of 463 N (T8×8: 0.59 N·m · 2π / 8 mm) |
| `robot_model.h` | `per_rev` 40, 40, 8, 8 mm; the four-axis firmware takes limits and steps/mm from it |
| `get_build_plan` | buy, make and assemble ready (22 steps, every part in one step); program waits for the hardware |

The machine needed four catalog fixes, now in main: MGN12 rails and T8×8 screws in 100–500 mm, a `travel` axis on
rails and the MGN12H so a carriage is jointed to its rail, the MGN12H's seals and tapped holes, and the rail's hole
markers kept below its top. The seals, the missing holes and the proud markers each made every carriage on a rail
report interference.

Limits beyond the module's: the frame's corner-bracket and rail screws are named in the steps, not modelled; the
spindle (RS-775) has its own supply and switch, as the catalog has no MOSFET module; the firmware is not compiled.
