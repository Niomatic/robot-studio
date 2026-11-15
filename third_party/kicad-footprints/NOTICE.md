# KiCad footprint subset

The land patterns of the standard board components in `library/electrical/footprints/`
are converted from **KiCad Library Team** data: the official KiCad footprint libraries
[kicad-footprints](https://gitlab.com/kicad/libraries/kicad-footprints), as installed with
KiCad 10.0.8 — `Resistor_SMD`, `Resistor_THT`, `Capacitor_SMD`, `Capacitor_Tantalum_SMD`,
`Capacitor_THT`, `Inductor_SMD` and `Inductor_THT`; 61 footprints, each named by the
package that uses it in `library/electrical/families/`.

The converted subset is provided under **CC-BY-SA-4.0 with the KiCad libraries
exception**, as described in the retained [LICENSE.md](LICENSE.md) and the
[official library licence](https://www.kicad.org/libraries/license/). Retain this notice
and the licence when distributing the subset.

Modifications (`scripts/library/import-kicad-footprints.mjs`): only pads, courtyard,
silkscreen and the extent of the fabrication outline are kept, as JSON; coordinates are
+Y up; the origin is moved to the middle of the two pads (KiCad puts a through-hole
footprint's origin on pad 1 — each footprint records where ours lies in KiCad's frame);
circles and arcs of the silkscreen and courtyard become outlines of short strokes; texts,
the fabrication drawing and the 3D model are not copied (the model is recorded by name).
Each footprint carries the SHA-256 of the `.kicad_mod` file it was converted from.

Component ratings and body dimensions are separately sourced facts, from the
manufacturers' datasheets named in `library/README.md` and in the family files.
