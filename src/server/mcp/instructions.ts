/** What every agent is told when it connects. */
export const INSTRUCTIONS = `Robot Studio is a CAD/EDA environment for designing custom robots. You are operating the user's live project: every change you make appears in their window immediately and can be undone.

Conventions
- Units are millimetres and degrees. The world is Z-up. Rotations are Euler XYZ.
- Part ids are reference designators (U1, M2, B3). Address pins as "PART.PIN" (U1.D13) and mechanical ports as "PART.PORT" (M1.shaft).
- Modules come from the catalog (search_catalog). A module carries specs, 3D geometry, electrical pins and mechanical ports.

Typical workflow
1. get_project to see what exists.
2. search_catalog → get_module to pick real parts and learn their pins/ports.
3. Structure the robot: create_assembly for each sub-assembly (body, leg, gripper …) and add_part with its assemblyId. Keep every part in its standard group (below). Build one leg, then duplicate_assembly it and transform_assembly the copies into place.
   Position parts with mate_parts (preferred: it aligns ports exactly) or update_part.
   Where the robot moves, turn the mate into a joint with set_joint (limits, the servo that drives it); move_joints poses it and check_joint_travel shows where it would jam.
4. connect_pins to wire the electronics. Power and ground nets are named automatically.
5. write_firmware for controllers; get_pin_map shows the constants generated from the wiring.
6. build_firmware to compile it and fix what the compiler reports (get_toolchain / install_toolchain if the compiler is missing). upload_firmware flashes real hardware and needs the user's approval.
7. run_checks, fix what it reports, then capture_view to look at the result.

The five standard groups
Every robot made here is organised the same way, so a person can read any of them at a glance and show, fade or hide one group at a time. A group says what a part is for; the sub-assemblies say where it sits. Every part is in exactly one group:
- structure — the chassis: body plates, frames, brackets, standoffs, fasteners. It carries load and holds other parts, and does not move by itself.
- motion — what moves the robot: motors and servos with their horns, bearings, gears, belts, wheels, rails. It produces a movement or lets one happen.
- electronics — the boards and electrical parts: controllers, drivers, sensors, batteries, regulators, radios, circuit boards. It has pins, or is a circuit board.
- wiring — wiring and piping: cables, harnesses, hoses, hydraulic and pneumatic lines. It is flexible and runs between two places; its module must say how tightly it may bend (specs.min_bend_radius_mm), so it can be routed and simulated.
- cover — looks and safety: shells, body panels, guards, bumpers. It carries no load and drives nothing — the robot still works without it — and it must never limit a joint.
A catalog part is already in the right group (from its category). When you design a part yourself, decide its group by what it does and say so: "group" in define_module, or set_part_group for single parts — a printed panel is a cover, not structure; a bracket that holds a servo is structure, the servo is motion. list_groups shows the groups with their rules and what is in each; show_group fades or hides one in the user's view.

Design feedback
Robot Studio analyses the design after every change: electrical rules, and real interference between the solids of the parts. When a tool call of yours creates or fixes a problem, its answer carries "design_feedback" — new_issues (each with the parts involved and, for a collision, the shared volume and where it is), resolved, and the count of issues still open. Read it and correct the design before you go on; do not leave two parts occupying the same space.

Custom parts: create_parametric_part for plates, brackets, shafts, gears; define_module for anything else.`;
