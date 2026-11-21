# P1 rover proof brief

1. Start a new Robot Studio project and make all design changes through MCP.
2. Build a two-wheel rover with a third, passive point of support.
3. Use the catalogue's 6 V N20 gear motors and matching 43 mm wheels.
4. Use the catalogue's 12 mm ball caster behind the drive axle.
5. Make a simple PETG chassis as a solid with mechanical mounting ports.
6. Mate the wheels to the motor shafts so each wheel can turn freely.
7. Keep both tyres and the caster on the same nominal ground plane.
8. Declare the differential drive base and save the design as a project archive.
9. Reopen that archive and check straight and turning speed commands in MuJoCo.
10. Keep the design to the six parts needed for the MCP and simulation proof.

## Verification

`src/server/rover.e2e.test.ts` runs the brief on a private local MCP server. The catalogue supplies the motor, wheel diameter and caster dimensions. The test measures both tyres and the caster at the same nominal ground height, then reopens the archived project before driving it.

Measured in MuJoCo on 2026-11-21, after two simulated seconds for each command:

| Forward command | Yaw command | Forward travel | Left travel | Heading change |
| --- | --- | --- | --- | --- |
| 0.1 m/s | 0 rad/s | 178 mm | 0 mm | 0° |
| 0.08 m/s | 0.5 rad/s | 122 mm | 42 mm | 27.5° |

The rover stayed upright in both runs. Physical assembly and drive performance remain unverified.

## Follow-up

- Expose the existing port ID character constraint in `create_solid_part`'s MCP input schema. The initial chassis request used a hyphenated port ID that passed schema validation and was rejected only after the CAD kernel prepared the solid. The fixture uses underscore-separated IDs.
