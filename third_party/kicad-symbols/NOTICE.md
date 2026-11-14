# KiCad symbol subset

The resistor, capacitor, polarized capacitor, generic connector, motor and battery
graphics in `src/core/symbols.ts` and `src/core/deviceSymbols.ts` are adapted from
**KiCad Library Team** data:

- `Device:R`, `Device:C`, `Device:C_Polarized` from
  [Device.kicad_sym](https://gitlab.com/kicad/libraries/kicad-symbols/-/blob/master/Device.kicad_sym).
- `Connector_Generic:Conn_01x02`, `Connector_Generic:Conn_01x03` from
  [Connector_Generic.kicad_sym](https://gitlab.com/kicad/libraries/kicad-symbols/-/blob/master/Connector_Generic.kicad_sym).
- `Motor:Motor_DC` circle/M glyph from
  [Motor.kicad_sym](https://gitlab.com/kicad/libraries/kicad-symbols/-/blob/master/Motor.kicad_sym).
  The glyph is reused for actuator variants; captions and actual external ports
  distinguish servos, steppers, BLDC and encoder motors. This does not copy a
  library connector's physical pin numbering or invent internal winding topology.
- `Device:Battery` long/short plate convention from
  [Device.kicad_sym](https://gitlab.com/kicad/libraries/kicad-symbols/-/blob/master/Device.kicad_sym).

The extracted vector subset is provided under **CC-BY-SA-4.0 with the KiCad
libraries exception**, as described in the retained [LICENSE.md](LICENSE.md) and
the [official library licence](https://www.kicad.org/libraries/license/).
Retain this notice and the licence when distributing the library subset.

Modifications: selected geometry was scaled and simplified. R/C bodies are vertical,
with actual pin 1 at the top and pin 2 at the bottom. Motor M/circle and battery
plates are compact variants; independent PWM/step glyph marks were added. Device
terminal banks preserve all actual module IDs, and a battery's positive electrical
terminal is connected to its long plate. Labels are supplied by Robot Studio.
Installed KiCad 10.0 source-file SHA-256 fingerprints:

- Device: `beff265799f83e87b41fde2d56a384e48c191e66bfbb3b06e404501cfd3fc149`
- Connector_Generic: `1ae3b346fe1c4e874fecb72abc7df4e94a253780db183439dbfefc4e2ff3a0be`
- Motor: `d28e1abade74d4109f316c58db1a5cbac63abd48681a0c66766820f63739dea3`

Attribution, upstream URLs and modification notes are retained in both core files.
Native KiCad exports preserve symbol provenance in hidden symbol properties.

Standard passive part ratings and dimensions are separately sourced facts, with
manufacturer datasheets linked in their catalog entries. Generic battery catalog
ratings are existing nominal examples, not verified purchasable pack specifications.
Body illustrations and formed
lead shapes are approximate; they are not manufacturer STEP models or certified
PCB footprints.
