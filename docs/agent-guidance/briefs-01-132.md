## 1. Owner's brief (what the product must be)

The owner writes in Persian. Reply to the owner in Persian; keep code, identifiers, UI
strings and this document in English.

### 1.1 Requirements, as stated by the owner

1. **Product**: "Robot Studio" — an environment where **hardware modules** (electronics)
   and **mechanical modules** are placed together to build **custom robots**.
2. **Workspaces** the product must have:
   - a **3D environment** (assembly),
   - a **schematic** environment,
   - a **board (PCB)** environment,
   - **board programming** (firmware coding for the boards),
   - **mechanical design**.
3. **Modules**: standard parts — ball bearings, roller bearings, motors, etc. — must be
   addable **as modules**, and the software must *understand* them (typed data: pins,
   mechanical ports, specs), not just show a picture.
4. **Core purpose**: the app has a **built-in MCP server**. AI agents connect to it and
   operate the studio. Everything a human can do in the UI should be doable by an agent
   through MCP.
5. **Platform**: desktop application; it must run on **Windows**.
6. **Live development**: while the code is being written the app runs **live** (hot reload),
   so the owner sees every change immediately.
7. **This guideline**: everything the owner says is recorded here, so any agent can finish
   the work, stay on course and not drift.
8. **Quality bar**: a **modern UI** and a **complete, well-organised, extensible
   structure**. No throw-away prototypes, no dead stubs presented as features.

Added by the owner on 2026-11-13 (third message):

9. **The AI is the designer; the human must understand it at a glance.** Agents do the
   design work through MCP. The app's job for the human is to make that work *easy to
   read and follow* — including **live**: every part an agent adds or edits appears in
   the window as it happens.
10. **North-star scenario.** Judge the product by whether a real robot can be designed
    end to end, for example: a **six-legged robot** with stepper motors, a camera and
    Wi-Fi, doing on-board image processing, path finding and walking — at reasonable
    cost and buildable with a 3D printer. Build the tools such a robot needs.
11. **Hierarchy.** A robot is one top-level assembly made of **sub-assemblies**; each
    sub-assembly owns its own parts (and may nest). The user can move through this
    hierarchy and look inside every level.
12. **Standard vs custom parts.** Standard parts (bearings, motors, fasteners …) are
    bought. Custom parts are designed here and **manufactured** — 3D printing, CNC or
    anything else — and carry material and process information.
13. **Motion Studio.** A place to define motions / animations and to **simulate basic
    motion**. It must be mechanically real: built on a strong, standard, open-source
    physics engine, not hand-waved animation. Full physical simulation is *not* the goal
    now; for advanced simulation the project connects to NVIDIA's simulator.
14. **Several PCBs.** One robot may need multiple boards; the model and UI must allow it.
15. **Firmware per chip / board, shown as a flow.** Each chipset and PCB has its own
    firmware; how they relate is shown as a flowchart a person can follow.
16. **Guided programming.** Pressing "Program" walks the checks for the user: is a
    programmer / board connected, which programmer does this chip need, and what to do
    if something is missing.
17. **UI/UX.** Very minimal and compact, tidy, hierarchical and user-friendly.
18. **Code.** Strongly hierarchical, small classes and files, light, very clean and
    tidy. See section 8.
19. **Coding skill.** <https://github.com/DietrichGebert/ponytail> is the coding skill of
    this project (installed under `.claude/skills/`, see section 8).

Added by the owner on 2026-11-13 (fourth and fifth messages):

20. **Mechanical and 3D come first.** In this first phase the mechanical / 3D side is
    what matters most, and it has to become *really* complete and professional.
21. **Integrate, do not reinvent.** For the core — physical calculation, modelling, 3D
    solid modelling, and later the code editor and schematic / PCB — build on very
    famous, very powerful, standard **open-source** projects instead of writing them
    from zero. The owner's own example: use VS Code (open source) for the coding part.
    Robot Studio is the *integrated* environment around such cores. See section 2b.

Added by the owner on 2026-11-13 (sixth message, sent with a photo of an 18-servo
hexapod built from black plates and servo brackets — two body plates, three joints per
leg, claw-shaped lower legs):

22. **Order of work.** Finish the CAD depth first (real interference checks, inertia,
    face / edge picking), then go on to Motion.
23. **A flagship sample on first load.** A fresh install opens on a really strong, real
    sample: a **six-legged robot** with its joints, a strong frame and precisely made
    plates, modelled on real hexapods (the photo; look the specifications up). It must
    be complete in every view — mechanical, schematic, PCB, firmware — and it must
    *work*: its firmware builds and can be programmed, its PCB can be ordered, its
    standard parts can be bought, and its custom parts can be 3D printed or otherwise
    made. It is also the project the software is **debugged against** as it grows, so it
    is generated by code and covered by tests (section 6c).
24. **Mechanical diagnostics that reach the agent.** The mechanical / 3D side must find
    interferences, jams and physically wrong design, **log** them, and **tell the
    connected AI agent through MCP**, so the agent that is designing understands "this
    collides here, this joint jams there" and corrects it. Built modularly.
25. **It must be beautiful.** The first design is a showpiece. Decorative covers may be
    designed to make it beautiful, but they must never restrict the robot's motion.

Added by the owner on 2026-11-13 (seventh and eighth messages):

26. **A copy on GitHub.** The project is kept in a private GitHub repository
    (`origin`, branch `main`). Commit and push when the owner asks.
27. **Open on the project that was open last.** Starting the app shows the project the
    owner was last in — at the moment the hexapod sample — not an empty one.
28. **The live window must be live.** The desktop window is how the owner watches the
    work as it happens. It must never sit on a loading screen while the app is running;
    if it does, that is a defect to fix at once, before anything else.

Added by the owner on 2026-11-13 (ninth message — an overnight, unattended run: "do it
all automatically until morning and do not keep asking me"):

29. **Finish the plan on open-source cores.** Schematic, PCB and the code editor are to
    stand on famous, strong open-source libraries and projects, not on home-grown code —
    the code editor on VS Code's (Monaco). "There surely is a strong open-source core
    library for these; use it."
30. **Fast to develop, for agents too.** The software must stay quick to change:
    everything modular, an orderly folder hierarchy, classes never large, one clean and
    consistent structure — so that an AI agent (and the owner's own agent) can update,
    run and extend it quickly.
31. **A complete UI redesign: very professional, yet simple.** First a mock-up, then the
    implementation. Someone who knows little about robotics, electronics or mechanics
    must be able to use it without getting lost among buttons and options.
32. **Mechanical first — joints are constraints.** Once joints are defined, dragging an
    element in the 3D view must not move it freely up, down, sideways or turn it: it
    moves only as its joints allow, staying connected. Written to a clean standard.
33. **Schematic and PCB**: a clean, intuitive schematic UI; a standard PCB workspace.
34. **For agents and for beginners alike**: an agent can work with it easily, and so can
    any user.

Open point from this message: brief 10 says *stepper motors*, the photo and every real
walking hexapod use **servos**. The flagship sample follows the photo (servos). Ask the
owner before designing a stepper-driven leg. The word "فلاپ" in the message is taken
to mean the plates / cover panels of the robot.

Added by the owner on 2026-11-14 (tenth message — a second redesign of the UI):

35. **A cleaner, calmer, modern window — mock-up first.** The structure of the places
    (the assembled robot, Motion, Board, Code, Parts …) is good and stays. The window
    must be less busy: show only what the person needs for what they are doing, so it is
    easy to work with. It has a **dark mode and a light mode**. A mock-up comes before
    the implementation (`docs/ui-mockup-v2.html`, section 5c).
36. **A part opens in two steps.** The person sees which parts the robot has and can
    move them. Clicking a part shows a short summary first; one more step opens its full
    details — how it is made (cutting, CNC, 3D printing … its manufacturing) and which
    programs / firmware are installed on it.
37. **Controls: inputs linked to what the robot does.** A place where keyboard keys, a
    joystick / gamepad and the like are linked to the movement of one motor or to a
    complete motion (walking, for example). The AI agent defines these links — doing it
    by hand is too hard for a person; the person sees them and tries them.
38. **Motions are flows that correspond to code, and are simulated here.** The kinds of
    motion are defined as flows (by the agent); each corresponds to code; Robot Studio
    simulates them.

Added by the owner on 2026-11-14 (eleventh message — on the first version of the mock-up):

39. **Every place shows its name.** An icon alone in the top bar tells the person
    nothing: each place has its icon *and* its caption, always, at every window size.
40. **Schematic and PCB.** The two electrical places are called by their real names,
    "Schematic" and "PCB" — not "Wiring" and "Board". (This replaces the plain names
    section 5b chose for these two.)
41. **It has to look professional.** This is a professional tool and must look like
    one; the UI of every place is worked on until it does.

Added by the owner on 2026-11-14 (parallel development by several AI agents):

42. **Development is shared among several AI agents.** Agents must first read and
    understand the product brief, guidelines and existing code. Development work is to
    be divided among agents by area; account for concurrent work, coordinate changes
    to shared files and preserve other agents' changes.

Added by the owner on 2026-11-14 (implementation planning and agent allocation):

43. **An executable plan with explicit agent boundaries.** Plan implementation on the
    recommended open-source foundations and divide it among agents. Each assignment
    must identify its responsibility, allowed files, dependencies and completion
    criteria so concurrent work does not conflict. The execution and ownership plan
    is maintained in `docs/implementation-plan.md`.

Added by the owner on 2026-11-14 (execution of the foundation plan):

44. **A0 owns execution and integration.** This agent is the integrator: start the
    implementation plan, prioritize CAD and mechanics, delegate within explicit file
    boundaries, preserve concurrent work and keep the live desktop healthy.
45. **Implement the professional cores across the studio.** Carry the foundation
    work through real integration for CAD/3D, schematic, PCB and code. Another AI
    agent is actively modernizing the UI; engine work must preserve that agent's
    changes and coordinate any necessary UI handoff.

Added by the owner on 2026-11-14 (verification without interrupting desktop work):

46. **Test internally or in a background web workspace.** Prefer headless engine
    tests, MCP and the web version in an isolated browser. Do not take control of
    the owner's mouse, keyboard or desktop windows for routine verification; the
    owner must be able to keep working. Use separate disposable project data for
    tests that mutate a design.

Added by the owner on 2026-11-14 (to the UI agent — physics in Controls, and the standard groups):

47. **Physics as an option in Controls.** The Controls place has a switch that turns
    physics on: gravity and the rest then act on the robot while it is driven. It
    must not cost performance — nothing of it runs while it is off, and the window
    stays fluid while it is on. The owner also asked the UI agent to work on the code
    and 3D sides, not only on the look.
48. **Every robot is organised in the same standard groups.** The mechanical design of
    any robot made here falls into five groups, each with an icon that says what it is
    and an eye that shows it, makes it transparent, or hides it (shown is the default):
    - **Structure** — the chassis: body, frame, skeleton.
    - **Motion** — what moves the robot: joints, actuators, motors and what belongs to them.
    - **Electronics** — the boards and electrical parts.
    - **Wiring and piping** — cables, hoses, hydraulic lines. Such a part carries its
      flexibility (and the like) in its parameters, so that simulation can model it later.
    - **Covers** — parts with no structural or motion role: looks, body panels, safety.
      (The owner's word is "فلاپ"; brief 25 called them decorative covers.)
    The MCP server must tell an agent that mechanical design is done in these groups,
    what each group is, and by which property a part goes into which.

Added by the owner on 2026-11-14 (multi-board schematic and component library):

49. **A robot's electronics are a system of independent boards.** Define multiple
    named boards in the shared project, show their wire/cable connections, and open
    each board's own schematic by clicking it. Board membership, sheets and copper
    must stay consistent with the same parts and electrical nets.
50. **Recognisable standard schematic components, kept lightweight.** Include useful
    standard resistors and capacitors, including nonpolarized, electrolytic and
    tantalum variants. Use standard symbols and clear polarity, values and subtype
    labels; compact vector assets and typed library data are preferred over a heavy
    image library. Do not invent engineering ratings or silently equate capacitor
    technologies that share a symbol.
51. **A substantial professional schematic redesign.** Use Altium Designer's mature
    system/sheet hierarchy as a reference and design a tidy, modern, legible UI for
    Robot Studio. A board overview opens clean board sheets; both themes, progressive
    details and agent/UI command parity remain requirements. Mock up before building.

Added by the owner on 2026-11-14 (to the UI agent, on the first version of the groups):

52. **The groups come first in the outline.** The five standard groups are the top
    level of the robot's outline. A group is opened with a click, and inside it are
    the things of that group: its parts, in their sub-assemblies and nested
    sub-assemblies. (This replaces the separate list of groups under the tree.)
53. **Adding is one clear dialog.** Adding a part opens a proper dialog with a good,
    intuitive UI — not a list that takes the outline's place while a panel opens on
    the right. "Add part" and "New sub-assembly" side by side were confusing and
    cluttered: it has to be plain what each thing is that can be added.
54. **The hexapod's wiring is in the 3D model.** To try the groups and the outline on
    real content, the reference hexapod carries its wiring in 3D: the cables are parts
    of the Wiring and piping group, seen, selected, hidden and faded like any other.

Added by the owner on 2026-11-14 (three messages while the wiring was being laid):

55. **Wiring diagnostics for the agent.** An agent lays wiring from a general idea; the
    studio must tell it, through MCP, where that idea does not hold: which cable runs
    through which solid, where and by how much — a cable cannot pass through a rigid
    body. The agent decides where the cable goes instead. **The two ends of a cable are
    connections**: there it overlaps the pin, the plug or the part it joins on purpose,
    and that is never reported as an error.
56. **Cables behave like cables.** See whether a cable can be given physical properties,
    so that it takes its form by itself when it meets a solid: when an arm is raised or
    something comes into its way, the cable is pulled along or pushed aside instead of
    going into the body.
57. **The studio can put a roughly laid cable right.** If it can be done as an algorithm:
    a cable that was laid approximately and ended up inside a solid is moved clear by
    the software itself — it is flexible, so it is shifted until it lies properly.

Added by the owner on 2026-11-14 (while the cable physics was being built; after "Yes,
build it" to brief 56):

58. **A wire is a thing of its own, and it is called a wire.** The group is **Wires** —
    not "Wiring and piping"; a pipe or a hose is a kind of wire defined inside it. Wires
    are not organised like the structure: no sub-assemblies and parts under them, just
    wires. A wire is simple and direct: it has a **length**, perhaps a number of
    conductors, its flexibility — and a **size that is chosen** from a few standard
    sizes and can be changed afterwards for ordinary wire. A flat cable, when it is
    added, is one more standard kind of wire: "from this board, these pins, to that
    board, this long" is enough — it starts with a first routing, then settles by
    physics, and the AI with the physics finds the way it should lie. In the hexapod
    as wired now, the wires are drawn at 80 % of the diameter they had.

Added by the owner on 2026-11-14 (schematic readability, with an Altium-style reference image):

59. **Use the familiar language of professional schematics.** The previous sheet looked
    childish and made components hard to recognise. Use unmistakable standard R/C and
    power/ground symbols, readable reference designators and values, pin names and
    available pin numbers, orderly orthogonal wiring and meaningful junction dots.
    Whole purchased modules must remain identifiable as modules; do not invent their
    internal circuits or add fictional discrete parts to make a drawing look complete.
60. **Mock up the schematic again, then implement and inspect it.** Use the attached
    regulator schematic as a visual readability reference, improve on its organisation,
    and verify actual rendered scale and styles in the running web app. The mock-up is
    `docs/schematic-mockup-v3.html`. Preserve the concurrent UI agent's work and the live
    desktop; verification uses an isolated background browser and disposable data.

Added by the owner on 2026-11-14 (robot-specific schematic groups and multiple sheets):

61. **The schematic has four standard robot groups.** Control boards, Actuators,
    Batteries and Modules form the navigation, with clear icons and a tidy hierarchy,
    consistent with the 3D place. Several control boards and many devices are supported.
62. **One control board may have several drawing sheets.** Its sheets appear under the
    board in the tree and as bottom tabs, like an EDA editor. Parts and cross-sheet nets
    remain one project and one board; a drawing page never creates another PCB.
63. **Actuators and batteries have dedicated device views.** Show recognisable motor
    and battery symbols with their actual connection pins. Organise many devices by
    the robot's existing assemblies; do not create arbitrary editable schematic-sheet
    trees inside each actuator or battery. Keep them available for real wiring.
64. **Modules are predefined purchased devices.** Replace the vague Off-board parts
    label with Modules. Their supplied pinout/internal definition is read-only in the
    schematic; people can inspect and connect their external pins and mount the same
    module on a control board. Do not create a second copy of that part or pretend its
    internal circuitry is editable. Board-mounted modules may also appear in Modules.
65. **Schematic actions use proper dialogs and clear menus.** Add, create a board or a
    sheet, rename and organise through a coherent dialog/menu flow, matching the 3D
    Add experience. Clicking navigation must not unexpectedly turn it into a textbox.
    Mock up the revised structure before implementing its UI; retain both themes.

Added by the owner on 2026-11-14 (System Overview and actuator navigation refinement):

66. **System Overview must be a designed, meaningful visual.** Replace plain boxes and
    thin angular net lines with a polished modern robot-system composition. Use
    recognisable hardware avatars and clearer, thicker curved connection bundles;
    make it easy to understand what is connected and why. Connection meaning and
    counts come from actual project nets, not decorative invented data. Mock up first.
67. **Hardware avatars have useful defaults and can be customised.** Boards may carry
    a custom image/avatar. Batteries and actuators have recognisable predefined
    avatars; different motor kinds (DC, brushless, stepper, servo) should be legible
    at a glance in the hierarchy. Allow users and agents to customise their visuals.
68. **One actuator page, direct actuator rows.** Remove "All actuators". Actual
    actuators sit directly under Actuators, with motor-specific/customisable icons.
    All of them share one canvas; clicking a row selects and focuses/zooms that
    actuator on the same page. This refines brief 63's presentation: mechanical
    assembly ownership remains in the project, but does not split this device canvas.

Added by the owner on 2026-11-14 (two messages while the wire work was being committed):

69. **Wires cost next to nothing.** Working out where the wires lie must be very
    light on the machine. Once it is worked out it stays: nothing is computed again and
    again, and nothing stirs or jumps while the robot stands still — only when the
    configuration (the joints) really changes. Wires are not that important: showing
    where they are routed is enough. So: heavily optimised.
70. **Wires are drawn as lines, not as solids.** A wire can be a dashed line — far
    cheaper — with a halo round it that gives a sense of its thickness: flat things that
    read as 3D. That also sets wires clearly apart from the parts, and leaves room to
    animate them later.

Added by the owner on 2026-11-14 (on the first version of the dashed wires):

71. **No blobs along a wire; performance first.** The band of the first version showed
    a circle at every joint of the dashed line, cost performance and did not look good.
    If a very limited, cloud-like glow round the line is possible it may stay; if not,
    the plain dashed line. For the wires performance matters most.

72. **Wires are solid after all — drawn in an optimised way.** The owner asked whether
    dashes are really cheaper than a solid wire that is drawn well and looks more real.
    The answer given: at this size there is no real difference — what cost was how the
    first versions were drawn (an object and a draw per wire, rebuilt on every change),
    not solid against line. The owner chose solid ("Yes, solid tubes"). This replaces
    the dashed lines of briefs 70 and 71; brief 69 (next to no cost) stands, and so does
    the wish to be able to animate wires later.

Added by the owner on 2026-11-14 (draggable System Overview and generated hardware art):

73. **Arrange System Overview by dragging hardware.** Boards and device groups can be
    dragged into a clearer diagram arrangement. Save drawing positions in the shared
    project, with Undo/Redo, reset and matching MCP operations. Dragging never moves
    physical parts or PCB footprints. Preserve concurrent agent edits.
74. **Connections remain visible and understandable.** Route overview bundles around
    hardware images and their captions, using clearly visible docking points. Re-route
    as the diagram is arranged; avoid lines hidden behind images and ambiguous links.
    Keep the useful Power, Control and Actuators separation.
75. **Use high-quality generated hardware imagery.** Use the image-generation tool for
    detailed 3D/isometric or high-quality schematic-style board, module and motor
    illustrations. Keep the image library lightweight, portable and customisable;
    these identity illustrations do not replace actual engineering data or pinouts.
76. **Overview connections use quiet leader callouts.** Abstract bus and power/ground
    annotations use colored dots, short text and an angled/straight leader like a
    scientific chart, without visible label cards. Reserve text and leader space so
    annotations never overlap. Selecting a connection still reveals the actual
    schematic-style endpoint and net details.

Added by the owner on 2026-11-14 (professional PCB design and manufacturing):

77. **A professional PCB workspace on strong open-source cores.** Modernise PCB
    design to a mature engineering-tool standard, using Altium Designer as a quality
    reference. Include a real interactive 3D board mode, meaningful layer/stackup
    controls and standard files for PCB fabrication. All views and exports use the
    same board model and real copper, placements and holes. Integrate established
    open-source engines rather than inventing a PCB core; preserve multiple boards,
    command/MCP parity, other agents' changes and the live development window.

Added by the owner on 2026-11-14 (interrupting the work on the cover — Controls):

78. **Controls is a mode of the Robot place, not a place of its own.** The tabs across the
    top must not multiply: Controls leaves the top bar and becomes a button in the Robot
    dock, beside Pose, Pick faces and Fit. Pressing it puts the Robot place into control
    mode, which has the Physics switch — and physics is on by default.
79. **Controls and connections in the outline.** Under the robot's groups, after a
    horizontal line, the outline has a section "Controls": the controls — the actions
    the robot can be told, "go forward", "back", "turn" … — and the connections, the
    ways a command reaches it: Bluetooth, Wi-Fi, the Internet, a server that is connected
    to it. "Add" adds a control too.
80. **A control is more general than a motion.** A command that arrives runs a flow in a
    micro-controller's code, or a process. A control is linked to a motion, an
    algorithm, or something else altogether: a lamp switched on is a control and not a
    motion. So what is added is the control itself, not a flow.

Added by the owner on 2026-11-14 (on the first version of control mode, with a picture of
the dock's line of text):

81. **The dock says nothing in words, and keeps still.** The line of text at the bottom
    ("Click a part to see what it is · drag to look around") goes: it takes room for
    nothing, and the dock jumps about as its numbers change. Physics belongs to control
    mode only — while the robot is being designed it means nothing and is not shown.
    Between Fit and Controls a vertical line: Controls is another thing than the tools
    beside it.

Added by the owner on 2026-11-14 (while the Controls work was being committed — the sample):

82. **The robot we are building is the sample in the code.** Everything this robot gains
    — parts, covers, wires, controls, connections, motions, firmware — is added to the
    sample's code (`src/core/samples/hexapod`), from which it is loaded at any time
    (File → Open sample robot, `open_sample`), and not only to the project that happens
    to be open. It is the starting point for the agents who develop the app after us.

Added by the owner on 2026-11-14 (a cover for the hexapod — said before the message on Controls,
briefs 78–80, which interrupted the work on it; the message breaks off):

83. **The hexapod wears a cover.** A cover ("فلاپ") is made for this robot: beautiful, but
    very chic and professional — over its top, for instance. The rest of the robot needs
    none. It is also there so that covers (the Covers group) have been tried on a really
    good design. Brief 25 stands: a cover never limits the robot's motion.

Added by the owner on 2026-11-14 (on the Controls section of the outline, as it was first built):

84. **Controls and Connections are groups like the robot's.** In the outline the two look
    and work like the groups above them: a row each, which opens when it is clicked.

Added by the owner on 2026-11-14 (the main goal of the project, and a progress report):

85. **The main goal: any robot, designed by AI with this software.** Every robot can be
    built with it — mechanics, electronics and programming integrated — and all of it is
    written by AI agents; a person can see it, edit it and even control it, so it has a
    UI, but it is not meant to be SolidWorks and not meant to be Altium Designer. It has
    to design robots very well and professionally, better than all of them — up to
    humanoid robots and very complex, advanced robots, designed completely by AIs plus
    this software. This is the main goal of the project; every agent works toward it
    (section 0).
86. **Designed includes how it is made.** The output holds the technical drawings for
    manufacturing: the material, even the manufacturing tolerances, everything according
    to the process — CNC, laser cutting, acrylic (plexiglass) sheet, CNC milling, CNC
    turning — stated on the drawing.
87. **A progress report that is kept, and "evaluate".** Where the software stands on the
    way to that goal is assessed and recorded as a file: `docs/progress-report.html` —
    English, one page, a very modern design, the progress of each area shown clearly.
    Every time the owner says "evaluate", the state is assessed again and the report is
    updated (section 7).

Added by the owner on 2026-11-14 (asked which projection the first manufacturing drawings
should use; the answer was "Keep first angle"):

88. **Drawings are first-angle by default.** A manufacturing drawing is laid out in
    first-angle projection (ISO) unless its project says otherwise; a project can still
    be switched to third-angle (`set_project_info`, or the switch in the Drawing dialog).

Open point on brief 86 (asked of the owner on 2026-11-14, not answered yet): which general
tolerance class a made part gets when nobody chooses. None is assumed: a made part
without one is reported, and the reference robot's printed parts carry ISO 2768-c.

Added by the owner on 2026-11-14 (accurate components and a manufacturable sample PCB):

89. **Real footprints, real component models and an orderable H1 board.** Replace
    generic carrier footprints and illustrative PCB component seating with sourced,
    dimensionally verified footprints and aligned 3D models for the sample's actual
    purchased variants. Resolve genuine KiCad findings rather than hiding them, and
    generate a self-contained, checked fabrication/assembly package. Include the
    physical connectors, mounting and engineering checks needed to make the board;
    do not equate a successful file export with a proven robot. Preserve other
    agents' work and the healthy live window; use disposable background test data.

Added by the owner on 2026-11-14 (a standard for the project itself; the message breaks off
after "design it first and then"):

90. **A project is a package with a standard structure.** The files of a Robot Studio
    project are one package: a folder whose hierarchy is strictly standard — the library
    apart, the custom designs apart, the mechanical side apart, the electrical side apart
    as schematic and PCB (each in standard folders of its own), the code apart. Exported
    it is one zip; unzipped on the other side it is the project again. Nothing exotic.
91. **One project file addresses everything.** In that folder is a file called
    "project" — JSON inside, with an extension of its own so that it is never mixed up
    with other files and the Open dialog filters by it — that says exactly where every
    file and asset is. Opening it loads everything together, one hundred per cent: the
    mechanical side, the code, the schematic, the PCB, the libraries they need, the
    commands. Open picks that file, not a folder; an exported file is opened the same way.
92. **The sample is in the standard too, and nothing is hard-coded in the app.** The
    project that opens as the sample is kept in this same standard, and is opened like
    any other project.
93. **A Project place.** A tab "Project": the assets tidy in their hierarchy, and a click
    on one shows a preview of it on the right.

How these were taken (section 6d): the file is `project.robotstudio` — the owner offered
`.robotstudio`, `.studio` and `.robot`; `.robot` is Robot Framework's and `.studio` says
nothing, so the first. (Brief 157 renamed it on 2026-11-18: the project's file is `project.rsproj`,
and `.robotstudio` is the exported project, which had been `.robotstudio.zip`.) "کاماندا" is taken as the controls (what the robot can be told).
Brief 82 stands beside 92: the robot is still designed in code (`src/core/samples/hexapod`),
and that code *writes* the sample's package (`samples/hexapod`), which is what the app
opens. Open point: whether a project should pin its copy of the standard parts (today
the app's library is live — see section 6d).

Added by the owner on 2026-11-14 (a Build place, and the project's files; "design it first,
then build it"). Numbered from 94, after the main checkout's 83–89 and the project package's 90–93.

94. **A Build place, last in the top bar.** "Build" (or "Make"): going in, everything it
    takes to build this robot is there, worked out automatically from what the design
    already knows, in a tidy, orderly structure — think of what building a robot needs.
95. **Manufacturing files, named and tidy.** The mechanical parts' manufacturing files are
    exported in the right format, named after the parts, into a folder the person
    chooses — and "Export all" writes everything for manufacturing into one folder.
96. **The board's data for fabrication and assembly**, in the standard formats a
    manufacturer works from; more than one format where there is more than one.
97. **What to buy**: the products to buy listed, to print and to export as PDF.
98. **Programming the micro-controllers without building a programmer.** Where the
    programmers and the build tools of a chip are open source and ready — the person
    gets a package and that is all — Robot Studio does it itself. Where they are not, the
    work goes on in the software (the IDE) its maker provides.
99. **The project's structure as files.** Somewhere the person sees the structure of the
    project by its files and what is in it — the Parts place is only the mechanical design.
    It may also be in Build, as a hierarchy, but it is secondary: the build is the main thing.

How these were taken (2026-11-14): the mock-up is `docs/build-mockup.html`; the place was
built from it the same day (section 6, "Build"). Brief 99 is the Project place of briefs
90–93: it had been built on its own branch and was not merged, which is why the owner did
not see it; the owner then asked for it to be merged ("کامیت کن و برنچ پروجکت رو هم مرج کن"),
and it was, the same day. The Build place shows its own folder as files besides.

Added by the owner on 2026-11-14 (Altium-style PCB interaction; written as brief 90 and renumbered 100 when the
project package (90–93) and the Build place (94–99), numbered earlier on their branches, were
merged into main the same evening):

100. **PCB should feel like Altium Designer within our actual core's abilities.**
    Use its mature PCB navigation, contextual properties, layer/view controls and
    design/check/output workflow as the UI and interaction reference. Implement
    working controls on the integrated open-source cores; unsupported Altium
    features must never appear as functioning tools. Mock up before implementation,
    retain both themes, agent parity and independent physical boards.

Added by the owner on 2026-11-14 (PCB appearance and reference render):

101. **The board itself must look close to Altium in both 2D and 3D.** This is a
     rendering requirement, beyond the surrounding panels: familiar 2D copper,
     pads, outlines and text; realistic 3D board surfaces, exposed metal, component
     materials, light and shadow. The supplied detailed white-PCB image is the visual
     quality reference, not a request to replace the robot's real circuit or invent
     components. Preserve engineering geometry and disclose incomplete source models.

Added by the owner on 2026-11-14 (a Home page; numbered 102 because briefs 83–89, 100 and 101 are
in the main checkout and not committed yet):

102. **A Home page behind "Robot Studio".** Clicking "Robot Studio" in the top bar opens a
     modern, beautiful Home page: the **recent projects** as a list to open again, and
     **New project** and **Open project** — each thing on it says in a line what it does.
     It holds what else a start page needs; the sample robot and connecting an agent are on
     it too. It is not a place in the top bar (brief 78: the tabs must not multiply).

Added by the owner on 2026-11-14 (while the Home page was being merged; the message breaks off):

103. **Finished work reaches `main` and the main folder.** Agents work in Claude's worktrees.
     When the code of a piece of work is finished it is merged into the main branch `main`
     and brought into the main checkout on this computer (`D:\Robot-Studio`), replacing the
     code there — work must never be left behind in a worktree. Every file the code needs
     is in git, nothing it depends on is left untracked: someone who clones the repository
     must be able to build the project. The owner asked for this merge to be pushed too
     (brief 26); how to merge into a checkout that other agents share is in section 7.

Added by the owner on 2026-11-14 (a clearer, visual Parts workspace):

104. **Parts must be modern and understandable at a glance.** Redesign the cluttered
     Parts place with a clear hierarchy, a readable distinction between browsing a
     robot's designs and editing one, and visual manufacturing cues. Use lightweight
     graphics for CNC, 3D printing, cutting and the other actual processes so a person
     understands how each part is made without decoding a dense form. Mock up first,
     preserve real part data and existing commands, and retain both themes.

Added by the owner on 2026-11-14 (PCB routing functionality, beyond appearance):

105. **PCB tools must actually work, especially routing and layers.** The owner found
     too few usable tools and could not follow a clean routing workflow. Provide an
     organised, Altium-inspired route experience with real layer transitions, widths,
     corners and meaningful rule markers, backed by the integrated open-source engines.
     Audit what the cores and our integration really support; never present a CLI or
     interchange integration as a complete embedded professional interactive router.
     Functionality and correct engineering behaviour come before further decoration.

Added by the owner on 2026-11-14 (a list page for the heads of the schematic navigator; 104 and
105 were taken by the Parts and PCB-routing briefs in the main checkout the same day):

106. **A group or a board opens as a list of what it holds.** Clicking the head of a group in
     the Schematic navigator — a board such as "Controller carrier", "Actuators", and so the
     other groups — opens a page that lists its sheets (for a device group: its devices), one
     row each that is easy to click: a picture of it, its title, **the date it was last
     edited** and a very short abstract of what it holds. A click opens that sheet. Modern and
     good-looking; on a wide window the list keeps a fixed maximum width. Folding a row open
     and closed is the chevron's alone; the name opens the list.

Added by the owner on 2026-11-14 (a question about the cores under Schematic and PCB):

107. **Professional PCB design, and boards opened from the standard formats.** The PCB
     must have professional design capabilities, standing on the strong open-source core
     and not on a weak home-grown one. Robot Studio must also **open** PCBs in the
     well-known standard formats, not only write them: KiCad first, and the formats
     KiCad's own importers read (Altium, Eagle, EasyEDA …). The answer given the same
     day: the checks, the router and the fabrication output are KiCad 10 and Freerouting,
     but the board model and the interactive editor are our own TypeScript, and nothing
     reads a board a person brings. The plan, drafted the same day at the owner's request
     and not started: `docs/pcb-kicad-plan.md` (KiCad as the PCB core — its format, engines,
     libraries and editor; our model a lossless mirror of its objects).

Added by the owner on 2026-11-15 (native Push & Shove and live development):

108. **Integrate KiCad's actual Push & Shove router.** Professional routing must use
     the real native engine and its capabilities, while retaining Robot Studio's
     organised, simple UI. A substitute geometry algorithm is not this requirement.
     Verify the application is up to date and keep its live development window
     running so the owner can watch it. Preserve the open project and concurrent work.

Added by the owner on 2026-11-15 (the Project place, on its first version; 108 is the Push & Shove
brief in the main checkout):

109. **The Project place shows what a file means, not its text.** A picked file opens on
     what is useful to know about it, in a modern, simple and professional design that is
     one with the rest of the window. A source file is not shown as code: it says what it
     is for, what it holds and what uses it, and its code opens on request in a code
     viewer with syntax highlighting — VS Code's editor (Monaco), where it can also be
     edited. Controls and connections are shown as what they are and what happens when
     they are used. A mechanical part is a 3D preview the person can turn, with its
     material, how it is made and the like. The assembly says plainly what the robot is
     made of — the first version did not.

Added by the owner on 2026-11-15 (the Project place's folders; the message breaks off):

110. **Every folder of the project says by its icon what is in it.** The folders of the
     Project place all had one plain folder icon. Each standard folder gets an icon of its
     own — mechanical, motions, electrical, schematic, PCB, code, controls … — so that a
     person sees at a glance where the motions or the electrical side are. Minimal, like
     the other icons; a more detailed designed picture is allowed where one is needed.

Added by the owner on 2026-11-15 (complete native routing, placement locks and minimal UI):

111. **Expose real KiCad differential routing and tuning.** Integrate KiCad's own
     differential-pair routing, length tuning and pair/skew tuning into the live
     PCB workspace, with the same reliable shared model, checks, Undo and MCP access.
     Routing features must execute the real engine, not illustrative copper.
112. **Lock PCB component positions.** A component can be locked and unlocked so
     clicking or dragging while routing cannot accidentally move its footprint.
     Locks belong to the shared saved board and work consistently for people and agents.
113. **Keep PCB design truly minimal.** Show the essential controls for the current
     action; unrelated or minor details must not fill the canvas. Extra settings and
     detail panels open on demand, for example as tabs like Altium's panels, with a
     clean, simple and coherent interface in both themes.

Added by the owner on 2026-11-15 (the Schematic place against its core and against Altium; the
message breaks off; numbered 114 because 111–113 are the main checkout's PCB briefs of the same day):

114. **The schematic: the whole of its core, and the details of a professional editor.** Check
     honestly whether the Schematic place uses all of the open-source core it was meant to stand
     on and extend (briefs 21, 29), and what a schematic editor like Altium Designer's has that
     ours lacks — at least in how a sheet looks and is worked with. The details that matter:
     - **A wire can be moved.** Clicking a wire puts it in an edit state in which it can be
       dragged into another place.
     - **Wires that cross without connecting hop.** Where one wire passes over another a small
       semicircle shows it, so a crossing is never taken for a connection.
     - **A unit can carry a picture.** A processor, a Raspberry Pi, an ESP32 … shows a picture —
       a real photo or a designed avatar — on its symbol, so a reader knows it at a glance. There
       is no huge built-in library of pictures: they belong to the project being designed, and
       the agents' guideline says to give such units a picture.
     - **No auto-arrange.** A smart "arrange" button is not wanted: the AI draws the sheet, and
       draws it well.

Added by the owner on 2026-11-15 (several windows; numbered 115: 111–113 are the PCB briefs written
the same day in the main checkout and 114 is the schematic's — the Code IDE brief, written as 111 on
its own branch, is renumbered when that branch is merged):

115. **Robot Studio is multi-window.** It opens as one window, as before. From there a
     person takes things out into windows of their own — most useful on a machine with
     several monitors: a tab is dragged out of the window and becomes a window. That holds
     for the code (the files of the Code place) and for the main tabs across the top —
     Schematic, Motion, every place. It is recorded here and built so that from now on the
     structure of the app supports several windows: whatever is added later has to work in
     them (section 5d).

Added by the owner on 2026-11-15 (the Code place; asked whether it is VS Code — written as 111 on its own
branch, numbered 116 when it was merged after the main checkout's 111–115):

116. **The Code place is a full IDE, built like JetBrains' (PhpStorm, PyCharm, CLion).**
     The owner asked whether the coding side uses VS Code, as planned. The answer given:
     it uses VS Code's *editor* (Monaco) and clangd, not VS Code's whole workbench —
     the place around the editor is a file list, one editor, the program steps and the
     compiler's output. The owner's own reference for a well-designed programming
     environment is JetBrains': the Code place must follow it in **structure** (tool
     windows, editor tabs, navigation and search, run and build) and in **keyboard
     shortcuts** (JetBrains' default keymap), while its light and dark come from the
     app. The goal is a full-featured IDE for the code of robots. Agents write most of
     the code, so a person must be able to read and follow it there with ease — and it
     has to be strong now, because robotics features will be added to it later. The
     plan and the mock-up: `docs/code-ide-plan.md`, `docs/code-ide-mockup.html`.

Added by the owner on 2026-11-15 (native copper pours, keepouts and sample coverage):

117. **Real KiCad copper pours and keepouts.** Integrate Polygon Pour and Keepout
     regions with KiCad's actual engine, including useful ground and power copper,
     correct clearance/connectivity and consistent 2D/3D, checks and manufacturing
     output. Keep the live app running and retain the minimal, simple interface.
118. **The sample demonstrates the capabilities.** Every suitable new PCB feature
     must be used meaningfully in the generated H1 sample and its shipped package,
     not left as an empty tool. Use real nets and design needs; do not invent a
     differential signal or unnecessary circuitry just to demonstrate a control.
119. **Audit Altium features against the actual KiCad integration.** Identify useful
     professional PCB capabilities present in Altium, supported by the chosen
     open-source core and still absent here. Record their precise integration gaps
     and executable implementation plan. Keep simplifying PCB layout and contextual
     controls as these capabilities become available.

Added by the owner on 2026-11-15 (the schematic's export; numbered 120, after the main checkout's
117–119, written the same day and not yet committed when this was):

120. **Export is one menu item and a dialog, not a button named after one format.** In the
     Schematic place the button "Export KiCad" goes from the bottom of the sheet: it is
     "Export…", in a "⋯" menu at the right end of the place's bar at the top. It opens an
     Export dialog in two steps: first **the formats** the export supports, to choose
     from; then, with "Next", **the destination folder** the files are written to.

Added by the owner on 2026-11-15 (the sample, and a unit's look on the sheet; three messages; numbered
121 because 117–119 are the main checkout's PCB briefs and 120 another branch's of the same day):

121. **The sample shows it, and a unit on the sheet is drawn better than Altium's.** The
     sample robot shows every capability of brief 114: its boards and its big units (the
     ESP32 and the like) carry a picture on the schematic, so a sheet is understood at a
     glance — the advantage of this software over Altium and the rest should be seen there.
     A unit is drawn better than Altium's:
     - **A square avatar.** The picture is always square — one standard size, which agents
       understand too, so every schematic has the same structure — and it grows large when
       the pointer is on it, so a person can see what it is.
     - **A title beside it.** Next to the avatar, the unit's friendly title — an abstract
       name that says what it is ("the ESP …", "the … module"), which may differ from the
       part's name — with at most one line of detail under it; no more lines than that.
     - **Units do not grow long.** The structure keeps a component compact: nothing is
       added under the box.

Added by the owner on 2026-11-15 (how the mouse works, everywhere; the message breaks off before its next
point):

122. **The wheel pressed and dragged pans, in every view.** Pressing the mouse wheel and moving
     moves the view — the hand that drags the page — in the schematic, the PCB and the 3D and
     mechanical views alike, wherever it is pressed: over a component too, which it must never
     click or drag. It is a standard that holds everywhere.
123. **Right-click opens a context menu.** Actions and settings can sit in a context menu on
     right-click — here on the schematic, and as a general rule of the app: whatever is added or
     designed, what need not be at hand goes into the context menu of the thing it acts on.

Added by the owner on 2026-11-15 (the schematic, with a picture of the computers' page):

124. **A programmed unit links to its code.** On the schematic, a unit that is programmable and
     is programmed has a link to its code project: one click takes the person straight to its
     code in the Code place.

Added by the owner on 2026-11-15 (the PCB lock must be directly usable):

125. **A small open/closed padlock directly in PCB tools.** One click locks or
     unlocks the placed component positions on the current board. Closed means
     mouse clicks and dragging cannot move components; selection, inspection and
     routing still work. Use the actual saved placement locks, with atomic Undo
     and MCP parity, rather than hiding this essential action inside Properties.

Added by the owner on 2026-11-15 (the Code place: languages, running Python, and actions that follow
the file; numbered 126 because 125 is the main checkout's PCB padlock brief; the message breaks off):

126. **The Code place speaks C and Python, and runs Python.** The highlighter knows the languages
     robots are programmed in — C (Arduino and the like) and Python above all — out of the box,
     inside the app. A Python file can be **run**, with an interpreter chosen from the ones
     installed on the computer, in a way that is easy and direct. The **actions at the top
     follow the file that is open**: a sketch of a board is built and uploaded; a Python file
     is run (it has no build); a Raspberry Pi's files are **deployed** to it — a standard way
     that can really be implemented.

Added by the owner on 2026-11-15 (native net classes and visual Board Setup):

127. **Net classes and real routing rules.** Integrate named board-local Net Classes,
     track-width limits/preferences and copper clearances through the actual KiCad
     core, with consistent interactive/automatic routing, DRC, fill and output.
     Expose them through the minimal UI and MCP, use meaningful classes in the
     generated and shipped H1 sample, and keep the desktop live and updated.
128. **Board Setup is large, stable and visual.** Use a near-fullscreen dialog with
     fixed dimensions, stable navigation/header/footer and internal scrolling, so
     switching tabs never makes the dialog jump. Design a modern, orderly interface
     with useful icons and diagrams: a legible isometric board/layer stack using
     actual stackup settings, visual design-rule widths/clearances and clear details.
     Mock up first, preserve both themes and make the settings easy to understand.

Added by the owner on 2026-11-15 (the card that opened whenever something was clicked, sent with a
picture of the Robot place; numbered 129: 125, 127 and 128 are PCB briefs and 126 the Code
place's languages, written the same day in the main checkout):

129. **Clicking a thing opens no card; its details are asked for, and are shown well.** The card
     that opened at the top right whenever a thing was clicked — in the 3D view, the schematic,
     the PCB, everywhere — made the view jump and said little of use: it goes. As a standard,
     such a card is not put everywhere. What it held matters and stays, shown far better — more
     professional, more modern, more visual: when a thing is clicked in the mechanical design
     (the Robot place), the tools that appear at the bottom include **Details**, and so does the
     right-click menu ("Details", "Material & making" …). It opens on the right **without the
     view jumping**. There is no "All details" step: the panel has tabs, and what is in them is
     visual, tidy and orderly. Mechanical first; once the owner has confirmed it, the same is
     done for the schematic, the PCB and wherever such a card is. (This replaces the two steps
     of brief 36; what a part's details hold — how it is made, its program — stands.)
     The owner confirmed the mechanical part the same day ("تأیید، ادامه بده"), and it was
     carried on to the schematic and the PCB; the old card is gone from every place.

Added by the owner on 2026-11-15 (native copper dragging, PCB units and Board Setup v2):

130. **Drag and Slide use the actual KiCad router.** Expose connected dragging of
     existing tracks and vias and sliding of existing track segments through KiCad's
     native routing core. Preserve connections and legal clearances, preview safely,
     save as one Undo step, provide the same operations through MCP, exercise them
     against meaningful sample copper and keep the live app updated.
131. **One standard unit system per PCB.** Board Setup chooses mm, mil or inch for
     all PCB measurements and numeric entry. Changing units converts displayed and
     entered values consistently without resizing physical geometry. Components
     defined in millimetres retain their real size under any selected board unit;
     native engineering data and exports retain their explicit canonical units.
132. **Mock up Board Setup again, then build it.** Use modern, orderly visual detail,
     including a perspective via section with scientific angled/straight leaders
     and outside labels. Preserve stable dialog dimensions and minimal navigation.
     Reserve the actual native window-caption area so minimise, maximise and close
     controls never overlap the dialog or its close button.

