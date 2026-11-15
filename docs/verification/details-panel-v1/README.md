# The Details panel (brief 129) — 2026-11-15

What was looked at, in an isolated web sandbox (own server and data folder, the hexapod sample), with
pointer and key events sent from the page. Not looked at in the owner's Electron window, and not with a
real mouse.

## Robot and Motion

| Picture | What it shows |
| --- | --- |
| `robot-dark-overview.jpg`, `robot-light-overview.jpg` | The Robot place at 1600 × 1000 with the top cover selected and its Details open: the panel lies over the right of the view and ends above the dock; the robot stands where it stood. |
| `motion-dark-overview.jpg` | The same in Motion: the panel inside the stage, above the dock and the motion bar. |
| `material-tab-top.jpg`, `material-tab-accuracy.jpg` | Material: process and material as cards, the three tiles, the fill, the tolerance class, a fit with its limits, the maker's note. |
| `joint-dial.png` | A servo that hangs on a joint: the dial at 20°, its travel, what drives it, the slider. |
| `wiring-tab.png` | The ESP32's Wiring tab (five tabs fit): the pins as a strip in their nets' colours, what it is wired to. |
| `right-click-menu.jpg` | The right-click menu of a part, opened on its row of the outline. |
| `several-parts.png`, `sub-assembly.jpg` | Several parts selected; a sub-assembly. |

Checked by reading the page (not only the pictures):

- a click on a part selects it and opens nothing; the dock gains Details (and Delete);
- Details in the dock, D, a double-click in the 3D view and "Details" in the right-click menu open the panel;
- going from a part to a wire, to a sub-assembly, to several parts keeps the panel open on the new thing;
- a click on nothing clears the selection and the panel; the next click on a part opens nothing;
- Escape closes the panel first and clears the selection second;
- a right-click on a part in the 3D view selects it and opens its menu; on nothing it opens the view's menu and keeps the selection;
- a face picked with Pick faces is told in a card above the dock ("Flat face · 17079 mm² · facing up (+Z)").

## Schematic and PCB (the second part, after the owner's word)

| Picture | What it shows |
| --- | --- |
| `schematic-dark-part.jpg` | A board's sheet with the ESP32 selected and its Details open: the panel beside the stage, above the sheet's dock, which now has Details. |
| `schematic-light-wiring.jpg` | The same sheet in the light theme, the Pi's Wiring tab. |
| `pcb-dark-properties.jpg` | The PCB with Properties asked for from the canvas tools: a panel over the canvas; the canvas keeps its size. |

Checked by reading the page:

- a click on a symbol selects it and the sheet's transform stays exactly as it was (it used to re-centre and zoom on the selection); no card; the dock gains Details;
- Details in the dock, D, a double-click on a symbol and "Details" / "Wiring" in its right-click menu open the panel, and the sheet still does not move;
- a click on another symbol or on a wire takes the open panel to it; a net shows "Connection · Power", its 3 pins on 3 parts, "routed automatically";
- a net's right-click menu starts with Details;
- in the System Overview a net picked in Connections adds Details to that view's tools, and the panel starts under them;
- the Parts place shows no card; back in Robot the panel that was open is still on the same part, and Escape closes it, then clears the selection;
- in the PCB a click on a footprint selects it, opens nothing and leaves the editor's box as it was (245,100 → 1600,966); "Properties" among the canvas tools opens the panel over the canvas (position absolute, the editor's box unchanged) and both toggles show it; closing it there keeps the selection; a right-click on another footprint selects it and its menu's "Properties" opens for it.
