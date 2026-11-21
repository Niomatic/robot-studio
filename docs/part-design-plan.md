# Part design workspace

New Part and Edit open the same editor in a dedicated window. The Parts library stays open, and each New Part opens a local draft that reaches the project on Save. Both modes use the existing Open CASCADE worker, shared project definitions and project history. The editor keeps the Starting shape, material, fabrication and dimension controls already available in Parts.

## Layout and behavior

The feature inspector holds dimensions, placement and a fixed row for Cancel and Accept.
The viewport shows the proposed tool volume and can switch to the boolean result. For an
extrusion, the direction arrow and distance update together. Accept inserts one operation
into the model tree. Cancel takes the designer back to the sketch or the previous model.
Annotations have reserved footer space. The interaction follows the illustrated
[SOLIDWORKS extruded base workflow](https://help.solidworks.com/2024/english/swconntutorial/t_tut_lesson1_extrudingbase.htm).

The illustrated [sketch-mode layout](part-sketch-layout.svg) places drawing on the main
work surface. New sketch opens a named datum plane with a drawing tool active. Finish
sketch selects the closed profile for a solid feature. Picking Extrude first also
starts a sketch and returns directly to the extrusion parameters when it is finished.
Editing an existing profile returns to its owning feature. Cancel preserves the
previous geometry at each entry point.

```text
 Part design / Project                       Undo  Redo      Save
 [Sketch] [Features] [Holes & threads] [Manufacturing]    View tools
 ┌─────────────────┬───────────────────────┬──────────────────────┐
 │ Starting shape  │                       │ Properties           │
 │ History | Group │       Solid view      │ Starting shape       │
 │ 01 Base plate   │                       │ Material             │
 │ 02 Counterbore │                       │ Selected tool        │
 │ 03 Tap M4       │                       │ Manufacturing route  │
 └─────────────────┴───────────────────────┴──────────────────────┘
```

- Blank starts with a sketch profile or solid primitive. Starting shape opens a searchable catalog with categories. A template continues to expose its dimensions. Direct geometry edits switch a template to feature editing and preserve its manufacturing data.
- Sketches define planar profiles for extrusion, cutting and turning. Hole options distinguish straight, counterbore, countersink and metric tap. A tap carries its designation and manufacturing dimensions in the model and in drawing data.
- History shows actual reconstruction order. Group view collects operations by purpose using the same feature indices. Choosing a group never reorders the model.
- A tree selection colors its surviving faces on the model. A face or bore rim reveals the corresponding operation and its properties, including inside a sub-body. On a shared face the hit position chooses the initial operation and the other contributors remain available. Dashed source edges locate buried or merged geometry.
- Manufacturing stores material, stock and ordered operations on the same part. A laser-only profile offers constant-thickness profiles and through cuts in one plane. A route can include other operations, for example laser cutting followed by bending. The Parts library lists the same definition in each relevant process.
- Flat laser exports require a planar sheet profile. A folded solid needs an actual flat pattern with bend allowance for fabrication. Recording a bend in the route describes the shop operation and leaves the transition to folded/flattened CAD geometry explicit.
- The Bent flange starter provides an exact single 90° bend with adjustable sheet width, flange lengths, thickness and inside radius. General bending of an existing sketch and flat-pattern generation remain separate CAD work.
- Assembly creation and design are a separate follow-up. Existing Parts assembly browsing and editing entry points remain available.

## Delegation and acceptance

### Designer walkthrough

Double-clicking a made part in the assembly opens its information panel. Place **Edit
part** above the fabrication information so the designer can open its shared definition
without searching the Parts catalog.

| Moment | Interaction |
| --- | --- |
| Finish a closed sketch | Show the applicable solid operations together, with a way back to the sketch. |
| Place a precise sketch point | Accept coordinates or dimensions while the profile is open. Keep the selected vertex in sync between the canvas and inspector. |
| Round or bevel one edge | From the feature properties, pick a highlighted edge on the solid as it existed before that operation. Keep the existing all-edge and numeric selection rules available. |

Verify a drawn profile, a picked finishing edge and the assembly-to-design action in
an isolated window. Reopen saved geometry and compare the result with the chosen dimensions.

| Work | Owner and files | Completion check |
| --- | --- | --- |
| Shared editor and window | Integrator. `core/windows.ts`, window service and composition, `DesignWindow`, editor layout and Parts entry points | New and Edit render the same panels and tools. Save a blank-start or template part, reopen it and edit it. The draft creates no project data before Save. |
| Starting shape | Template work. `core/templates.ts`, `TemplateForm`, new picker and supporting styles | Search by name or keyword, switch category, select a template or blank and check its dimensions and exact preview. |
| Profiles and holes | CAD work. Core solid model, server kernel and MCP solid tools, `FeatureEditor`, `sketch/SketchCanvas`, catalog and tree | Exact straight, counterbore and countersink solids. Tap designation, valid bore and drawing data. Grouped view retains feature order. |
| Manufacturing routes | Process work. Existing making logic, manufacturing editor, Parts category matching and guarded persistence | Save and reload laser → bend as one ordered route, filter it by both processes, and retain stock and parameters on an existing design. |

Run TypeScript and scoped kernel, persistence and window tests. Open New and Edit in a disposable project and check the same editor, live preview, save, feature groups and process filtering. Verify on a background browser without taking over the owner's window.

For the drawing workflow, open New sketch and draw a rectangle with the pointer. Set
it to 40 × 30 mm, finish the sketch, extrude it 6 mm and cut a 6 mm diameter circle
through its centre. Open the first sketch in the tree, change its width and cancel.
Reopen it and verify 40 mm, then change the width to 44 mm and save. Reopening from
Parts must retain both features and a measured volume of about 7,750.35 mm³.

## References

### Hole and thread tools

The SOLIDWORKS [illustrated Hole Wizard example, page 8](https://blog-assets.solidworks.com/uploads/sites/3/solidworks_tutorial03_magneticblock_english_08_lr.pdf#page=8)
shows the specification panel next to the highlighted positions. Its
[Positions help](https://help.solidworks.com/2026/english/SolidWorks/sldworks/HIDD_DVE_HW_INSERT_HOLE.htm?id=23.6.25.4.2)
and [Stud Wizard](https://help.solidworks.com/2024/English/SolidWorks/sldworks/r_stud_wizard_pm.htm)
inform the two workflows. Robot Studio keeps its existing feature tree and central
model. The contextual panel shows one illustrated section, the fastener size, and
only the inputs that affect that operation.

```text
 Holes & threads       Hole Wizard   •   Tap thread   •   External thread
 ┌──────────────┬────────────────────────┬─────────────────────────────┐
 │ Model tree   │                        │ Specification  |  Positions │
 │ Plate        │       ◎        ◎       │ Clearance / Seat / Tap      │
 │   Extrude    │     selected faces     │ Fastener size, fit, depth  │
 │              │                        │ Section and derived sizes  │
 │              │                        │ Apply              Cancel  │
 └──────────────┴────────────────────────┴─────────────────────────────┘
```

Multiple hole locations share a single editable specification. Numeric placement and
face picking work on the current draft. Applying the wizard validates the proposed
solid before adding the feature. For a die operation, a cylindrical shaft supplies
the end centre, inward axis and available length. The user can choose a lightweight
thread representation or request helical geometry for the part.

### Direct dimensions and drilling

In the viewport, select the feature, choose its edit action, then drag a dimension
handle. The ruler follows the drag. Snap can follow the view scale or hold a fixed
millimetre increment across sketches, primitives and machining. A box measures from
the opposite face. An extrusion measures from its sketch or selected start face.
On a sketch-driven feature, Edit profile in 3D exposes the rectangle sides, circle
radius or polygon and spline points on the sketch plane. Rotation and revolution
use a circular handle with its own degree increment.
For a tapped hole, pick the entry face, choose a metric thread, set the drill and
thread depths, inspect the cut, then Accept. Cancel returns to the accepted part.
The interaction references are the [Instant3D rulers](https://help.solidworks.com/2025/English/SolidWorks/Sldworks/c_instant3d_rulers.htm)
and [Hole Wizard positions](https://help.solidworks.com/2025/English/SolidWorks/sldworks/HIDD_DVE_HW_INSERT_HOLE.htm).

### Layout and manufacturing references

- Tool groups, viewport and feature tree arrangement. [SOLIDWORKS screen layout](https://help.solidworks.com/2025/english/SolidWorks/acadhelp/c_Screen_Layout.htm)
- Ordered history and contextual properties. [SOLIDWORKS Manager Pane](https://help.solidworks.com/2025/english/SolidWorks/sldworks/c_management_panel.htm)
- Hole profiles and placement. [SOLIDWORKS Hole Wizard](https://help.solidworks.com/2026/english/SolidWorks/sldworks/c_Hole_Wizard_Overview.htm)
- Nominal and tap-drill representations with thread callouts. [SOLIDWORKS Hole Wizard properties](https://help.solidworks.com/2026/english/SolidWorks/Sldworks/r_HIDD_DVE_HW_HOLE_SPEC.htm)
- Bend allowances and flat sheet dimensions. [SOLIDWORKS Edit Bends](https://help.solidworks.com/2025/english/SolidWorks/sldworks/t_Edit_Bends.htm)
