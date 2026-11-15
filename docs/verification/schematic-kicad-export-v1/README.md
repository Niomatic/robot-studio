# The KiCad schematic export carries the sheet's drawing — 2026-11-15

Step 1 and part of step 2 of `docs/schematic-core-audit.md`, section 3. Checked on KiCad 10.0.8 (`.tools/kicad`).

- `h1-control-and-vision-pdf.png`: page 2 of `system-schematic/robot.pdf`. KiCad plotted it with
  `--draw-hop-over` in the H1 fabrication package (`h1-native-acceptance.test.ts`). It shows IMU_INT
  and PI_TO_ESP as wires, each named by one label at a corner of its wires, with a hop where they
  cross, and the pictures of U1 (ESP32 DevKit) and U2 (Pi Zero 2 W) in their symbols' bands.
- H1 from its package, before and after the change (`kicad-cli sch erc`, `sch export netlist`):
  ERC 0 violations both times; the same 108 native nets with the same pins. Page 1 went from 19
  global labels to 17 and gained 10 wires and 2 images. `drawing-native.test.ts` asserts all of this.
- KiCad 10.0.8 reads PNG, JPEG and WebP image data and saves the bytes unchanged. It sizes a picture
  by the resolution the file states: a 72 dpi PNG came out 4.2 times larger than the same picture
  with no stated resolution, which KiCad draws at 300 ppi. The export removes the stated resolution
  (`sheetPictures.ts`), and the second native test checks the size KiCad draws.
- Hop-over sizes in `kicad-cli sch export svg --draw-hop-over`: choice 1 gives a 0.26 mm radius,
  2 gives 0.61 mm, 3 gives 0.91 mm and 4 gives 1.37 mm. The sheet's own hop is 0.64 mm, so the
  project uses 2.
