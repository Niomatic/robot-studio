## 5. UI standards ("modern UI")

### 5b. The window as built (briefs 31, 35–41) — what every screen must keep

The mock-ups are `docs/ui-mockup.html` (the first redesign) and `docs/ui-mockup-v2.html`
(the second, section 5c). The window answers three questions at all times:
**where am I in the robot, what can I do here, is anything wrong.**

- **A bar across the top, the place under it, panels floating over the place.** The bar
  holds the project, the places and the pills; the place fills everything below; the
  outline (Robot only), the details of what is selected — when they are asked for — and
  what the pills open float over it. No status strip, no panel that is always open on the
  right. The 3D view keeps the robot in the middle of what the outline leaves free
  (`ViewOffset`); a panel that comes and goes never moves the picture (brief 129).
- **Dark and light** (brief 35): every colour is a token defined once per theme in
  `tokens.css`; the 3D scene's colours are in `three/theme.ts` and Monaco's theme is
  built from the tokens. The theme is part of the window state (`UiState.theme`): the
  server remembers it across restarts and an agent sets it with `set_ui_state`.
  **A colour written in a component or a style sheet instead of a token breaks one of
  the two themes.**
- **The robot's outline leads, and the groups lead it** (briefs 48, 52). In Robot the
  left panel is the robot as its **five standard groups**: icon, name, count and an
  eye each (shown → see-through → hidden; "Show all" appears only while one is not
  shown). A group opens onto its sub-assemblies and parts; everything starts folded,
  the selection is unfolded to, and the fasteners of each level are one line. A
  sub-assembly is listed under every group it has parts of, with the count of those.
  **Wires** is the exception (brief 58): a plain list of the wires, no sub-assemblies; **Electronics** and **Covers** are plain lists too (brief 194) — a battery or a cover is looked for by what it is, not by where it is mounted. A piece of hardware has the icon of its kind before its name (brief 193): one kind per part, the kind its schematic avatar is drawn as.
  The groups' colours are the `--group-*` tokens.
- **Adding is one dialog** (brief 53). The one button under the outline, "Add" (A),
  opens "Add to the robot", which says in words what can be added: a **Part** (the
  catalogue, narrowed by group and searched, with a 3D look at the part picked and
  where it goes), a **Sub-assembly** (what one is, its name, where it sits) or a
  **New design** (leads to the Parts place). Nothing replaces the outline and no card
  opens on the right while adding. A new thing that can be added is a new kind in
  `features/add/AddDialog.tsx`, not a new button beside "Add".
- **A library opens inside the Add dialog, and a picked part has its drawing** (brief 149). The left
  column of Add → Part ends with "Libraries": each library in effect with its count; a click opens it in
  the middle column — what it is, then its groups (a kind of bearing, a family of fasteners with its
  standard and sizes, a kind of board component), one folded open at a time onto its parts; the search
  then looks through that library. "Manage…" is the way to the Libraries dialog, and "Look through"
  there the way back. The picture of the picked part carries one switch at its top right, only where a
  drawing can be made from the part's data: "Drawing" (a standard board component: "Footprint") and
  "3D" — two choices, one button (brief 135), raised while the drawing shows (brief 142). The picture
  keeps its size in both, and the choice stays from part to part. A new kind of library content gets its
  groups in `core/library/browse.ts`; nothing in the window knows the kind.
- **Nine places, each with its name beside its icon, always** (brief 39) — Robot,
  Motion, Schematic, PCB, Code, AI (brief 220: the robot's models, apart from code), Parts, Project (brief 93: the project as its files, with a
  preview of each) and Build last (brief 94; its five steps: brief 174). Controls is not one of them (brief 78): it is a
  mode of the Robot place, entered and left with the Controls button of the Robot dock;
  as a workspace it is still called `controls`, so the server and the agents can ask for it. When the brand, the places and
  the pills do not fit side by side, with 16 px to spare on each side of the places, the places take a row of their own
  rather than losing a name or running into anything — measured, not a breakpoint (`shell/barRows.ts`): the project's
  name and what the pills say count as much as the window's width. The bar keeps the rows it took until the window is
  resized, so a pill that grows does not move the place under it up and down; anything in the bar that changes by itself
  sits inside the brand or the pills, where it is measured. The two electrical places carry their real names
  (brief 40): they were "Wiring" and "Board" until 2026-11-14, and older notes in this
  file still call them that. The tooltip says what a place is for. A new place is one
  entry in `app/workspaces.ts`.
- **Build is the order the robot is built in** (briefs 94–99, 174, 214): on the left five steps —
  Buy, Make, Program, Assemble, Apps & tools — joined by a rail, each with its state in a
  few words and a dot (green ready, amber to do), and in each header, on its title's line, **a few of its things as
  small pictures** in overlapping circles — what is bought, what is made and the boards, the controllers, the
  sub-assemblies drawn built, the apps —, at most seven and then three dots; a circle grows under the pointer and leads to
  its place in the sheet (brief 216). Under the step shown, **its sections as a tree** — the sections of its sheet, each
  with what is inside it (a shop's materials, a board's controllers, the assembly's steps) — a click going there, a chevron
  folding a section. Or the same as the files of the build folder ("Steps" / "Files"); under them where the build goes and "Export
  all". On the right the sheet of one step: "Step n of 5", what it is, one sentence on where
  it stands, its export, and its content in titled sections — a shop, a board, a kind of app —
  each with its icon, a line of what it is and a count. Nothing is selected here, so no part
  card opens. A new thing a build needs is a section of the step it belongs to, or a phase of
  a board — never a sixth step without the owner asking.
- **Make says what to do next, then is told shop by shop** (briefs 174, 203). At the top a card names the one thing to do
  now and its button — the only primary button of the sheet —, over the path of the step: Described, Machines, Boards (when the
  robot has a circuit board: each ready to order — brief 214), Sliced, Files, each done, now or to come. Then a section for each machine — 3D printing, laser cutting, CNC milling, CNC turning, sheet metal
  — headed by a drawing of the machine, with its parts by material. **A part is one row**: its picture, name and how many,
  designators and size, its route as icons joined by arrows (the step that gives the shape in the accent), mass each, one mark
  of where it stands (too large, sliced with its time, out of date, not sliced, fits), **Export ▾** — the formats with what each
  is for, and the G-code once it is sliced — and a chevron. A click on the row opens it: how it is made step by step, its
  specification (material, size, mass, how exact, threads, fits), and making it on the machine. No badges on the row beyond its
  mark: what a part is, is in what it opens onto. Under the parts, folded, the design rules of that shop; after the shops, "After
  the machines": the bench work by kind of work, each with its icon, its parts with their pictures and the tools it takes. What
  the parts leave unsaid is a block under the card, each line leading to its part.
- **A part in a list is known by its picture** (brief 203, `ui/PartThumb`): the project's own picture of it where it has one,
  a standard component's drawn picture, else the part drawn in 3D — small (34 px in Buy, 46 in Make), so a row stays a row.
- **Every section head of Build is a folder** (brief 205, `features/build/SectionFolder`): a yellow folder with the section's
  picture on a label on its front — Buy's groups, Make's shops and bench work, each circuit board, Assemble's steps and kits,
  Apps' places they run —, its name and a line under it, and on the right how much it holds. Nothing under a head looks like a
  folder: a machine row, a part, a controller keep their own plain pictures. A new section of a Build sheet uses `SectionHead`.
- **A board is made in a window of its own** (briefs 174, 214). In Make, after the shops, "Circuit boards": each board one
  card — its picture, size, layers, what is soldered on — with its three phases, Order, Assemble, Test, each marked done or to
  do, Export ▾ and Open. Open is a window of its own ("board:PCB1"): the board's head, the app's tabs for the three phases, the
  sentence of the phase under them. **Assemble** is the guide of what goes where: the board drawn on the left, each side as it is
  looked at, pad 1 ringed; on the right its parts in the order they are soldered — surface-mount, through-hole, the modules on
  their headers —, each with its picture, a box to tick (kept on this computer) and its side. Pointing at a line lights where its
  parts go; pointing at a part lights its line; a click keeps it lit. Its controllers are programmed in the next step, not here.
- **Assembly is one step at a time** (briefs 174, 214): on the left the written steps as a numbered rail (those before the one
  shown ticked), on the right the step itself — a picture of its parts where they stand, in colour with blue edges, where they go
  faded round them —, its title, the sub-assembly (a button that opens it by itself), the text, the tools, "What goes in" and
  "Held by" as tiles with each part's picture (a click opens the part by itself), and Previous, Show in the robot, Next. Then the
  kits by stage, each a card with the stage drawn built that opens onto its kit. While nobody has written steps the sheet says
  so, and shows the kits.
- **A shop's machine stands under its head** (briefs 174, 203): in Make, each shop's machine and its slicing are one card.
  Its first row: the machine's picture, "Made on" and its name — a select when the workshop has several —, what it holds, and
  a chip each for whether every part fits (or how many are too large, or only upright) and for each material's calibration
  (measured green, estimated in the agent's teal, "Calibrate PETG" leading to the gauge); under it one line for each thing that
  is wrong — a part that does not fit (red), one that fits only standing on a smaller face (amber), a material the machine is not
  set up for. Without a machine the row says what adding one gives, with "Add a 3D printer" (the dialog opens on adding that
  kind). The **Workshop** is one dialog — a row above the build folder opens it, showing the machines' pictures —: on the left
  your machines as picture tiles and "Add a machine" as four picture cards (what each makes in a line); on the right a head with
  the machine's picture, name, size and marks (calibrated, slicer profiles, linked, materials), then its tabs — Machine
  (the form, an icon on each field), for a printer Calibration (the gauge drawn to scale, how it is printed and measured, a field
  beside every size with how far off it is, the sentence for the slicer), **Materials** for every machine (brief 208: a chip for
  each material and sheet it has a setting for, a dashed one for each it is set up for without one; the setting's fields as its
  kind holds them, Tested or Estimated, the setting in a line), and for a printer Slicer. An estimate wears the agent's teal, a measurement green. A
  hint in an empty field is an example, never a value.
- **A printed part is sliced and sent from Make** (briefs 174, 183, 203): under the printer's row a second row says which slicer
  and profiles its parts are sliced with, a meter of how many are sliced and what they take together (time for every piece,
  filament), with one button, "Slice all" — or that the slicer is missing, and the way there. A printer that names no profiles of its
  maker is sliced all the same and the bar says so ("a generic profile made from its own numbers"), with the way to its maker's
  profiles; a part sliced so wears the tag "generic profile" (brief 185). A printed part's
  row shows its print time as its mark; opened, its print settings with its print step (the face on the bed first), Slice or
  Slice again, and what its slice says: time and filament each and for all pieces, "out of date" once the part or the printer's setup
  changed, Show the G-code, and — where the printer has a link — Send, and Send and print. A printer of the Workshop has three
  tabs: Machine, Calibration, **Slicer** — install PrusaSlicer (saying what is downloaded), or choose maker, model and nozzle, the
  printer profile (with the bed PrusaSlicer states, amber when it differs from the machine), the print profile, a filament profile
  for each material (searched by typing), what each calibration comes to, and how files reach the printer with its key —
  with "Look for printers on this network", which lists the ones that answer; a click takes one as the link. The Slicer tab opens with a switch of the slicers in effect — PrusaSlicer, and those the added add-ons bring (brief 202) — raised on the one shown and marked "in use" on the one the printer's profiles are of; under it, a slicer that would come with an add-on which is not added is offered with one button ("Add OrcaSlicer": nothing is downloaded), and a printer whose profiles are of such a slicer says so; a slicer whose program is not installed offers to be, saying what that downloads; saving profiles under another slicer changes which one slices the printer. A part sliced by OrcaSlicer wears the plate its file is for ("for a Textured PEI Plate"). Nothing
  the slicer offers is typed from memory: every list is PrusaSlicer's own answer.
- **A made part's drawing is its own window** (brief 212). "Drawing" — in Build → Make on a part, in the Details' Build tab, in the
  part's making — opens the drawing in a window of its own: a row of tools over the sheet (Select, Dimension, Angle; Note, Leader
  note, Centre mark; Line, Rectangle, Circle — keys S D A N E M L R C), the sheet as it will be printed, a panel on the right that is
  the sheet's setup while nothing is picked (paper, scale, projection, holes on the views or in a table, which views, who drew it,
  every dimension the drawing gave itself with an eye) and what is picked once something is (a dimension's measured value, its
  tolerance or fit, a prefix, a text in its place, reference; a note's text and size; Put back, Hide, Remove), and a status line that
  says what the tool does and where the pointer is on which view. A tool snaps to the ends, middles, centres and quarter points of
  what the view shows and measures there — nothing is typed as a size. Anything is dragged where it reads best: a dimension's line, a
  call-out, an ordinate set, a note, a view (in line with the main view). Moving one of the drawing's own leaves the others where
  they are. Print (Ctrl+P) prints at the real size; Export saves PDF, DXF or SVG. Undo is the drawing's own.
- **A sliced part is simulated** (brief 211). Simulate — beside "Slice again", and an icon on the part's row — opens its G-code
  played as the printer will run it, over any place: the bed (or a mill's stock), the beads in the colours of what the slicer named
  them, the nozzle (or the cutter) where the clock has it; over the picture what the machine is doing and the lines of G-code it is
  on; along its right edge the layers; under it Play, the time to drag and how fast; beside it the time, the filament, the layers
  and the size, each feature with its share of the time (a click hides it), what is shown, and what to know before it runs.
  "Simulate a G-code file…" in Make's head (the desktop app) opens a program of the person's own: a printer's, a mill's, a router's,
  a laser's. Space plays, ↑ ↓ go a layer, ← → a move, Home and End to either end, F fits.
- **What an add-on brings looks like the app's own** (briefs 200, 202). Settings → **Add-ons** (under the line, after Libraries):
  what is **added** to the running app — name, version, what it brings, "Official · part of Robot Studio" or where it came from,
  Remove — and what each source offers, each with one button: **Add** for an official add-on (its code is in the app's folder
  already; nothing is downloaded), Install for one of an address; a line says that an add-on is a program. A slicer an add-on
  brings stands in the Slicer tab's switch beside PrusaSlicer, drawn from what its manifest declares. A kind of printer link an add-on brings stands in the
  same select as the app's own, and its fields are drawn from what its manifest declares: a line of text, or a short list as
  four boxes to a row. Where a printer's link is being chosen, the add-ons that would bring more kinds are named with a button
  each — installed when needed, not before. A link whose add-on is not installed says so and offers nothing to send. The bed
  plate of a printer is one select in its Slicer tab, under OrcaSlicer's printer profile, "Not said" first.
- **The last step is Apps & tools** (briefs 133, 174): the project's extensions as **apps**,
  under where they run — On this computer, Server and web, Phone and tablet — a card each with
  its picture or icon on a tile of its colour, its title, what it is for ("For U1 · Gait
  controller"), a sentence of what it does, a button for each thing it does (the first the
  main one; a hammer on one that builds, a rocket on one that deploys), and where its files
  are; the "⋯" and the right-click menu hold "Show its folder" and "Remove from the project".
  What a program prints appears under the cards, with Stop and a line to type into it. The
  first press of an app of a project asks, naming exactly what would start. An extension made
  for a board is also named with that controller in its board's Program phase ("Made for this
  board"), and leads here. Agents add extensions; the window runs and removes them.
- **Project shows what a file means** (brief 109): on the left the package as folders and
  files; on the right the picked file's **Overview** — never its text first — and, on
  request, its **Source** in VS Code's editor (Monaco): a controller's source file is edited
  there as in Code, every other file is read only. An overview is a page of a few numbers,
  then blocks of rows or cards, and links to the files and places it touches. A new kind of
  file gets its view in `features/project/views/overviewOf.tsx`; one without a view is shown
  as its source.
- **Code is a JetBrains-style IDE** (brief 116; plan and mock-up `docs/code-ide-plan.md`,
  `docs/code-ide-mockup.html`): one main toolbar (the controller as the run widget, Build,
  Upload, Serial monitor, Search, Keymap); tool windows on stripes at the edges, each with
  its name under its icon — Project, Structure, Bookmarks on the left; Problems, Find, Build,
  Serial at the foot; Robot and Agent on the right — one open per side, each closed again by
  its key or button; editor tabs over one Monaco editor; breadcrumbs under it; a status line
  of fixed widths. JetBrains' default Windows keymap is the one table `features/code/model/
  keymap.ts`: a key that edits is bound in Monaco, a key of the place is taken before the
  editor sees it; Double Shift is Search Everywhere. The window's Ctrl+D / Ctrl+Y never act
  on parts here. Lines an agent changed are marked teal, the person's own blue; the Agent
  window lists what agents changed with its diff and can put it back.
  **No panel opens across the editor** (the owner, 2026-11-15): what JetBrains shows in a
  popup is a popup of a fixed size beside the cursor here — Ctrl+Click on a declaration and
  Show Usages (Ctrl+Alt+F7) list the uses (600 px), Quick Definition (Ctrl+Shift+I) shows the
  declaration in a small read-only editor (680 px), the right-click menu (the app's
  `ui/ContextMenu`, brief 123) is JetBrains' few entries with their keys, F2 / F8 move the caret to the next problem and say it in a hover.
  Monaco's peek views (zone widgets as wide as the editor) are never reached:
  `editor/navigation.ts` turns off every way into them.
  **The toolbar follows the open file** (brief 126): a sketch has Build, Upload and the serial
  monitor; a Python file has its interpreter (a chooser of the Pythons on this computer), Run
  and Stop; a Raspberry Pi's file has Deploy and where it goes. Shift+F10 runs (or uploads),
  Ctrl+F2 stops, Alt+4 opens the Run console.
- **The AI place is the robot's models, one page each** (brief 220): on the left the models by what they are for — policies, vision,
  language, speech — and, under them, the **training runs** (package AI4); two buttons, Add a model and Train. A run's page: its name,
  trainer and status, a bar of how far it is with what it is doing now, Stop while it runs, the model it made as a link to that model's
  page, its headline curve large and every other metric as a small chart (one series each, hover reads the value at a step), the recipe as
  tiles, the end of its log, Remove. **New training run** is one dialog: the trainers as cards (ready here, or not), the chosen one's recipe
  drawn from what it declares, Start; an add-on that would bring a trainer is offered there with one button. Between the models and the
  runs, **Learning tasks** (package AI5), with a + that opens **New learning task**: the kinds the trainers of this computer write, as cards,
  the chosen one's options drawn from what it declares, Create. A task's page: what it teaches, the trainer and its own name for the task,
  how it stands against the design (as it is now; the design changed — its robot is written again before a run; or its links or joints
  changed — Write it again, and Train is disabled), its options as tiles, its files (a click shows the text, a mark on one changed since
  it was written), the derived robot/ said as never edited, Write it again, Show the folder, Remove, and **Train this task**, which opens
  New training run on its trainer with the task chosen in the field of kind "task". Otherwise on the right the picked model: its name and where it came from, **its way into
  the robot as a strip of steps** (In the project → Tried here → On a computer → Used by code; a step that is not built is not shown,
  nor one a model could never take — Tried here for a format nothing on this computer runs), four
  numbers, what it reads and gives as a picture (inputs → the model → outputs, with their shapes), **Try it here** — one button, what
  its inputs are fed with (Random, Zeros, Ones) and a field for each size the model leaves open; then three tiles (a call, loads in,
  memory), each output with its shape, range and first numbers, and a line that says on which processor and with which runtime it was
  measured and that the robot's computer will differ; a run that fails stays there with why —, **Play it on the robot** for a policy
  whose wiring was read and whose joints are this robot's — its wiring in a sentence, the command as four fields (forward, to its left,
  turning, for how long) and one button; then the body's path seen from above beside what it was told, what it did, how far it went, how
  much it leaned, the servos' peak load and whether it stayed on its feet; and Watch it walk, the way to control mode with that policy
  driving —, the robot's computers as cards
  with a meter of the memory the model takes, how code uses it with the way into the Code place, and its files. Adding is one
  dialog whose tabs are the ways a model comes in. A new stage of a model's life — a training run, an evaluation — is a step of the
  strip and a block of the page, not a second place and not a button that does nothing.
- **A policy drives in control mode as a third way beside the keyboard and the gamepad** (brief 220, package AI3): the panel's switch
  gains **Policy** only when the project has a policy for this robot. Chosen, the panel shows six keys — W and S forward and back, A and
  D turning, Q and E stepping sideways — each lit while it is held, the policy's name (a select when there are several), the walking
  speed and the turning rate the keys tell, and what it is told right now, in words; the linked keys are off meanwhile. The robot in the
  view is moved by the policy alone; with every key let go it is told to stand. Stand up starts over with the policy still driving;
  Keyboard or Gamepad gives the joints back in mid-step. No number of what the robot does is shown there (brief 139): those are in the
  model's page.
- **Each place says what to do next in one row.** Board: its state in words, "Route
  board", "Order files". Motion: Play, the time, "Record pose" (the sequencer under it is the motion itself). Wiring: the list
  of connections. A second row of controls is a sign the place is doing two jobs.
- **Clicking selects; details are asked for** (brief 129, which replaced the two steps of
  brief 36). A click on a part, a wire or a sub-assembly selects it and opens nothing. Its
  **Details** open from the dock ("Details", there while something is selected), from its
  right-click menu ("Details", "Build" or "Specifications", "Wiring"), by a
  double-click or with D — as a panel over the right of the view that ends above the dock
  and moves nothing in the view. It follows the selection from one thing to the next
  (on the same tab where the next thing has it) and goes when nothing is selected, so the
  next click opens nothing again; Escape closes the panel first, then clears the selection.
  It has **tabs, and no "All details"** — only the tabs that say something: **Overview**
  (the part alone in 3D to turn, what is wrong with it, mass / size / how many as tiles,
  made or bought, its group, how it moves — a joint as a dial with its slider),
  **Build** (brief 201; process and material as cards, making it on the workshop's machine — whether it
  fits, a printed part sliced and sent to the printer —, its route, STL / STEP / DXF / Drawing as tiles, fill, the
  general tolerance to choose, fits, the maker's note) or **Specs** (the data sheet of a
  bought part), **Wiring** (the pins as a strip in their nets' colours, what it is wired
  to, every pin), **Program** (a board), **Hierarchy** (brief 201: the levels it sits in, each with its Edit, then
  the sub-assembly and group it counts in, its place as numbers, what it is mounted on — Placement on a schematic
  sheet, where the robot's hierarchy is not shown). A sub-assembly has Overview and
  Hierarchy; several parts have a summary; a **connection** (a net) has its name, what it
  carries, the pins it joins part by part, and how its wires are drawn. One panel
  (`features/details`) in **Robot, Motion and Schematic**. In the schematic the sheet's dock
  has Details while a unit or a connection is selected, their right-click menus ask for it,
  and a click on the sheet no longer re-centres it (a part picked in the navigator, another
  place or by an agent is still brought into view). The **PCB** follows the same rule with
  its own Properties: selecting a component or copper opens nothing; Properties are asked
  for from its toolbar, its canvas tools or a right-click, and lie over the canvas without
  resizing it. The card that opened on a click is gone from every place.
- **A circuit board is in the robot as its PCB makes it** (brief 181). In the outline a board is one row with the board's sign, and what it
  carries is not listed (brief 189): a click on anything on it in 3D picks the board, which is called out with its way to its PCB
  and its schematic, and a double-click opens it in the PCB place; in a hierarchy it is a level whose button is **Edit in PCB** (the PCB place, on that board) —
  it has no window of the solid design and no Shape. Its details say which board it is, whether it is as its PCB is now ("Update
  now" while it is not), and lead to the PCB. Add → **Circuit board** lists the project's boards, each to add as it is. Ctrl+S in
  the PCB place brings the board in the robot up at once. A new thing that is made from another place's design follows this
  pattern: generated, marked with what it was made from, rebuilt as a job when that place is left — never per edit.
- **A thing's hierarchy is in its menu and its details, and each level is edited by itself** (brief 175). The right-click
  menu of a part or a sub-assembly starts with the hierarchy it sits in — the robot, every sub-assembly it is inside, itself —
  as close rows set in level by level; a click on a level opens it in a window of its own ("Edit ↗"), the robot's row shows the
  whole robot. The Details panel has the same in its **Hierarchy** tab (brief 201: a tab, not a block over every tab), each
  level with an **Edit** button (the thing's own is the primary one; a click on a level's name shows that level's details; a
  sub-assembly also lists the sub-assemblies right under it). A window that edits a thing says "Open here" at its own level. A new kind of thing that can be edited by itself is a
  new `WindowView` and a level `editorOf` answers for — never a second menu.
- **The tools of a place are a dock: one centered, floating row at the bottom of the window, and no line of text**
  (brief 81). In Robot: Pose (every joint's slider, on request), Pick faces, Fit — Move /
  Rotate / Snap only while the gizmo moves the selection, Details and Delete while
  something is selected — and, behind a line of its own, Controls. A face picked with
  Pick faces says what it is in a small card right above the dock. In control mode: Controls (to leave) and the Physics switch (on by default; it
  is nowhere else) — and, while Physics is on, behind a line, Grab and Stand up (brief 198) — and nothing more (brief 139): no line
  of what the drive is doing, no numbers. Every project tab, including Robot in control mode, puts AI Annotate on the right
  of the shared bottom dock, beside the few tools it uses most (brief 237). Put any
  trailing clearance on the actual scrolling element using `workspace-dock-scroll`,
  so the last item can scroll above the dock without reducing the workspace height.
  Put `WorkspaceDock` inside the full-width `workspace-dock-area` and keep native
  bottom bars in layout below that area. The same inset then applies with or without
  a bottom bar.
- **A motion is its actions on lanes over time** (brief 197). Under the robot in Motion: one row to pick, play and record it — a
  round Play, the time, the speed — and under it the sequencer: what starts the motion on the left, what ends it on the right, a
  lane for each part of the robot that acts, its actions as blocks in the lane's colour (named as the code names them, the file
  that does them, the curves of the joints they drive), the poses under them, one time cursor across all. What plays together
  stands together; the actions the cursor is in glow and fill; dashed links run from the start into each lane and out to the end,
  moving while it plays. **Trace** (brief 199, on by default) beside the speed draws a fading streak of light behind the tip of
  every limb the motion moves, in its lane's colour. A click on an action opens its code over the robot; a press or drag on the time goes there. A new kind of
  thing a motion holds is a row of the sequencer, not a second view to switch to.
- **How the robot is drawn is chosen in the bar over the view** (brief 135). The bar that says where
  you are ("Hexapod H1 › Leg 1") ends, behind a line, with two icons — in Robot and Motion; control
  mode follows what was chosen. **Projection**: one icon, a click switches perspective and isometric
  (parallel: no vanishing points, equal lengths drawn equal); the picture stays where it is, as large
  as it was. **Display**: the icon of the style in effect, with a chevron; it opens a menu under it
  with the four styles, each with its icon, its name and a line that says what it does — Shaded with
  edges (the default), Shaded, Wireframe (edges only, see-through; parts are still picked by their
  bodies), Realistic (a studio: soft shadows, reflections, a lit floor, no grid). It is window state
  (`UiState.robotView`): shared by the windows, remembered across restarts, set by an agent.
- **The view is turned on a cube** (briefs 190, 192). Holding Ctrl over the 3D view with nothing selected draws the view cube
  at once (90 ms, no fade), as smoked glass, around what the view looks at, until Ctrl is let go (Ctrl+Space, SolidWorks' View Selector, until a
  view is chosen); the bar over the view has, beside the projection, a dropdown with the cube and the standard views under it.
  The cube is the robot's sides seen from where the camera is, turning with it. A face, an edge or a corner lights under the
  pointer — a corner on its three faces — and is named; a click looks from there; a drag turns the view; the place the view
  looks from is tinted. Right-click menus do not carry it. One component draws both (`features/robot/cube/ViewCube`): a new
  place that shows the robot in 3D mounts `CameraPoseSync` in its canvas and `ViewSelector` beside it, and has them.
- **The outline ends with what the robot can be told** (briefs 79, 84): under a line, two
  more groups — **Controls**, one line for each control with the keys and sticks that
  give it, and **Connections** — which look and work like the groups above them: a row
  with its icon and its count, folded until it is clicked. A group opens by itself when
  something is added to it. A click on a row inside says what it does and lets it be
  taken away. Their colour is the `--group-control` token. **In control mode the outline is put away**
  (brief 139): the view is the robot's, with only the panel of keys on the right; it is back when
  control mode is left.
- **A head of the Schematic navigator opens as a list** (brief 106). The name of a group
  (Control boards, Actuators, Batteries, Modules) or of a board opens a page in place of the
  drawing: what it holds, one row each — a picture (a sheet in miniature, drawn from its real
  symbols and wires; the avatar of a board or a device), the title, when it was last edited
  and a line of what it holds — and a click opens it. The list is at most 920 px wide. The
  chevron of a row alone folds it; nothing unfolds by itself on a list page. The breadcrumb's
  parents lead to their lists. It is window state (`schematicList`), so an agent opens it too.
- **Health in words**: the pill in the top bar says Ready / N problems; a click lists
  each one as a sentence with "Show". Closed until asked for.
- **The agent is visible**: the teal pill (connected / working) opens what it did; teal
  flashes mark what it changed.
- **"Robot Studio" in the top bar is the way Home** (brief 102). The Home page takes the
  place's room (no panel floats over it, no place tab is lit): the title, the three ways
  to start (New project — named in place —, Open project…, the sample robot), the project
  open now with "Continue", how an agent connects, and the recent projects as cards with
  a picture of each robot. Every thing on it says in a line what it does. Escape, a click
  on "Robot Studio" again, a place tab or a number key leave it. It is window state
  (`home` in the store), not a workspace: the server and agents never send a window there.
- **The gear beside the theme is Settings** (brief 180), and Ctrl+, opens them. Like Home, they take the place's room: on the
  left General and the places that have settings, in the top bar's order, then under a line what the studio connects to —
  the Workshop's machines, Agents, Programs, Libraries; on the right the page, a setting a card: its name, what it changes in a
  line, where its value comes from, and its control — choices as cards with a picture of what each does, a number with its
  presets (and a picture of the step), on / off, a folder. A page with settings a project may set has All projects / This
  project: the person's own, or what the open project sets for itself (saved with it); a setting that is the person's alone
  is greyed there. A value takes effect at once — no Save. Escape, the gear or a place tab leave it.
- **Notes for the agent are written on what they are about** (briefs 204, 209, 235). Every place has the purple **AI Annotate** button, the same look
  everywhere with its count of notes waiting. It ends the Robot and Schematic sheet docks, floats above the PCB status bar, and
  sits before Search in the Code toolbar. In the part editor it sits at the bottom centre in both 3D and Sketch, above the sketch readout. Views without a
  host use the bottom-right corner (not in control mode). On, a click in
  the place picks as it always does, and a small note opens beside it about what was picked — a part, a connection, a track, a
  line of code, a page, else the place —; Enter queues it, the microphone speaks it, Escape puts it away, Escape again ends the
  mode. The queue is closed until it is asked for (brief 210): behind a line on the button, the count of notes waiting and an arrow,
  which opens it beside the button, on the side that faces the work — the newest three, how many more, how many the agent has; a
  click on one goes back to what it is about, picks it and edits it there; "⋯" opens every note in a dialog — and the arrow, Escape
  or a click elsewhere closes it. While the mode is on, what a click would pick lights purple under the pointer, as the place draws it (brief 209): the
  part in 3D, a symbol, a connection's wires, a track, a via, a footprint, a line of code, a row; a note open from the queue lights
  what it is about, breathing, and in 3D a leader rises from its part to a rippling ring. The pointer resting on the button says, in a
  card, that the AI agent reads the note with exactly what it is about. Purple (`--note`) is theirs alone; the agent's teal says what
  the agent did with a note. A new place gets its halo from a rule in `features/annotate/haloRules.ts` (a 3D view of the robot from
  `AnnotateScene3D`).
- A new control has to earn its place: if it is not needed for most selections it goes
  under a fold or into a menu. No toolbar may grow past one row.

