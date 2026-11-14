# PCB board appearance — 2026-11-14

Brief 101 clarifies the target: the board itself must read like an Altium PCB design
in 2D and have material/light/shadow depth in 3D. The previous pass improved panels;
this pass changes actual board rendering. The provided detailed white-PCB image was
used as a visual-quality reference. The first two JPEG attachment paths were missing.

The [rendering study](../pcb-rendering-mockup-v4.html) was inspected before renderer
work. Primary reference: [Altium 3D view](https://www.altium.com/documentation/altium-designer/pcb/3d-view).
Existing three.js `RoomEnvironment`/`PMREMGenerator` provides local studio reflections;
no downloaded HDR image, new dependency or external service is required.

## Delivered appearance

- 2D: neutral charcoal board, layer-colored red/blue copper, consistent gold plated
  pads/vias, drill-dark holes, thin non-scaling courtyard/outline marks and readable
  designators. Net highlighting preserves copper-layer meaning. Actual track widths,
  pad sizes/rotations, bores, connection graph and hit/drag behavior remain unchanged.
  Outside-board dimension text follows theme contrast; pale designators have a tiny
  dark stroke so references at the edge remain readable in both themes.
- 3D: outer soldermask faces, warm FR4 cut edges and bore walls, neutral exposed-metal
  pad finish and subtly masked traces. X-ray shows actual copper planes and turns off
  opaque substrate shadow casting. No fabrication finish or qualified stack is invented.
- Local environment reflections, restrained key/fill lighting and soft shadow map.
  The key targets full assembly bounds, including far outlying components. The review
  shadow stage stays below underside parts. Inactive views unmount; idle rendering
  remains `frameloop="demand"`.
- Cached identification overlays derive actual IDs, courtyard corner marks and board
  dimensions; pads/holes are clipped. The UI calls these **Identification overlay**,
  and Model notes distinguish review artwork from fabrication silkscreen. The existing
  `showReferences` setting controls the overlay through UI/MCP.
- Source GLB colors/textures and explicit PBR factors stay authoritative. Missing
  STEP-to-GLB finishes receive restrained matte/plated PBR settings. Uncolored
  envelopes retain their accuracy classification. Only Pi/ESP32 substrate envelopes
  matching all six transformed bounds of a unique declared `material: 'pcb'` primitive
  inherit that primitive's color, accounting for explicit `carrier_gap_mm`; no ID or
  approximate height heuristic decides this. Other modules remain neutral envelopes.

## Performance and geometry

Static CAD face primitives batch by material once per mounted model. The source
buffers/materials/textures are borrowed unchanged; new buffers/materials belong to
the PCB view and are disposed there. Source transforms, bounds and triangle counts
are regression-tested against actual shipped GLBs.

| Actual asset | Source face draws | Batched draws |
| --- | ---: | ---: |
| Adafruit #815 | 2,087 | 18 |
| KiCad 2×20 socket | 1,050 | 2 |
| Samtec 2×20 envelope | 406 | 1 |

Copper remains one merged geometry per layer with two stable material groups for
pads and tracks. Material/opacity changes do not rebuild copper. Review textures are
cached per side; no per-frame typography, physics or geometry reconstruction runs.
No overall FPS or hardware benchmark is claimed.

## Verification

- Full suite: **745 passed, 1 optional skip, 133 files passed** using four workers.
- After the final centered-light, substrate-match and material-name fixes:
  **122 targeted tests passed in 10 files**. These include actual model bounds and
  triangles, transformed and ambiguous substrate matching, source-resource isolation,
  disposal, exact pads/bores, X-ray layer geometry, review marks and shadow-frustum
  coverage for an outlying component at X=1500 mm.
- `npm run typecheck`: passed.
- Production build: passed from `.tools/verification/pcb-render-v4-build`, with copied
  source/config/manifest and its own `out`. Live `out/` was not used for this build.
- `npm run mcp:smoke`: passed on live 7801, 143 tools, unchanged 457-part H1.
- Actual live window was captured without navigating/changing it and inspected:
  rendered Robot workspace and Ready state.

Runtime acceptance used background IAB only and the isolated backend at
`http://127.0.0.1:7892/mcp`, renderer `http://localhost:5173/?port=7892`, disposable
`.tools/web-sandbox/data-uUMfCt`. It opened the current 476-part packaged H1 sample
as its own copy. No owner's mouse/keyboard, workspace navigation or design mutation.

Confirmed in the actual UI:

1. Neutral 2D geometry, common gold pads, layer-colored copper and crisp reference
   text in dark/light; no browser render errors.
2. Drag from inside the unfilled U1 courtyard worked: X=35 → 38.5 mm. Undo restored
   X=35 and all zero open connections; no test displacement remains.
3. 3D source models, mask/FR4/plating, reflections and shadows render in both themes.
   Actual Top and Isometric cameras work. A fresh page after concurrent HMR and
   independent theme toggles confirmed both UI and canvas theme repaint.
4. Component bodies can be hidden to inspect the bare board. X-ray reveals actual
   internal copper without an opaque substrate shadow. Visibility switches remain live.
5. Existing source accuracy remains visible in Properties/Model notes and hover
   descriptions; models containing envelopes are identified as such.

Screenshots: [2D dark](pcb-render-v4-2d-dark.jpg),
[2D light](pcb-render-v4-2d-light.jpg),
[3D dark](pcb-render-v4-3d-dark.jpg),
[3D light](pcb-render-v4-3d-light.jpg),
[live window health](pcb-render-v4-live-health.jpg).

## Limits

The reference photograph has detailed populated component models. Pi/ESP32 and some
other bundled assets still contain only substrate/envelope geometry. This pass improves
rendering of the data present; it does not invent the omitted chips/connectors or claim
photographic parity. Detailed sourced assets remain necessary for that last step.
The green H1 mask remains its actual configured color; the white reference was not
used to silently change manufacturing settings. No manufacturing export or hardware
qualification was added. No source assets or engineering dimensions changed.
