# Bundled PCB model assets

`manifest.json` is an allowlist of content-pinned STEP files and their GLB previews.
Native KiCad exports copy the same STEP bytes, notices, source and accuracy metadata
into the portable project. Renderer previews are lazy Vite imports, so they also work
from the packaged desktop's `file:` page without filesystem fetches.

Asset coordinates are millimetres, right-handed, Z up. `footprint.models[].offset`
and `.rotation` place each asset in the module's local frame; rotation is canonical
XYZ Euler degrees. The authentic Adafruit815 STEP retains its original vendor datum:
its board centre is `[29.21,6.223]`, so its module offset includes
`[-29.21,-6.223,seatingGap]`. Original dimensioned body models use board-centred XY
and board-underside Z0. Samtec assets use contact1 at XY0, contacts advancing along
negativeY and a second column at positiveX2.54; housing underside is Z0.

GLB previews use standard metre/Y-up coordinates. Live rendering converts them once
with Rx90° and scale1000. The component-only KiCad preview conversion removes its
temporary host-board seating translation. Independent tests parse the final GLB,
compare it with measured STEP bounds and exercise actual native top/bottom exports
at multiple placement/model rotations. KiCad's model rotation and visual surface
lift require an adapter; the canonical source metadata is never altered.

Accuracy is per asset, not inferred from a convincing picture:

- `vendor`: authentic MIT-licensed Adafruit815revC assembly, including actual
  components. It does not include the user-installed underside six-pin header.
- `library`: nominal KiCad library geometry under CC-BY-SA4.0 with its design
  exception. Nominal connectors are not relabelled as exact Samtec products; the
  DIN0207 resistor body is nominal6.3mm versus the selected Vishay maximum6.5mm.
- `dimensioned-envelope`: original geometry from cited factual dimensions and
  reproducible recipes in `dimensioned-sources.json`. Samtec housing/contact
  envelopes omit spring details. ESP/Pi substrate thickness is nominal and their
  complete component height is unavailable. MPU uses its conservative4.6mm overall
  profile. Pololu reserves its sourced maximum top/underside profile everywhere,
  without invented chip positions. Its unlicensed vendor STEP is not distributed.

The UI and native package retain these limits. Neither a model nor a clean DRC
certifies connector insertion, whole-assembly clearance, thermal/current capacity
or a tested robot. Consult the accompanying notices and manufacturer sources.
