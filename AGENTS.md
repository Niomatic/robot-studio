# Robot Studio — AI Agent Guideline

This file is the single source of truth for every AI agent (and human) that works on this
repository. Read it fully before changing anything. If the owner gives a new requirement,
**add it to section 1 in the same change** so it is never lost.

---

## 0. The goal (read this first)

**Any robot — up to humanoids and other very complex machines — designed completely by AI
agents working through Robot Studio.** Its mechanics, its electronics and its programs are
one integrated design, and with it comes the package to make it: manufacturing drawings
that state the material, the tolerances and what each process needs (CNC milling, CNC
turning, laser cutting, acrylic and other sheet, 3D printing …). The agents write the
design; the person sees it, edits it and controls it in the window. Robot Studio is not
meant to become SolidWorks or Altium Designer — it is meant to design *robots* better and
more professionally than any of them (briefs 85–87).

How far the software is from this is measured in `docs/progress-report.html`: the areas the
goal needs, the milestones of each, and what is done. When the owner says "evaluate", that
report is brought up to date (section 7). Read it before choosing what to build next: the
largest gaps are what the goal waits for.

---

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

Added by the owner on 2026-11-15 (what an agent makes for one robot, run from Build; the message
opens with a word the dictation misheard; numbered 133 because 130–132 are PCB briefs written the
same day in the main checkout):

133. **An agent can add what one robot needs, as an extension, and it is run from Build.** Robot
     Studio is agile: it does not define every board and is not a program of heavy libraries —
     the AI builds much on top of it. An agent may decide to make an app for a robot — a
     JavaScript app, a UI, even an executable — that the person runs to see an environment or
     to make something happen: a control UI, the installer of one particular board's firmware
     and its set-up, a program that builds the image of a complex robot's operating system. So:
     - **A place of its own in the project.** What the agent gives through MCP — one file, a
       set of files, a zip — is kept in a dedicated place of the project's structure, which
       the project format defines, in a form an agent understands through MCP so that it puts
       the files in the right place.
     - **It may be for one thing.** It can be assigned to a specific board or a specific
       control — or to nothing in particular (a deploy image, for instance).
     - **It looks like an app.** It may carry an icon or an avatar, and has buttons whose
       actions are linked to something: an executable the agent made.
     - **It is in Build**, where the robot is made — not in Robot, Motion, Schematic, PCB, Code
       or Parts. It is not part of the main code: it is extended code, or running what is
       installed on the computer — a kind of extension. It has to be reasonable.
     - **Code that runs on the computer gets its Run there too.** Code designed in the project
       that runs on the computer — not what programs a board — can be run in the Code place,
       and the agent may, at its own discretion, also add its Run to Build: a good button with
       an icon, like an app, so the person starts the control environment (or whatever it is)
       at once.

How it was taken (section 6, "Apps & tools"): the thing is an **extension** in the data and for
agents (the owner's word; "tool" already means an MCP tool) and "Apps & tools" in the window; its
files are `extensions/<id>/` of the package; an extension's buttons run a file of it, open one, or
run a controller's Python file; because a project may come from somebody else, the person is
asked once before an extension of a project runs on their computer.

Added by the owner on 2026-11-15 (the 3D view's projection and display styles, sent with a picture of
the bar that names the robot; numbered 135: 130–132 are the main checkout's PCB briefs of the same
day, 133 is the extensions', 134 another branch's):

135. **How the robot is drawn is chosen beside its name.** In the solid design — the 3D view — the bar
     that names the project ("Hexapod H1") gets, right of the name and behind a vertical line, a few
     icons. One is the projection: **perspective** or **isometric**, and a click switches between the
     two. The others are how the solids are shown: **solid with its edges**, **solid alone**, **edges
     alone** (wireframe) and **realistic** — lit very well, soft and clean, close to a rendered picture
     — where the 3D view can do it. As a rule: a thing with two choices is one icon that a click
     switches; a thing with more opens under its icon, and there every choice says in words what it does.

How it was taken: "isometric" is the parallel projection (no vanishing points) from where the view
stands — not a jump to the corner view; "فلافی" is soft light and soft shadows. The four ways of
showing the solids are one menu, since only one of them is in effect at a time.
Added by the owner on 2026-11-15 (the schematic's connections and a standard library of board
components, sent with a picture of a resistor whose pin was being joined to a wire; numbered 134
and 136: 130–132 are the main checkout's PCB briefs of the same day, 133 is the extensions' and 135
the 3D view's. The message speaks of the schematic first):

134. **A standard library of the board components everybody uses.** Resistors and capacitors
     above all, inductors too: defined once in the software as standards rather than as a great
     many separate parts — through-hole and SMD, the standard sizes, the values, and for
     capacitors the kinds (SMD ceramic, tantalum, electrolytic …). They ship with the app as a
     standard package, in a folder `library/` with a part of its own for schematic / PCB design
     (a mechanical library — bearings and the like — comes later, beside it). An AI agent
     connected over MCP checks which standard components exist and uses those. It has to be
     exact: a very good schematic symbol, a fitting picture so that a reader tells a tantalum
     from an electrolytic capacitor, and a PCB footprint that is precise and right. Where a
     famous, reputable, well-kept open-source source exists (not just any project) it is used —
     brought in as it is, or converted into the app's format. Plan it, then build it.
136. **On the schematic, a pin that touches a pin or a wire is connected.** The Schematic place
     must have a fairly complete set of what Altium Designer's has. A connection drawn from a
     pin (of a resistor, say) to another pad must connect — it did not. A component moved so
     that the circle of its pin comes to rest on another pad is connected to it by itself, and
     the same holds in the middle of a wire: the pin joins that net.

Added by the owner on 2026-11-15 (asked what the mechanical side still lacks for a robot to be really
built; the answer named six gaps — roadmap 6b, item 19 — and the owner said to start on the first:
"Yes, start"; numbered 137: 136 is the schematic's brief of the same day):

137. **The app has to be practical: what it puts out can really be made, and every made part says how
     it is made.** The output is real drawings and files a workshop can build from. The agent that
     designs a part designs it right and says in the part what the maker needs: this is milled, this
     is drilled, this is cut by laser, what the material is — all of it stated. Wherever something is
     not stated, the agent is told so, and comes and completes it; the files for making are then ready.
Added by the owner on 2026-11-15 (asked which should come next after briefs 134 and 136 — turning symbols, or
pushing to GitHub; numbered 138 because 137 is another branch's of the same day):

138. **Symbols turn on the schematic.** A resistor, capacitor or inductor is turned in quarter turns, as an
     Altium user expects, so that it can lie between the two pins it joins.

Added by the owner on 2026-11-15 (control mode, sent with a picture of its dock — the Physics switch and,
beside it, "Standing — press a linked key · travelled 0 mm · leaning 0° · servos 11 %"; the message breaks off):

139. **Control mode shows the robot, and little else.** So that it is not so crowded: the writing at the
     bottom — what the robot is doing, the millimetres, the degrees, the servos' per cent — goes
     altogether. And the menu on the left, the robot's outline (Structure, Motion, Electronics …), is
     hidden there too: the view is open, and there is room to watch the robot while it moves. (This
     replaces what brief 81 left in the dock of control mode, and the outline's place there of brief 79.)

Added by the owner on 2026-11-15 (the picker of board components, with a picture of the Schematic's Add
dialog choosing a 10 kΩ resistor):

140. **Choosing a board component reads in order, and its tabs are the app's own.** In the Schematic's Add
     dialog the tabs at the top are drawn like the app's standard modern tabs, and the rows under them do not
     look like one another: the row of families (resistors, capacitors, inductors) and the row of kinds under
     it were the same boxes, so the order of the choices was lost. Each step looks like what it is, and the
     rows keep to one alignment. Mock up first, then build it (`docs/component-picker-mockup.html`).

Added by the owner on 2026-11-15 (sent with a picture of the Power input page, where the 5 V regulator and the
logic power terminal were each a box 500 units wide; numbered 141: 139 is on `main`, 140 another branch's):

141. **A unit's box on the schematic is narrow, and the agents are told so.** The boards and modules an agent adds
     must not stretch: their boxes half as wide as those in the picture. The MCP server explains it to the agents,
     and the sample project is drawn that way.

Added by the owner on 2026-11-15 (while brief 140 was being built, with a picture of the PCB's "2D Layout /
3D Board" switch and its "Isometric / Top / Bottom" tools, each showing its choice as a pale blue fill):

142. **A switch that is on stands raised, everywhere in the app.** The selected state of a switch — a segment of
     a segmented control, a tool that is on, a choice in a row — has a white background and a medium shadow, as
     if it had come out of its row in 3D; its text and icon may be the primary blue. This holds for every switch
     of the app, not one place.

Added by the owner on 2026-11-15 (sent with a picture of the schematic's dock — All pins, Tidy sheet, Details, Fit view;
numbered 143: 140 and 142 were taken the same day by the component picker):

143. **A sheet shows all its pins, and has no Tidy.** The schematic opens with every pin of every unit shown;
     showing only the connected ones is the person's choice. "Tidy sheet" goes from the window (brief 114: the
     AI draws the sheet, the studio does not arrange it).

Added by the owner on 2026-11-15 (keys for the 3D design; numbered 144: 142 and 143 were written the same day in the
main checkout):

144. **The 3D design has keyboard shortcuts, as SolidWorks has them.** Where the robot is designed in 3D, the keys
     work as a SolidWorks user expects them to: undo, redo and the like — SolidWorks' default keys wherever SolidWorks
     has one.

How it was taken (section 5a, "The keys of the 3D view are SolidWorks'"): SolidWorks' defaults as SOLIDWORKS Help lists
them (the 2024 page "Selected Keyboard Shortcuts" and the 2015 page "Keyboard Shortcuts"), Ctrl+1 … Ctrl+8 as the
SOLIDWORKS blog gives them, and the Windows keys SolidWorks' menus carry (Ctrl+Y, Ctrl+S, Del). The studio's own keys
stay beside them (W / G, E / R, A, P, D). Not taken: Alt+arrows (the view keeps +Z up and cannot roll), Ctrl+Space (the
View Selector cube), Ctrl+B and Ctrl+R (the studio rebuilds and redraws by itself) and Enter (repeat the last command);
Ctrl+Shift+Z stays Redo.

Added by the owner on 2026-11-16 (a library of standard mechanical parts, and libraries as packages; numbered 148 because
145–147 are the sample-robot briefs written the same days in the main checkout):

148. **Standard mechanical parts are a library, found by their technical code — and a library is a package that is added from an address.**
     The widely used standard parts of robots — the kinds of ball bearings and roller bearings, and things like them — are
     in the software as a library. Their structure is fully standard, because they carry exact technical codes: from a ready
     library or algorithm that makes them where there is one, else built from the data. A bearing is found simply by
     searching the code on it. It must not be gigabytes: the largest number of standard parts in the smallest size. And the
     mechanical library is modular like the electrical one: more libraries can be made later and put on a site, at a URL, on
     GitHub — the app reads from there and lets the person add its packages with one click. That holds for the electrical
     side and has to hold for the mechanical side.

How it was taken (section 6, "Standard bearings" and "Library packages"): no open-source library holds more than a few dozen
bearings (bd_warehouse, BOLTS — looked at, section 2b), so the tables were built from the data: the dimension plans of the
standards and makers' catalogues, transcribed by script and cross-checked. A bearing is one row; its part is made from the
row, and its id is its designation. The existing catalogue ids (`bearing.ball.608zz` …) are the library's own, so nothing
was renamed. Both built-in libraries are packages in one published format, and an added package is data only. **Open
points:** (1) where libraries are published — no address is built in until the owner names one; (2) load ratings, speeds and
masses are quoted from makers' catalogues, which carry notices against reproduction — whether they ship is the owner's call
(they are separate columns); (3) of the next mechanical packages, fasteners, retaining rings and pins were built the same day
on the task of roadmap item 20 (section 6, "Standard fasteners") — keys, belts, pulleys and gears are not; (4) part of the
fastener tables is converted from the FreeCAD Fasteners Workbench, which is LGPL-2.1: the package is data beside the app and
can be replaced or taken out, but it is built into the app's bundle like the other libraries — whether it ships so, as files
beside the app, or is re-derived from the standards before the app is distributed is the owner's call.

Added by the owner on 2026-11-16 (the libraries over MCP and in the Add dialog, sent with a picture of "Add to the robot" open on
the fasteners; numbered 149: 145–147 are the sample-robot briefs written the same days in the main checkout):

149. **The libraries are an agent's too, and are looked through in the Add dialog — a part as its drawing as well as in 3D.**
     The whole software is worked through MCP, so every part of it supports MCP, and the libraries with it: an agent **lists**
     the standard parts there are, gets the **details** of each one, and **searches** them. In "Add to the robot" of the solid
     design the libraries get a better design: each library package is clicked and opens — its list of parts, and on the right
     the preview of the one that is picked, its picture and its technical drawing, compact. And for any part picked in "Add to
     the robot": where its technical drawing can be drawn from its data, a switch beside its 3D view shows it, and a click on
     it again switches back.

How it was taken (section 6, "Library browser"): a library opens inside the Add dialog's own three columns — no second dialog —
as its **groups** (a kind of bearing, a family of fasteners of one standard, a kind of board component), each folding open onto
its parts. The technical drawing is a **dimension drawing** made from the part's own data, as a catalogue prints one beside a
bearing or a screw: a view along its axis and one onto its end, with the sizes its table gives it under their letters. It exists
for a part built about one axis; a standard board component shows its footprint to scale instead, and a part designed here keeps
its manufacturing drawing (brief 86). "Their picture" is taken as the picture the electrical library already draws of each
component: the mechanical libraries have the 3D view and the drawing, no photographs. Over MCP the way is `list_libraries` →
`get_library` → `list_library_parts` → `get_module` → `get_dimension_drawing`, and `search_catalog` narrowed to one library, a
page at a time.

Added by the owner on 2026-11-16 (the schematic, what it still lacks):

150. **What the Schematic place still lacks is found and built.** Designing a schematic, managing it and looking at it: check
     what features remain to be added, and build them.

How it was taken (section 6, "Schematic: editing"): the measure is what a schematic editor like Altium Designer's has (briefs
114, 136), the list kept in "Not built yet" and roadmap item 18. The audit named, in order: selecting several symbols and moving
them together, copy / paste / duplicate, mirror, no-connect flags, a net drawn with labels by choice, what the sheet shows that it
is not (a pin resting on a pin or a wire it is not connected to — the hole brief 138 left), the checks marked on the sheet, and
cross-probing to the PCB. Those were built the same day; what is still open is in "Not built yet" (a free wire tool, buses, labels
and power ports placed at a spot, turning boxes, annotation, KiCad's ERC in the window, opening a `.kicad_sch`). On the sheet the
left button on the empty paper now draws a selection box, and the right button pans, as in Altium; the wheel pressed still pans
everywhere (brief 122).

Added by the owner on 2026-11-16 (what the PCB place still lacks, and teardrops and via stitching; numbered 151 because 150
is the Schematic's brief of the same day; the owner said a sample would follow — none had arrived when this was built):

151. **Every feature a board needs, from the simplest PCB to Altium's level — teardrops and via stitching first, on KiCad's
     own core.** See what PCB design still lacks and build it: whatever a professional PCB tool has belongs in Robot Studio's
     PCB place, so that boards from very simple ones to professional ones of Altium Designer's level can be designed in it.
     Now: **teardrops** and **via stitching**, made by KiCad's core itself, in the same minimal, simple UI; the sample board
     uses both, and the live app is kept up to date.

How it was taken (section 6, "Teardrops and via stitching"): teardrops are KiCad's own `TEARDROP_MANAGER`, which
`kicad-cli pcb drc --refill-zones` runs before it fills; they are a board setting given to every pad and via of the private
native board. KiCad has no automatic stitcher: its stitching via is a free via inside a pour of its net, joined by the zone
filler and checked by the DRC. So the grid is placed by Robot Studio on KiCad's own fill, with KiCad's own polygon
operations, and KiCad connects the vias, checks them and fills again; this is said wherever stitching is described. What else
the PCB place lacks, in order, is `docs/pcb-feature-coverage.md`.

Added by the owner on 2026-11-17 (what the PCB place still lacks, after brief 151):

152. **Tracks are edited where they lie, as in Altium.** Some of what a PCB editor has was not considered. A track that is
     clicked changes the pointer's shape to suit the angle the track lies at on the board, and the person can move it. A
     double-click opens its Properties, where its width (a via's diameter) is changed.

How it was taken (section 6, "Editing copper where it lies"): with Select, the pointer over a track segment is a double
arrow across the segment with a bar along it, turned to the segment's angle; over a corner where two segments of a net
meet, and over a via, it is the move cursor. Pressed and moved more than 3 px, the body of a segment is KiCad's own Slide —
it moves across itself, its neighbours stay joined at 45° and foreign copper is shoved — and a corner or a via KiCad's free
Drag; let go, it goes through the same native check as every routed edit and is stored as one Undo step, or put back with
the reason. A double-click on a track, a via or a component opens its Properties, where a track's width and a via's
diameter and drill are set, checked like a routed path. "قطر" (diameter) was taken as a track's width and a via's diameter.

Added by the owner on 2026-11-17 (the details a double-click opens on the PCB):

153. **The PCB's details are told well: grouped, in tabs, and visual.** What opens when a component, a track and the like
     is double-clicked on the PCB is put in good order, with tabs, and every part of it that can be shown as a picture is
     shown as one, right there. The live app is kept open so the owner sees the updates.

How it was taken (section 6, "PCB details"): the PCB's Properties became the Details panel of the other places (brief 129)
— its head, the app's tabs, its blocks and number tiles — with tabs of their own for each kind of thing: a component has
Overview (its footprint as it lies, pads in their nets' colours), Placement (the board as a map), Pads and Footprint; a track
and a via have Overview (the track among its net; the via cut through the board), Size (the width against its net's limits)
and Net; the board has Overview (its outline with its size), Stackup and Rules.

Added by the owner on 2026-11-17 (the PCB hung when a track was moved; work in the background, for the PCB now and for
everything after):

154. **Nothing heavy runs where the person works: background work in threads, superseded, debounced, with its progress at
     the foot of the window.** Moving a track froze the whole app. The way edits of the PCB — and of every part of the
     studio, as each is rebuilt — are carried out is multi-threaded and optimised, so the window never locks or lags: long
     work runs in the background, and its progress shows in the bar at the foot of the window. Managing that work is what
     matters: when a path changes or a region has to be rebuilt and it changes again, the work started for the earlier
     input is stopped; whatever is rebuilt again and again is debounced and throttled, so the PCB works fast and smoothly.
     This holds for what is built later too (section 5e).

How it was taken (section 5e; section 6, "Background work"): measured first. Where the copper's connections are worked out
(the ratsnest, with the pours' outlines of thousands of corners) took 0.9 s on H1, and the window did it again for every
step of a drag's preview; the server's thread was blocked up to 3.8 s at once when an edit was stored (the same geometry, the
pours checked again, the wires' distance fields, the physics run after a PCB edit). Answers the same, the geometry asks a
grid of the pours' edges (7 ms); diagnostics keeps every analyzer's answer whose inputs did not change; the wires' fields
are made in a worker thread; and long work runs as a job of a scheduler that supersedes, debounces and reports, shown at
the foot of the PCB and Code places and in the corner of the others.

Added by the owner on 2026-11-17 (the silkscreen and the solder mask; "مارکاژ" is the marking printed on a board — the
silkscreen, Altium's overlay):

155. **The silkscreen and the solder mask are layers of the PCB, edited as in Altium.** They are in the PCB's list of layers
     — they were not — and what is on them is edited as Altium edits it: the designer, or the AI, may take the mask away
     somewhere (copper left bare), or put a marking on the board. This matters very much.

How it was taken (section 6, "Silkscreen and solder mask"): Altium's overlay and solder layers are four layers of the board
— top and bottom silkscreen, top and bottom solder mask — each holding lines, rectangles, circles, polygons and text. On a
mask layer a graphic is an opening, as Altium's solder layer and KiCad's F.Mask hold it: a filled shape opens its area. How
the mask meets pads and vias (expansion, minimum web, vias covered) is a board setting beside them. They are written into the
native KiCad board in KiCad 10's own form, and KiCad plots and checks them; they do not touch the copper or its fill.
The owner then asked for the mask's colour to be chosen there too: it is the board's stack-up colour (also in Board setup),
offered in the panel as swatches, with white and yellow added to the colours board houses make; the silkscreen is printed
black on a white mask and white on the rest.

Added by the owner on 2026-11-17 (what the PCB place needs for an AI to design any board, the PCB navigator as a tree, and the
layer stack; "مولتی لیر" is multilayer, "زخامت" thickness, "لیاتی" is taken as "the layer"):

156. **An AI designs any PCB here, at Altium Designer's level or better — and the stack of layers is the person's to shape.**
     - **What it takes is found, planned and built.** Every feature and capability the PCB place needs so that an AI can
       design practically any board, as Altium Designer does it or better, is worked out exactly and completely, planned
       and implemented.
     - **The navigator on the left is a visual tree.** Its contents are grouped, and each group shows what is under it as a
       tree — a group, then its nets written under it, joined like a timeline — and so the other tabs: states, shape and
       hierarchy made visual.
     - **Board setup defines the layers, multilayer and logically.** Layers are added, reduced and deleted right there; only
       the top and bottom layers cannot be deleted. A board may also have a single layer. More than six copper layers may be
       wanted. Each layer is configured there, visually: its thickness, everything its manufacturing needs, even the colour
       it is shown in. The solder mask is configured as itself — its colour and settings — for the top and the bottom
       separately: they may have different colours. Better UI/UX than before.

How it was taken (section 6, "Layer stack" and "PCB navigator"; the plan is `docs/pcb-altium-plan.md`): the plan audits
Altium's PCB capabilities against what is built, each Done / Partial / Missing, and orders the rest in four phases; phase P1
was built the same day — the stack, the editor, the tree, the agents' schema. "Delete a layer" is taken out of the middle
(the dielectrics on both sides of it become one); the top and the bottom copper stay, and a board becomes single-sided by
choice ("Single-sided", with its copper on the top or the bottom), not by deleting one of them. Counts are 1, 2, 4, 6, 8 and
10 in the board (KiCad builds even counts, and circuit-json names eight inner layers); while drafting, an odd count is shown
and Apply is refused with the reason. A layer's colour is how the window draws it — never manufactured — and a side
without silkscreen or mask prints nothing drawn there. Impedance is not computed: the dielectrics carry εr and tan δ for a
fabricator, not for a field solver.

Added by the owner on 2026-11-18 (the project's files, on how they were named; it replaces the names of briefs 90 and 91):

157. **Two files, each with its own extension, and one Open project.** An exported project does not end in `.zip`: the
     whole project zipped is a **`.robotstudio`** file. The project's own file inside a project folder is the
     **`.rsproj`**. There is one way in, **Open project**: a folder that is unpacked is opened by picking its project
     file; a `.robotstudio` file is picked, unpacked, and the work goes on from there.

How it was taken (section 6d, `docs/project-format.md`): the manifest is `project.rsproj` (it was `project.robotstudio`), an
export `<name>.robotstudio` (it was `<name>.robotstudio.zip`) — still a plain zip inside, so any zip tool opens it once it is
renamed. Open project's dialog shows the two together; a reader tells them apart by what the file holds (a zip begins `PK`; a
manifest is JSON with a package `format`), never by the name, so an export of a robot called "project" is not taken for a
manifest. A `.robotstudio` is unpacked, as before, into a new folder of the app's projects folder. What was written before
still opens: a folder whose manifest is `project.robotstudio` is read as it is and the next save renames it (the recent list,
its picture and the project opened last follow it); a `.robotstudio.zip` export is unpacked like a new one, and is offered as
a second choice of the dialog ("Older Robot Studio export"); a single-file project from before packages, also `.rsproj`, is
known by having no package `format`. A project file under a name of its own is refused with what to call it.

Added by the owner on 2026-11-18 (what a board still needs to be made and to work; regions rebuilt on request, their properties
on a double-click; the rule check seen on the board; numbered 158 because 157 is the project files' brief of the same day):

158. **Regions are rebuilt when the person asks, their properties open where they lie, the rule check is seen on the board,
     and what a board house still needs is made.**
     - **What is missing is found and built.** What the PCB place still lacks for a board to be designed, for the files a
       maker builds it from, and for it to work, is found and put in.
     - **A region has all its properties, set by a double-click on it.** A copper region (a pour, drawn by its contour) has
       the whole of its properties, as Altium's polygon pour has them — its clearances and everything else defined for it —
       and a double-click on it opens them right there.
     - **Regions are not rebuilt by themselves.** As in Altium by default, a region is not rebuilt when a track is moved: it
       is heavy work, and the board has to stay quick. When something changed on a board with regions, the top of the board
       says so — a "Rebuild regions" button comes, the person presses it and sees the regions being rebuilt; rebuilding them
       automatically is a choice there.
     - **Rule errors are seen.** The design-rule check has a UI of its own, as Altium's or better, and on the board the tracks
       and whatever lies over another where a rule is broken are marked, so that the eye sees where the errors are.

How it was taken (section 6, "Regions rebuilt when asked", "Region properties", "Rule check" and "Fabrication outputs"; the
audit is `docs/pcb-altium-plan.md`, "P2, what brief 158 built"): a region is a copper pour (a keepout, the other kind of
region, has its properties on a double-click too). Rebuilding is a setting of the board (`pcb.regionRebuild`), absent — only
when asked — by default, so agents and people see the same board: an edit is then checked against the board as it stands
(KiCad's DRC without a refill where net classes or keepouts of copper need it) and the regions keep their last fill, which
counts as copper — as Altium and KiCad keep a pour until it is repoured — hatched and marked out of date until "Rebuild
regions". "Auto rebuild" is the earlier behaviour: every path refilled and checked before it is stored, everything else
rebuilt in the background. The full rule check is KiCad's, run when asked, regions rebuilt first as KiCad does; the board's own
checks after every change stay as they were. What the board still needed for a maker was what KiCad writes and the package
did not have: ODB++, IPC-2581, IPC-D-356, a drill map and report, assembly drawings and statistics; the rest is in the plan's
order (an outline that is not a rectangle first).

Added by the owner on 2026-11-18 (after brief 158; two messages — the second: "do not stop until the work is finished"):

159. **A region is picked where it is, the board's right-click adds what only a PCB has, and what was still missing is
     built.**
     - **The missing features are added** — the list given with brief 158, without stopping until it is done.
     - **A region can be found, selected and edited.** A click on a region selects it, a double-click opens its properties
       — the owner could do neither: it was not clear where the region was, and it seemed not to be selectable at all. Its
       functionality is made full and complete.
     - **Right-click adds.** On the PCB the right-click menu adds what a person may add there that is not necessarily in the
       schematic: a region (there can be several), a via, a hole — "someone wants to add a hole: how do they do it?"

How it was taken (section 6, "Region picking", "Adding on the board", "Board shape", "Measure", "Test points", "Pad mask and
paste", "Fabrication drawing", "Scoped rules" and "Arranging components"): a region is picked by its area, as in Altium —
wherever no part, pad, track, via or graphic is under the pointer — and the region under the pointer is outlined before the
click; overlapping regions are taken in turn by clicking again. The right-click of the board adds a copper pour, a keepout, a
via, a mounting hole, a test point, text, a mask opening, a dimension, a route and a measurement at the point clicked; since
pours often cover the whole board, a region's own menu has the same Add items under its own. A hole is the board's mounting
hole (non-plated), sized for a screw by ISO 273 from the fastener library's thread table. The list given with brief 158 was
built whole in this turn, in the plan's order: the board's own outline (rounded corners, an outline of its own, cutouts), a
measure tool, test points, a pad's own solder mask and paste, the fabrication drawing (dimensions and notes on KiCad's
Dwgs.User), scoped rules (nets, two net classes, layers, an area — Altium's room — compiled to KiCad custom rules; they only
tighten, since the window's quick checks know the board's rules alone and a looser rule is a net class's job) and several
components selected, dragged, aligned and distributed together. What is still open is in "Not built yet" and
`docs/pcb-altium-plan.md`.

Added by the owner on 2026-11-18 (the sample board and the 3D board, then two messages while it was being built — the board's cut
as a layer, and one layer selected at a time):

160. **The sample board shows what the PCB place can do, the 3D board can be drawn realistically, and its regions bar stays in 2D.**
     - **The sample shows the features.** The hexapod's carrier, which opens by default, carries an example of every feature of
       the PCB place — or of what such a board needs; what was missed is put in.
     - **A realistic display of the 3D board.** The 3D board has another way of being drawn, a realistic one, close to a
       rendered picture.
     - **No regions bar in 3D.** "Auto rebuild" has no place on the 3D board.
161. **The board's cut is a layer, and its shape is the person's.** The outline the board house routes (by CNC) is a layer of
     its own, and the final cut is defined there by the person: its corners may be rounded, the board may have a shape of its
     own.
162. **One layer is selected, and the panel on the right shows that layer's own settings.** Selecting a layer showed the solder
     mask's colour and drawing tools whatever the layer was. As in Altium Designer, the layer selected is that one layer —
     not the top copper, the bottom copper, the inner ones and the silkscreen together — and the panel on the right shows the
     settings and controls of that layer alone.

How it was taken (section 6, "Sample board coverage", "Realistic 3D board", "Board outline as a layer" and "The current layer"):
the carrier lacked what brief 159 built — its outline is now rounded (R5, the 3D carrier with it) and it has four test pads on
its rails, each on its rail's own copper so nothing was routed for them, labelled on the silkscreen; brief 159's other features
it already showed (a scoped rule, a pad's own paste and a cutout were left out, as nothing in its circuit needs one — brief 118:
no feature is invented for show). The realistic display is the robot's realistic studio (brief 135) with a board's occlusion
distances and a satin, lacquered mask; the review marks are left out. "Edge.Cuts" is the outline's layer, KiCad's name; the
outline of its own now rounds each corner by its own radius, and the board's box is the box of the cut as routed. "The panel on
the right" is the layer panel the layer list opens (it was the Silkscreen & mask panel); the status strip selects the layer,
and the panel follows when it is open.

Added by the owner on 2026-11-18 (on the first version of brief 162):

163. **Single layer shows the current layer, and a layer has its Properties and its menu.**
     - **Single layer is the current layer.** With single layer mode on, the layer selected — the top mask, say — is shown
       as it is, and everything else greyed, so it is plain what the top solder mask lies over on the top copper.
     - **Properties on a double-click, a menu on a right-click.** How to choose the top silkscreen's colour was not easy to
       find. A double-click on a layer opens its Properties; a right-click opens its context menu, with Properties and what
       else is needed — an eye to show or hide it. Every layer is shown by default.

How it was taken (section 6, "The current layer"): single layer mode draws every shown layer, the current one as it is and the
rest grey and out of reach, as Altium's single layer mode; a mask shown alone draws where it is open — every pad of its side
with its own expansion or the board's, the vias when they are not tented — over the grey copper. A click on a layer makes it
current (an open panel follows); its Properties are the layer panel of brief 162. "Every layer is shown by default" holds for
the outline too, which gained an eye.

Added by the owner on 2026-11-18:

164. **Holes are picked and moved, and the drilling has a mechanical layer of its own.** A hole can be selected and moved. The
     outline says where the board is cut; a mechanical layer is for the drilling — vias, pins, holes, whatever is drilled.

How it was taken (section 6, "The current layer" and "Drills"): the holes a person places are the board's mounting holes — they
are picked and dragged on the board; a via moves with KiCad's Drag (brief 152), a pin hole with its footprint. The drill layer
("Drills") stands beside the outline in a group "Mechanical"; its eye is the view's holes; as the current layer it draws the
drill map — plated and not plated apart, each with its size — and its Properties are the drill table, as a drill report gives it,
and the mounting holes with their place and size. KiCad has no such layer: its drill files and drill map are made from the same
holes (brief 158).

Added by the owner on 2026-11-18 (sent with a picture of the board zoomed in on its pads, vias and tracks):

165. **Net names on the copper when zoomed in, and a broken rule painted on what breaks it.** Zoomed in beyond some point, the
     names of the nets are written small on the vias, on the pads and the like. And when the rule check finds an error, a
     danger or error sign comes onto it, and a pattern — white, say — fills the pad, the via or whatever it is, so the person
     sees at once that there is a rule error there.

How it was taken (section 6, "Net names on the copper" and "Rule check"): names are written once they can be read (7 px on
screen), white with a dark rim — inside a pad (its number above it when pad numbers are asked for), inside a via, along each
straight piece of a track wide enough to hold it, upright —, as KiCad and Altium write them; the pad labels beside each pad
went. The copper a violation names is filled with white stripes over its halo and carries a warning triangle (red for an
error, amber for a warning); the clickable mark where its items meet is the same triangle, and so are the board's own quick
checks.

Added by the owner on 2026-11-18 (the Schematic place as a whole, and its right-click menus):

166. **A schematic from the most basic to the most advanced is designed here — and the right-click adds.** Check the whole
     Schematic place and analyse it: what features and capabilities it needs so that a schematic project, from very basic
     to very advanced, can be designed in it. Add what is missing. Take care of the right-click menus: the important
     things — Add above all — belong there. Make a list first, then implement it and correct the Schematic place.

How it was taken (`docs/schematic-feature-plan.md`, the list, and section 6, "Schematic: adding and documenting"): the list is
what Altium Designer and KiCad's Eeschema have, area by area, each built, partly built or missing, in three steps; the first,
S1, was built the same day. A power port and a net label are not objects of their own in this model (a net is pins joined):
"Connect to GND / a supply / a net…" on a pin is their place, and the sheet draws them. Part ids never change, so annotation is
left out. The owner then answered "Start S2" the same day, and the second step was built (section 6, "Schematic: checking and
pages"): KiCad's ERC in the window, a page's frame and title block, lines, arrows and rectangles, the order of pages, a bend
dragged by itself and a wire broken into one, and a net's class from its wire. Then "Start S3", the same day: the third step
is built in batches, each merged before the next — S3a (section 6, "Schematic: rules and channels"): how strict KiCad's check is,
directives (a differential pair, a length) set from a wire, a piece of circuit repeated as channels; S3b (section 6,
"Schematic: buses and 45° wires"); S3c (section 6, "Schematic: symbols"): the symbol editor (pins on four sides of a box stand in for turning it, whose writing would stand on end); S3d
(section 6, "Schematic: KiCad's libraries and schematics"): KiCad's symbol libraries, several units of a chip as one box whose pins say their unit,
and opening a `.kicad_sch` — read through KiCad's own netlist, its symbols where KiCad has them, its wires drawn again. The owner
then said "continue" (2026-11-19): S3e (section 6, "Schematic: a component from nothing") — a component no library holds, defined
in the window by its pins and a footprint of KiCad's, and changed whole afterwards. KiCad's De Morgan drawing was left out: the
studio draws a chip as a box of its pins, so an alternate drawing has nothing to change. Then design blocks, the owner's choice of the
two left (S3f, section 6, "Schematic: design blocks"): a piece of circuit kept on this computer and placed again, here or in another project.

Added by the owner on 2026-11-18 (on choosing the silkscreen, the mask and the like from the PCB's bottom tabs):

167. **The layer chosen stands out, and the rest goes grey.** Choosing the top silkscreen, the bottom silkscreen, the mask and
     the like did not fade the other layers. When a layer is chosen from the tabs at the bottom it is seen very well, and the
     others are much paler, toward grey, so the eye tells at once its tracks and whatever else belongs to it.

How it was taken (section 6, "The current layer"): as KiCad's high-contrast mode, on whenever a layer is current — "Dim other
layers" under View objects turns it off. The others are faded toward grey and can still be picked; single layer mode (brief
163) is the stronger form, grey and out of reach.

Added by the owner on 2026-11-18 (the marking of components, the regions' nets, vias in a pour, parts on the bottom):

168. **Components are marked professionally on their layers, a region says its net, a via joins its pour, and a part can go on
     the bottom.**
     - **Agents are told how to mark a component.** The MCP server tells an AI that a component's footprint carries graphics on
       each of its layers — the top silkscreen above all: the part's shape on the marking — and that it must be done very
       professionally and beautifully.
     - **A region says its net**, GND for instance, without cluttering the board.
     - **A via in a region of its net joins it with no gap**, as vias are joined to pours by the standard of the trade.
     - **Components can be placed on the back of the board.**
     - **The sample's components are marked completely**, on their layers, and the standard library's resistors, capacitors and
       the like are checked to be marked completely too.

How it was taken (section 6, "Component marking", "Region net names" and "Vias in a pour"): a footprint gained `silkMarks` — texts,
filled shapes and dots — beside its silkscreen outlines; agents learn both through `define_module` and a paragraph of the
server's instructions (what goes on each layer of a footprint, and how a professional board marks a part). The sample's eight
carrier footprints are marked as a board designer marks a module socket — the module's board edge, a box round each header, a
pin-1 triangle, the pins' names as the module prints them, its name and which end is which —, the terminal and the resistor
with KiCad's own library marking, the test pads with KiCad's ring; the standard library already carried KiCad's whole marking
(only KiCad's own 0402 inductor is bare). The vias were already joined solidly (KiCad joins a via to a pour of its net without
spokes); what looked like a gap was the dark rim the window drew round every via, which went. Stitching now also keeps off printed
text, so no via makes a name illegible. "Flip" (L, the right-click menu, the canvas tools) puts a part — or the parts selected —
on the other side; the Placement fields could already, but nothing on the board said so.

Added by the owner on 2026-11-18 (on the PCB's navigator, its 3D board and its layers; sent while brief 168 was being merged):

169. **A thing picked is let go by picking it again, a component in 3D is called out, and "All" shows every layer.**
     - **Picking again lets go.** In the navigator on the left — Nets, Components, Layers — a thing that is picked (a layer, a
       component, a net) is no longer picked when it is clicked again; that is the default.
     - **A component in 3D is called out**, as films do it: a line rises from it, and beside it are written its name and a few
       clear, orderly, limited things — and a button-like link to its code, so the person works with it easily.
     - **A double-click on a component in 3D** opens its details on the right.
     - **"All" is the last choice of the layers.** Picking a layer picks it out, which is right (brief 167); "All" dims nothing,
       every layer in its own standard colour.

How it was taken (section 6, "Component callout" and "The current layer"): the callout is for the one component selected — in 3D,
from the navigator or by a click on it there —: a thin blue line from its top (from its underside on the bottom), a dot where it
starts, and a card at its end with its reference, its name, its module, its side, pads and nets, a lock when it is locked, and
**Code** (a programmed one: its main file in the Code place) and **Details**. A layer is "picked out" while other layers are dimmed
or greyed; letting it go turns both off and puts its panel away. A net picked from the navigator still opens the 2D board, where a
net is drawn; it is let go the same way.

Added by the owner on 2026-11-18 (MCP for schematics and boards):

170. **Agents design schematics and boards through MCP with nothing missing.** Check that the MCP server fully supports what an AI
     agent does to draw a schematic and lay out a PCB: adding components, updating, editing and deleting them in the project's
     library, putting them on the schematic and wiring them, placing them on the PCB, seeing the DRC errors, adding every kind of
     element. Whatever is missing is added; a tool that does not exist yet is made.

How it was taken (section 6, "MCP for boards"): an agent's whole session was run against a private server — a part of its own in
the project's library, standard parts, nets, pages, notes, placement on both sides, a pour, holes, a via, a test point, text,
routing, filling, ERC and DRC, edits and deletions — and what failed or was missing was built: every tool refuses an argument it
does not take (they were dropped silently: connect_pins' "name" for "netName" left nets unnamed), the project's library has
`list_project_modules`, `update_module` and `remove_module`, a mounting hole is added and moved by `set_pcb_mounting_hole`,
`standard_component place` puts a passive on the main board, a pour or keepout gets its id made and takes its net by name, and
`get_schematic_sheet` reads the main board when none is named. The session is a test (`agentBoard.e2e.test.ts`) that ends with
KiCad's DRC reporting nothing. A second session the next day ("continue"), on the advanced tools — a KiCad library symbol, a bus,
the frame, shapes and notes, the symbol editor, copies and channels, the rule check's settings, an export; a four-layer stack, net
classes, a rounded outline with a cutout, align and locks, a path routed by hand and its width changed, a plane, a keepout,
teardrops, stitching, marking, mask and paste, a scoped rule, the fabrication drawing, the DRC and the fabrication package — found
three faults, fixed: PCB Align refused every part that is not the catalogue's (a standard part, a project's own module) — in the
window too —; the rule check's severities could only be set all at once; and a DRC violation did not say which track, via or pad
of the board it is, so an agent had to find it by position. Each violation now carries `copper` with their ids.

Added by the owner on 2026-11-19 (on the callout of brief 169, with a picture of a capacitor called out on the 3D board):

171. **A click outside the callout lets it go.** On the 3D board a component picked is called out (brief 169); a click outside
     that box closes it by itself — it does not stay open.

How it was taken (section 6, "Component callout"): a click on the 3D board that lands on no component — the board, the space
round it — lets the selection go, and with it the callout; a drag that turns the view does not (three's missed click counts
only a click that did not move), and the callout's own card and buttons take their clicks without closing it.

Added by the owner on 2026-11-19 (on the callout again, with a picture of it open beside the Details panel):

172. **The callout closes when its details open, has a ×, and is not shown while the panel on the right is open.** Pressing
     Details closes the callout by itself; the callout has a × to close it; and clicking in the Details panel on the right does
     not leave the box open over the board.

How it was taken (section 6, "Component callout"): the callout is not drawn while the Details panel is open; Details (and a
double-click) put it away for that component, so closing the panel does not bring it back; its × puts it away and leaves the
component selected, for the canvas tools; selecting a component again brings it back. A click on the card's buttons used to
travel on to the 3D view as a click on the board and let the component go: the card now stops its clicks.

Added by the owner on 2026-11-19 (with a picture of a component's Details on the PCB):

173. **See it on the schematic, from the PCB's details.** In the Details of a component on the PCB — on Overview, above Position
     locked — a choice takes the person to the schematic and shows the part there, with a highlight round it, animated perhaps,
     so the eye finds at once which part of the schematic it is.

How it was taken (section 6, "PCB details"): a card "See it on the schematic" that names the page and the board; it opens the
part's own page (not the board's first), selects the part, frames it if it is not in view and draws a ring round its symbol that
sends out three waves and fades in about three seconds. "Show on the schematic" of the board's right-click menu and the
Schematic link at the foot of the panel do the same. The ring is the schematic's: Find, the navigator's list of a page's
components and the rule check's violations ring the part they show too.

Added by the owner on 2026-11-19 (the Build place put in the order a robot is really built in, the making told shop by shop, and
the printer after it):

174. **Build is the order a robot is built in — buy, make, the boards, assemble, the apps — and the making is exact, shop by shop.**
     - **The Build place is corrected and put in order.** Its steps follow the logic of building: first what is **bought**;
       then what is **made** — 3D printing, CNC milling, turning, threading, tapping, whatever it takes; then the **boards**
       — ordered, the PCB made, assembled, tested, programmed; then the **assembly**, where everything comes together, with
       room for its steps; and last the **applications and tools** that belong to the robot. It may need software on a
       server or a site, on a PC, on a phone: these are told apart and listed under that step as a hierarchy, so that a
       person goes there to see an app, build it or deploy it.
     - **The making is detailed and exact.** A workshop has a 3D printer, a laser, CNC: each is shown precisely, with its
       details.
     - **Agents are told the rules of each process.** A thread is not tapped into a 3D-printed part: nuts with a thread are
       heated in with a soldering iron. Such general guidelines are in the MCP documentation, and the agent is told to keep
       them when it designs a part for a printer and the like — by the tools, and by what is standard on the market.
     - **Then the printer itself.** In the end the printer part has slicing, configuration and calibration: at this stage the
       UI is made right; afterwards a sub-process works on the printer — a slicer, installing printer drivers — so that one
       button sends a part straight to the printer and prints it. Printers are then configured in the software, and have a
       calibration: a gauge to print, measured with a caliper (this 4 mm hole comes out so, 8 mm so, 10 mm so, in this
       material) — though the AI makes a first calibration itself, from what it knows and what is on the Internet about the
       person's printer. MCP and its documentation take all of it into account.

How it was taken (section 6, "Build: the five steps", "Shops and process rules", "Circuit boards in Build", "Assembly steps" and
"Apps by platform"): the five steps are Buy, Make, Circuit boards, Assemble, Apps & tools; the build folder is numbered the same
way (`1-buy` … `5-apps`), and `export_build`'s steps are now buy, make, boards, assemble, apps (they were make, board, buy,
program — a folder written before is cleaned up as it is written again). No mock-up file was made first: the owner asked for
the UI to be put right and the work started, so it was built on the real data and looked at in a sandbox. **Make** is told by
*shop* — the machine a part's shape comes from: 3D printing, laser cutting, CNC milling, CNC turning (a machined part is told
apart by the first step of its route), sheet metal — each with its parts and their routes, then the bench work after the
machines (drilled, reamed, tapped, pressed in) with the tools it takes. **The rules of each shop** are data
(`core/processGuides.ts`): shown folded under the shop, read by agents with `get_process_guide`, and the four that the design
itself can be held to are checks (`make.print_thread`, `make.fit_step`, `make.print_tolerance`, `make.laser_hole`). Their
numbers were looked up, not remembered (Protolabs Network / Hubs, CNC Kitchen, Ponoko, Xometry, ISO 7823-1 — named in each
guide); the heat-set insert table is CNC Kitchen's, and says that other makes differ by a tenth. **Boards**: every board of
the robot (brief 14 — the build wrote only the first before) through four phases — Order, Assemble, Test, Program; "tested"
is a bring-up checklist worked out from the board's rails and test points, not a test that was run. **Assemble**: the design
gives the order (every sub-assembly before the one it goes into, alike ones as one stage, each with its kit), and the steps
themselves are written by the agent (`set_assembly_steps`) — a derived order cannot know what is pressed in first. **Apps**:
an extension says where it runs (`platform`: this computer, a server, a phone) and a button what it is for (`role`: build,
deploy); a build or a deploy is a script of the app that runs on this computer. **The printer** — slicing, printer profiles,
calibration, drivers, sending a part — was left for the next phase in this step (its profiles and calibration followed the
same day, below; the slicer and sending a part are still not built, and the 3D printing shop says so in a line). Open points for the owner:
which slicer core (PrusaSlicer, OrcaSlicer and CuraEngine are the open-source candidates; any of them is a download, which
needs the owner's yes), and which printers to support first.

Asked the same day whether the printer phase should start with the machines' profiles and their calibration, the owner answered
"بله، شروع کن" (yes, start), and that part was built (section 6, "Workshop: machines and calibration"). How it was taken: the
machines are **this computer's**, not a project's — the same robot is made on another printer elsewhere — so they are kept in
the data folder (`workshop.json`) and whether a part fits its machine is told with the build (the Make sheet, the make step,
`get_build_plan`, `get_workshop`), not among the design's issues, which stay the same on every computer. A printer's
calibration is per material, "estimated" (the agent's first guess, in the agent's colour) until the gauge was printed and
measured; it comes to what the slicer is told and never changes a model — a part keeps its nominal sizes. The gauge is made by
the CAD kernel, so its sizes are exact. The slicer, the drivers and sending a part are still open (roadmap item 21).

Added by the owner on 2026-11-19 (the Robot place — the solid design: the assembly and the design of parts; numbered 175
because 171–174 were taken the same day by the PCB callout and the Build place):

175. **The Robot place is fluid, and a sub-assembly or a part is edited in a window of its own, reached through its hierarchy.**
     - **Optimised, fast, without lag.** The design of the robot — the solids, the assembly, the parts — is very optimised and
       quick: moving parts above all is smooth. What can be worked out in the background is worked out in the background;
       what can run in several threads does; what the graphics card can do, the graphics card does. We keep to this from now on.
     - **The hierarchy is in the right-click menu.** A click on a part with the right button shows, in that same menu and very
       compactly, the hierarchy it sits in — the assembly, the sub-assembly, the part under it. A click on any of them goes
       into the editing of that one, and editing opens a tab, a new window, that holds the editor of that sub-assembly or part.
     - **And in its details.** A double-click opens the panel on the right: there too is the part's hierarchy, with a button to
       edit the part itself and one for each of the other levels of its hierarchy.

How it was taken (section 5e, "The 3D view"; section 6, "Fluid Robot place", "Wires and physics off the server's thread" and
"Edited by itself"): **measured first** (brief 154). On the hexapod (480 parts), in a sandbox: a joint dragged cost the window
24 ms for every move of the pointer and a click on a part 47 ms — every one of the 480 parts was drawn again by React for a
pose or a selection — and the server's thread stood still for 0.4 s after any change and up to 1.4 s after a move, laying the
wires. Now: 0.7–2.3 ms for a move of the pointer, 6–7 ms for a click, and the server's thread no longer waits for the
wires at all. **"The graphics card does it"** was taken as: a part is drawn once, and after that only its transform is
written — a joint dragged, the gizmo, a motion, the physics move the robot without anything being drawn again by React or any
geometry being made. Drawing the robot itself is still a draw call for every part (937 for the hexapod, 2–5 ms a frame):
batching identical parts into instanced draws is the next step, and is not built ("Not built yet"). **The editor** is, as in
SolidWorks, the thing opened by itself: a sub-assembly's window draws only that sub-assembly, with its own outline, and what is
added there goes into it; a part's window shows the part alone in its own frame, with its details pinned beside it — and, for a
part made here, a tab **Shape**: a part made from a template has its dimensions there, a number typed over being the new design
at once for every part made from it; a part an agent designed as features shows the list of them (a person does not edit those
here — there is no feature editor yet, roadmap 3g). A bought part has nothing of its design to edit: its window shows it, its
data sheet and its mounting points. A wire has no window (it has no shape of its own). It is the same project in every window:
what is changed in an editor changes in the robot. "A tab, a new window" was taken as a window of its own (brief 115), which is
what the studio has; the main window keeps the Robot place.
Added by the owner on 2026-11-19 (the PCB, while the pointer is over copper; numbered 176: 175 is the Robot place's brief, written the
same day in the main checkout):

176. **The net under the pointer stands out.** On the PCB, the track under the pointer — that is, its whole net, on every
     layer — is highlighted while the pointer is on it: over a ground track, all of ground. The rest goes grey — the other
     pads at least — so the eye follows that path.

How it was taken (section 6, "Net under the pointer"): on the 2D board, with Select and while nothing is routed, drawn,
measured or dragged, the pointer over a track, a via or a pad lights its net: its tracks, pours, teardrops, vias and pads on
every layer, its pads and vias ringed; every other net's copper turns grey — tracks, pads, vias, pours, teardrops, airwires
and net names. It goes when the pointer leaves the copper. The 3D board does not do it.

Added by the owner on 2026-11-19 (on brief 176, as it first was):

177. **The net under the pointer really lights, on copper only.** Over a track on Top copper nothing lit up and the tracks of
     that net could not be told apart. And the highlight belongs to the copper layers — a copper layer picked out, or All —
     never while the silkscreen, the solder mask and the like are.

How it was taken (section 6, "Net under the pointer"): most of the carrier's tracks run under a module's footprint body, which
lies over them and took the pointer, so the track never knew it was under it. The net is now found among everything under the
pointer — the first track, via or pad there, through a body —, once a frame however fast the pointer moves. It lights while a
copper layer is picked out or none is (All); not with the silkscreen, a mask, the drawing, the outline or the drills.

Added by the owner on 2026-11-19 (with a picture of tracks running over a servo driver's footprint):

178. **A track over a component is picked and moved like any other.** Where a component lies over the tracks, the pointer over a
     track did not change to the state in which it is selected or moved; elsewhere it did. On the PCB a track is picked and
     moved wherever it runs.

How it was taken (section 6, "Editing copper where it lies"): a component's area, where it is picked, is no longer its drawn body
lying over everything: it is an invisible copy of its courtyard drawn under the copper, so a track, a via or a pad over a
component takes the pointer — its cursor, its click, its slide and drag — and the rest of the component's area picks and drags
the component as before. The drawn body takes no pointer.

Added by the owner on 2026-11-19 (a chip of many pins, while its units were being started; numbered 179: 178 is the main checkout's PCB brief of the same day):

179. **A chip of many pins is one part drawn in several boxes, kept in one bundle; and a part's details show its footprint.**
     - **Sub-components in a bundle.** Some components have many pins — 100, 200, 500 — and have to be drawn as several
       sub-components, their memory and their other blocks apart, as Altium does it — but better: the sub-components of one part
       (one part, one footprint; two, three or more boxes) stand inside one bundle — a dashed frame on a very transparent ground,
       with the part's name in it — so that a person sees at once that it is one part split into several boxes. The pins of each
       sub-component take nets and wires like any pin.
     - **The footprint in the Details.** In a component's Details on the schematic, beside its 3D picture, a square button switches
       to its PCB drawing — its footprint — and back.

How it was taken (section 6, "Schematic: sub-components"): a module may name its sub-components (`units`) and say which each pin is in
(`unit`); a KiCad multi-unit symbol brings its units, and a person or an agent splits any box as a symbol edit of the project (brief
166, S3c), so a catalogue part is split without being changed — at a click (supplies apart, or ports by the letters their names begin
with) and then pin by pin. The boxes of a part stay on its page, in its bundle; where each stands is kept by the part, from its first
box. The footprint switch is in every place's Details, for every part that has a footprint.

Added by the owner on 2026-11-19 (a central Settings place; numbered 180 because 177–179 were taken on `main` the same day):

180. **One Settings place: the settings of each place, then what the studio connects to — set for every project, and
     overridden by a project.**
     - **The places in their order.** A central Settings place: on its left Schematic, PCB, Robot … in the order the top bar
       shows them, each with its global, general settings to choose and set.
     - **Under a line, what is not a place but uses settings.** A 3D printer above all: a person may have one or several, each
       with its own configuration. Building the printer is not this work, but the place is made for it: once printing is
       added, its printers are set up there — and so is anything else the studio connects to and controls.
     - **The person's settings, and a project's over them.** These are the settings a person sets for the software; later,
       when people sign in, they are stored on Robot Studio's own servers and come back from there. A project may have
       settings of its own that override any of them; the general ones are set here.
     - **A gear beside light / dark.** An icon for Settings beside the theme's in the top bar opens the page.
     - **Graphical where it helps.** Wherever a picture lets the person see what they are setting, the setting is shown with one.

How it was taken (section 6, "Settings"; section 5b, "Settings"): the settings are one table (`core/settings.ts`): a key, a page,
a heading, what it changes in a line, its kind (choices, a number with presets, on / off, a folder), its default, whether it
follows the person (`user`, the part that will go to an account) or stays on this computer (`machine`), and whether a project may
set it (`project`). The person's own are `settings.json` of the data folder; a project's own are `Project.preferences`, its
package's `settings.json`, set as one Undo step — only the conventions of a design may be: the snap steps, which pins a sheet
opens with, the corners of a drawn wire, a new board's units and how its regions are rebuilt. Every setting does something:
none was added that nothing reads. Pages with settings: General, Robot, Schematic, PCB, Code, Build (Motion, Parts and Project
have none yet, so they are not listed); under the line: the Workshop — the printers, lasers, mills and lathes of brief 174's
second step, built on `main` an hour earlier by another agent, each with its own settings and a printer's calibration — Agents,
Programs (KiCad, the router, the board compiler, clangd, Python) and Libraries. The theme and how the robot is drawn are window
state, shown on their pages with pictures and the same for every project.

Added by the owner on 2026-11-19 (the board of a PCB in the robot's solid design; numbered 181: 177–180 were taken the same day by
the net under the pointer, tracks over components, the schematic's sub-components and the Settings place):

181. **A circuit board is in the robot as one module made from its PCB, and follows its PCB by itself — in the background, not while the PCB is edited.**
     - **One module, not a part.** The PCB designed for a board comes into the electrical side of the robot's hierarchy as one
       module. It is not a part somebody adds and models: nothing of it is edited or worked on in the mechanical design.
     - **Edit goes to the PCB.** A double-click on it; whoever wants to edit it goes to the PCB place of that project, on that board.
     - **Several PCBs.** As a project may have several schematics, each with pages of its own, it may have several PCBs. The
       structure and UI for that — "Project boards" — is there and stays tidy and exact.
     - **It updates by itself.** When the PCB is updated, the module in the robot's solid design is updated automatically.
     - **In the background, and not on every move.** The update is a background process that never slows the software. While the
       PCB is being changed — things moved about — it must not run again and again and build and put the result there: when the
       work is done and the person goes from the PCB to the robot, the build runs then — or when Save is pressed. That is far
       better optimised, and the board designed here and the one there stay in sync.

How it was taken (section 6, "Board in the robot"): a board of the project is in the 3D assembly as **the module its PCB makes**
(`core/boardModule.ts`): the outline with its cutouts pulled to the stack's thickness, every drill (mounting holes, drilled pads
and unplated holes of what is placed), a mounting point at each mounting hole (what the board stands on, what stands on it, a
screw from above) and a site for each placed component; its colour is its solder mask's. Copper, pours, vias and silkscreen are
not part of it, so routing never makes it stale. It is kept in the project as a module marked with its board and the PCB it was
made from; nobody defines, changes, copies or swaps it, and it has no window of the solid design: its "Edit" is "Edit in PCB".
**The components placed on the PCB are seated on the board in 3D where the PCB has them** — on their side, turned as placed, a
module's `carrier_gap_mm` above the face — and held there by a mate onto the board's site, so they go where the board goes; they
stay parts (their pins, wires and details are theirs). In the outline they are listed under their board, and the board is a
level of their hierarchy. **"Automatically, in the background, not on every move"**: the server knows which boards are no longer
as their PCBs are (a comparison of what the PCB makes with what is kept) and builds them again as a job — the kernel in its
worker thread — when no connected window shows the PCB place (the person went on to the robot or anywhere else), when nobody is
at a window at all (an agent's edits, after a pause of 0.6 s), or when it is asked for: Ctrl+S in the PCB place ("Save"), "Update
now" in the board's details, `sync_board_3d`. What is stored is no Undo step of its own: Undo takes a PCB edit back and the board
follows again. A board is put into the robot once, explicitly (Add → Circuit board, `place_board_in_robot`) — a board with
components that is not there is reported — and **a board that was modelled by hand becomes the PCB's module where it stands**
(`replace`): same part, same place, its mates kept on the mounting points that are still there. So that a board with a few
hundred drills is built in about a second, the kernel cuts a run of holes in one boolean. The reference hexapod's hand-made
carrier is gone: its board is the one its PCB makes. Open point: the owner's own open project still has the hand-made carrier —
it is brought up with one undoable step (`place_board_in_robot replace`), which was not done without being asked.

Added by the owner on 2026-11-19 (with pictures of a component's Details on the schematic: the hierarchy with its Edit buttons, and
the tiles and cards under the picture):

182. **On the schematic a part's details have no hierarchy, and their first action is the PCB.** The hierarchy of the robot
     (the robot, its sub-assemblies, the part, each with Edit — brief 175) is not needed in the Details of a component on the
     schematic: it goes from there. Under the three tiles (mass, size, how many) come the actions, and the first of them is
     **See it on the PCB** — or, when the part is not on the PCB yet, **Add it to the PCB**.
     - **Two kinds of part.** Said while it was being built: a schematic holds parts that belong to a PCB, and parts that do not —
       the actuators, motors and the like, which are in the Motion group. For those the link is not the PCB but the design of
       the robot, in 3D: that is where they are shown.

How it was taken (section 6, "Details panel"): the panel beside a schematic sheet shows a part without the hierarchy, which stays in
the 3D places; the card "See it on the PCB" names the board, the side and where it lies, and opens the PCB place on that board with
the part selected; "Add it to the PCB" places its footprint in the middle of its board, to be moved there, and does the same. A part
on no board — an actuator, a motor, a battery, a module not mounted — has **See it in the robot** instead: its group and where it
sits in the robot, and the Robot place opened with it selected.

Added by the owner on 2026-11-19 (asked which slicer core should be downloaded and connected, the owner answered "PrusaSlicer"; then,
while it was being built, the second message — numbered 183: 178–182 were taken the same day on main):

183. **Slicing is done by a standard open-source slicer built into the app; an AI only checks it; agents work with it through MCP, up to the file given to the printer.**
     - **PrusaSlicer is the slicer core** (the open point of brief 174).
     - **The AI does not slice.** An AI must not do the slicing itself, nor stand in for that software: the best slicers — open
       source and standard — are put into the program, and they do the slicing. As an AI, all it may do is check that the work
       is being done right.
     - **Agents use it.** The other AI agents that connect to this software work with the slicer, and with everything that
       belongs to the 3D printer, so that the output file is made and given to the printer.

How it was taken (section 6, "Print settings", "Slicing with PrusaSlicer" and "Hand-over to the printer"): **PrusaSlicer 2.9.7**
(AGPL-3.0) is run as a program of its own — never linked into the app — behind `src/server/slicer`: found on the computer, or
installed from its pinned official release (`PrusaSlicer-2.9.7.zip`, 106.6 MB, its SHA-256 checked) after the person's yes. Which
profiles there are and which go together is **asked of PrusaSlicer itself** (principle 7): nothing of a profile is copied or
worked out again here. A printed part says how it is printed **as numbers** (`manufacturing.print`: the face on the bed, layers,
walls, infill, supports), which before were words in its print step; the studio turns the exact solid onto the bed and hands it
over, with the part's settings and the printer's calibration laid over the printer's own profiles. The slices made while this was
built were made through the same MCP tools an agent uses, to check the path — that is all the checking was. **The printer's
"drivers"** (brief 174) turned out to be nothing to install: printers take a file from a card or over the network, so the
hand-over is the printer's **link** — a folder, or its web interface on the local network (PrusaLink, OctoPrint, Klipper's
Moonraker). An agent's send waits for the person's yes every time, and the key such an interface asks for is entered by the
person and never shown to an agent. **Open points for the owner:** (1) PrusaSlicer has one compensation number for holes and
outsides, so a calibration is met half-way (the studio says what stays off), and it ships no profile for Bambu Lab printers:
OrcaSlicer has both (two numbers; those printers) — whether it is added as a second core is the owner's call; (2) which printer
the owner has and how it is reached: nothing has been sent to a real printer, and no file sliced here has been printed.
Added by the owner on 2026-11-19 (on the PCB's padlock in the canvas tools; numbered 184: 183 is the slicing brief written the
same day in the main checkout):

184. **The board starts unlocked, a component locks by itself, and a locked one shows a padlock.** The PCB's lock of all
     positions is open by default, so components can be moved. A component can be locked on its own: its right-click menu
     has Lock / Unlock as a switch, with an icon of each state. A locked component shows a small padlock beside it on the
     board, so the person sees that it is locked.

How it was taken (section 6, "Position locks"): the menu item is a switch drawn at its end (`toggle` of the app's menu): "Lock
position" with an open padlock, or "Position locked" with a closed one and the switch on, one guarded Undo step. A locked
component carries a padlock badge on the top right corner of its courtyard, 16 px at any zoom, in the colour of the Details
panel's lock, never faded with the layers. The reference hexapod no longer locks its placements, so the global lock opens as
open; its fill and stitching were written again for that, the copper the same.

Added by the owner on 2026-11-19 (after being asked which maker the owner's printer is from; numbered 185: 184 was taken the same
day on main):

185. **Every 3D printer is supported, and the person is not asked what theirs is.** The software works with any 3D printer. At
     most it goes and gets what that printer needs — its library, a driver, whatever it is — and installs it; then it works
     with that printer. It must have this flexibility, and it must not ask "what is this, what is it not". There is a design, a
     part; a slicer, which is universal and works with every printer; and a driver for the printer, which the software goes and
     installs.

How it was taken (section 6, "Slicing with PrusaSlicer"): **a printer needs no profile of its maker to be sliced for.** Every
printer of the workshop is sliced for — with its maker's profiles where PrusaSlicer ships them and they were chosen, else with a
**generic profile** the studio makes by itself: a flat PrusaSlicer configuration from the machine's own numbers (bed, height,
nozzle), the G-code dialect of its firmware (Marlin when nothing is said; Klipper; RepRapFirmware), its own start and end G-code
when it has them, and PrusaSlicer's own filament template for the part's material (`Templates.ini`: templates of a material for
any printer). Nothing is chosen and nobody is asked; a slice made so says that it is generic. What a printer's numbers and
firmware are is the agent's to look up from the printer's name — the server's instructions say so — never the person's to answer.
"Universal" is so taken as: **any printer that prints from standard G-code**, which is nearly every filament printer. A 3D printer
has no driver to install as a paper printer has: what differs is how a file reaches it — a folder (its card or stick) works for
every printer, and three network interfaces are built (brief 183). **What this does not reach yet, said plainly:** resin printers;
printers that take only their maker's own file format or network protocol (Bambu Lab's LAN mode, FlashForge, and the like — a
generic profile makes standard G-code, and whether such a printer runs it from its card was not tried); a serial cable;
fetching further maker profiles from PrusaSlicer's online repository (its addresses ship
with PrusaSlicer — "goes and gets its library"; not built); and a generic profile is tuned to nothing: its speeds are
PrusaSlicer's defaults. No printer has printed a file made this way.

Asked whether the next step should be built — finding printers and their profiles by themselves — the owner answered "بله، ادامه بده"
(yes, continue), and it was built the same day: **a printer's maker profiles are found by the studio from its name** — the
model its maker-and-model says, in the variant of its nozzle, accepted only when the bed that profile states is the machine's
(or up to 15 mm less: a profile often states the area printed on), then the 0.2 mm print profile and a filament profile for
each of its materials; they are kept with the printer, marked as the studio's own choice, and never replace a choice somebody
made. And **the printers of the local network are looked for** by multicast DNS, as OctoPrint and Klipper's Moonraker
announce themselves, so an address need not be asked for. Not found this way then: PrusaLink and Bambu Lab printers (the next
step, below), and a printer on another network segment.

Asked next whether Bambu Lab and PrusaLink should be supported in the search and the hand-over, the owner answered "بله، ادامه بده"
again, and it was built the same day, after the protocols were read from their sources (section 2b, "Hand-over to printers"):
**PrusaLink is found** — Prusa's own firmware announces `_prusalink._tcp` (a PrusaLink on a Raspberry Pi also answers as OctoPrint:
it is counted once) — and **a Bambu Lab printer is a kind of link**: found by the notice it sends of itself (its name, address,
serial number, model, LAN or cloud mode), a file put onto its card by FTP over TLS with the access code its screen shows, and — for
"Send and print" — the G-code wrapped as the one plate of a 3MF that its own broker is told to print. **Said plainly:** Bambu Lab
publishes no specification: all of it is what open programs for these printers do (OpenBambuAPI, bambulabs_api, ha-bambulab,
bambuddy), and it was tested here against stand-ins only. With newer firmware such a printer starts a print from the network only
in LAN Only Mode with Developer Mode on — the person's switch, at its screen — and does not say whether it obeyed: the window and
the tool say so every time, and the file on its card can be started at its screen either way. Its G-code is the generic profile's
(PrusaSlicer ships no Bambu Lab profiles): no Bambu Lab printer has run it.

Asked then whether OrcaSlicer should be added as a second slicer core, so that Bambu Lab printers get their maker's own profiles,
the owner answered "بله، اضافه کن" (yes, add it) — the open point of brief 183 — and it was built the same day (section 6, "Slicing
with OrcaSlicer"): **OrcaSlicer 2.5.1** (AGPL-3.0) beside PrusaSlicer, found on the computer or installed from its pinned official
release (`OrcaSlicer_Windows_V2.5.1_x64_portable.zip`, 201.9 MB, its SHA-256 checked) after the person's yes. A printer's profiles
say which slicer they are of (`slicer.core`). PrusaSlicer stays the first: a printer is sliced with it unless its profiles are
OrcaSlicer's, and it alone makes the generic profile; the studio looks for a printer's maker profiles in PrusaSlicer first and then
in OrcaSlicer, so a Bambu Lab printer gets its own by itself. In OrcaSlicer a calibration is met in full — a number for holes and
one for outsides. What it took, said plainly: a release of OrcaSlicer ships its profiles as binary files, which Robot Studio reads
by the layout of OrcaSlicer's own source; its command line resolves a system preset only through presets of a data folder, so the
studio writes three small presets of its own there for each slice and removes them again; and it wants the bed plate named — the
studio names the printer profile's own, else the textured PEI plate, else the first the filament is printed on, and says which on
every slice. No file sliced so has been printed.

Asked whether the next step should be built — choosing the bed plate and the AMS for each printer — the owner answered "بله، بساز"
(yes, build it), and it was built the same day (section 6, "Bed plate" and "Add-ons"). **The bed plate** is a fact of the printer
(`Machine.plate`, one of the six plates OrcaSlicer names — the names were asked of the real program): said, OrcaSlicer slices for
that plate and no other, and a filament that is not printed on it is refused with what to do; not said, the studio chooses as
before and says which. A changed plate makes a slice out of date. **The AMS** is the material in each slot, entered on the
printer's link: a print started from here is fed from the first slot that holds the part's material (`use_ams`, `ams_mapping`
as the open programs for these printers send them), else from the spool holder, and the question before an agent's send says
which. While it was being built the owner's message on add-ons came (brief 200), so the AMS is not in the app: it is part of the
Bambu Lab add-on. Said plainly: the slots are typed in, not read off the printer; one filament a file; trays 1 to 16 as plain
AMS units number them; feeding from the AMS is the doing of the maker's start G-code, so a file from a generic profile is not fed
by it, and says so. No printer has been driven by it.

Added by the owner on 2026-11-19 (on the ways a part's details on the schematic lead on, brief 182; numbered 186 because 183–185
were taken the same day by the printer, the PCB's locks and slicing for any printer):

186. **Wherever a part is shown from elsewhere, it is plain which one it is — selected, ringed, called out.**
     - **In the robot it is selected.** "See it in the robot" opens the 3D design with that part selected, so the person sees
       which it is.
     - **An electrical part in the robot is called out, as on the PCB's 3D board.** A part of the electrical kind — a motor,
       a servo, a board — that is selected in the robot gets the same callout as a component on the 3D board (brief 169): a line
       rises from it and a box beside its top says a few things and leads on — to its schematic page, or to its details.
     - **On the PCB it is ringed.** "See it on the PCB" shows the component on the board with an animated highlight round it,
       so the eye finds which component it is.

How it was taken (section 6, "Shown from elsewhere"): "See it in the robot" (the schematic's Details, its right-click "Show in 3D",
the PCB's Robot link) selects the part, frames it with some 60 mm round it, shows its group if it was hidden, leaves an opened
sub-assembly that does not hold it, and closes the Details panel, so its callout is what is seen. The callout is for one part with
pins selected in the Robot place — not a plate, not a wire, not several parts, not in Motion or control mode —; its card says the
part's group, how many of its pins are wired and the board it is on, and leads to **Schematic** (its page or its device view, ringed —
brief 173), **PCB** (where its footprint is placed), **Code** (a programmed one) and **Details**; it follows the part as it moves,
and is put away as the PCB's is (brief 172): by its ×, by Details, and while the Details panel is open. "See it on the PCB" (the card,
the schematic's "Show on the PCB", the robot's callout) opens the PCB place on the part's board with it selected and draws the
schematic's ring round its footprint — three waves, then it fades —, bringing it into view first when it is not (the zoom kept
unless it must zoom out). In 3D the selected component is called out instead.
Added by the owner on 2026-11-19 (the 2D PCB's tools; numbered 187: 185 and 186 were written the same day in the main checkout):

187. **Area select on the PCB.** The 2D PCB's tools have a Select of an area: in it a click and drag neither pans the page nor
     moves components or tracks — it draws a dashed box, as files are selected in Windows, and what is in it is selected. Two
     ways: one takes what lies wholly inside — tracks, components, vias, whatever is on that layer —, the other whatever the
     box touches, on that layer.

How it was taken (section 6, "Area select"): asked which way is which, the owner chose Altium's — the same as the schematic's
box and the PCB's Shift-drag: drawn left to right, what lies wholly inside; right to left, whatever it touches. "Area" stands
beside Select; in it the left button draws the box before anything under it can take the press. It takes components by their
courtyards, and the tracks and vias of the layer picked out — of every shown copper layer on All, none while a silkscreen or a
mask is picked out —, as the selection filter allows. The Shift-drag of Select takes copper too now. Several tracks and vias are
one selection, drawn selected, deleted together as one step.

Added by the owner on 2026-11-19 (on the padlock of brief 184, as it was first drawn):

188. **A locked component's padlock is small, minimal and the component's own.** The lock is for components, not tracks: the
     badge on the corner of a component lay on the copper and read as a lock of the track. The padlock does not grow or shrink
     with the zoom; it is something minimal beside the component that says it is locked, with no white background or anything
     else that clutters.

How it was taken (section 6, "Position locks"): the padlock is a small amber glyph, about 10 px on screen at any zoom, drawn right
after the component's reference (its own label, "U1"), with no disc behind it — only the thin dark edge the reference text has, so it
reads on copper. With the references hidden it stands just inside the top right corner of the courtyard, or beside that corner when
the component is too small on screen to hold it. This replaces the 16 px badge on the courtyard's corner of brief 184.

Added by the owner on 2026-11-19 (the circuit board in the robot's 3D design, sent with a picture of the outline under Electronics,
where the controller board's twelve components were listed one level under it; numbered 189: 184–188 were taken the same day on
main):

189. **In the robot a PCB is one component under Electronics, with a PCB's sign — its components are not the robot's to pick.**
     - **One component, however many boards.** Every PCB of the project — two, three or more — comes into the 3D design as one
       component under Electronics with the PCB's icon on it: not each of its components selectable and deletable there.
     - **A double-click goes to its design.** A double-click on it opens the PCB place on that board.
     - **A click calls it out.** Clicked in 3D, a box opens above it with a link to its schematic and a link to its PCB.
     - **The outline stays short.** Listing what is on a board only made the hierarchy on the left longer.

How it was taken (section 6, "Board in the robot"; section 5b): "one component" is taken whole. A board and what it carries — what
is placed on its PCB and not held by something else (`boardCarriers`) — are one row of the outline, with nothing under it, counted
once (the hexapod's Electronics: 6, where it was 18). In 3D a click on anything on the board picks the board, drawn selected with
all of it; a double-click opens the PCB place on it; the right-click menu is the board's (Open in PCB, Open its schematic, Details,
Take out of the robot — its PCB and schematic stay). They are shown, faded, hidden and Tab-hidden together; Delete, copy and Ctrl+A
leave what a board carries alone: it is taken off the board in the PCB or the schematic. The box is the part callout of brief 186
given a board's content — its size, layers and parts, whether its PCB changed — and its ways on: **PCB** (the PCB place on that
board), **Schematic** (its page, or the list of its pages when it has several) and **Details**. A part a board carries is still a
part: selected from elsewhere (the schematic, an agent) it is drawn selected and called out as itself, and its board's row is
marked. The window of one part shows it alone, and the window of a sub-assembly its board is not in lists it as itself.

Added by the owner on 2026-11-19 (sent with a picture of the Robot place's right-click menu of the view; numbered 190: 186–189
were taken the same day):

190. **The view is turned on a cube, as SolidWorks' View Selector turns it — or better.** In the 3D design of the robot the
     different sides are shown as SolidWorks shows them — the faces of a cube and its corners — and the view is moved to them,
     a standard. When the person right-clicks, they see it on a UI and turn the view with it. Better still, as in SolidWorks
     when Ctrl is held and nothing is selected: that cube-like shape is shown, drawn in perspective, as an icon, from the angle
     the view looks at it, and a click on it turns the view there.

How it was taken (section 5b, "The view is turned on a cube"; section 6, "View cube"): SolidWorks' own key for its View Selector
is Ctrl+Space, and that is the key here — Ctrl held alone would bring the cube up on every Ctrl+click, Ctrl+Z and Ctrl+C. The
cube is one drawing used twice: large and see-through around the point the view looks at (Ctrl+Space, or "View selector" in the
view's menus), put away by a click on it, Escape, Ctrl+Space or a click beside it; and small at the head of the view's right-click
menu and of View orientation (Space). Each face is cut in nine — its middle is the face, the strips along its sides the edges, the
squares in its corners the corners —, so there are 26 places to look from and a corner lights on all three faces it touches. It
turns with the camera, in perspective (parallel when the view is isometric), names the place under the pointer ("Top front edge")
and the one the view looks from, and dragging it turns the view as the orbit does. Ctrl+7's corner is its top front right corner,
which says "isometric". Brief 144's "Not taken: Ctrl+Space" no longer holds.

Added by the owner on 2026-11-19 (Undo and Redo; numbered 191: 188–190 were taken the same day on main):

191. **Each part of the app has its own Undo and Redo, and Ctrl+Z / Ctrl+Y work wherever the focus is.** The robot's 3D design has
     its own Undo and Redo; so has the design of a component on its own (3D or schematic), the PCB, the Code place — each its
     own. This separation must be kept. And in the page that has the focus, Ctrl+Z and Ctrl+Y are the keys of Undo and Redo,
     everywhere.

How it was taken (section 6, "Undo per place"; section 5a): one project still holds everything, and every change is kept in the
history of the place it was made in — the Robot place (control mode is its), Motion, Schematic, PCB, Code, Parts, Project, Build,
or an editor of a sub-assembly or a part in a window of its own (brief 175) — as the window says; an agent's or a service's
change goes to the place that works on what it changes. Undo in a place takes back its last change on top of whatever other
places did since: only what that change touched goes back, by a structural difference of the project before and after it, and it
is refused — naming the place in the way, "Undo there first" — when another place changed the same thing again. Ctrl+Z, Ctrl+Y and
Ctrl+Shift+Z step the history of the place in front; in a text field and in the Code editor they step that text itself. In the
Code place Ctrl+Y was JetBrains' Delete Line (brief 116); this brief makes it Redo there too, and Delete Line takes VS Code's
Ctrl+Shift+K.

Added by the owner on 2026-11-19 (on the first version of brief 190; numbered 192: 191 was taken the same day):

192. **The view cube comes when Ctrl is held, and opens from the bar — not from the right-click.** The cube for turning the view
     need not be in the right-click menu: it is shown when the person holds Ctrl. And beside the perspective / isometric switch an
     option opens a dropdown with this cube in it.

How it was taken (section 5b, "The view is turned on a cube"; section 6, "View cube"): the cube comes a quarter of a second after
Ctrl is pressed alone over the 3D view, so a quick Ctrl+Z, Ctrl+click or Ctrl+wheel never shows it, and another key pressed with
Ctrl hides it; while Ctrl is held a click on a face, an edge or a corner turns the view and the cube stays, turned with it, until
Ctrl is let go. As brief 190 first said, it comes only while nothing is selected: with a selection Ctrl+click adds to it, and the
cube would stand in its way. The dropdown is a third icon of the bar over the view, between the projection and the display style:
the cube with the standard views under it. Ctrl+Space (SolidWorks' key) still shows it until a view is chosen, and View
orientation (Space) keeps its "View selector" line; neither right-click menu draws the cube any more.

Added by the owner on 2026-11-19 (the robot's outline, sent with a picture of Electronics opened; numbered 193 and 194: 190–192 were
taken the same day on main; the second message came while the first was being built):

193. **Every piece of hardware in the robot shows by its icon what it is.** The components that are on the schematic but on no PCB
     — servos, motors and all such — are components of their own in the robot, and each gets an icon of its own: assigned by
     itself from what the part is (a motor, say), or made particular to one component by the AI agent. A person then sees at once
     what each is — the batteries, the cameras, the servos — and the robot is easier to manage.
194. **Electronics and Covers list their parts directly.** Under Electronics, "Body" and an "Electronics" under it mean nothing:
     there is nothing else. The battery, the controller, the camera and the rest stand directly under the group, each with its own
     icon. Grouping them further is an advanced setting for later — by the groups the schematic gives them, each with its icon.
     Covers the same: the top cover and any other cover, whatever sub-assembly holds it, stand directly under Covers, not under a
     "Body" to be clicked open again. In Motion the structure is good as it is — the legs — and no Body comes up there.

How they were taken (section 6, "Hardware kinds" and "Robot outline"; section 5b): **193.** One kind per part, shared with its avatar
on the schematic (brief 67): the agent's `set_schematic_appearance` icon sets both, and a person sets it from the part's right-click
menu (Icon ▸). Four kinds joined the ten the avatars had — camera, power (a regulator, a BEC, a supply), radio (an antenna, a Wi-Fi
or Bluetooth module), display —; the schematic draws them with their family's picture (a camera as a sensor, the rest as a module).
A kind is worked out from the module: its electrical role, a motor's specs, its category, a sensor whose sub-category or tags say
camera. Hardware is a part with pins or, without pins, a module of a hardware category (motor, controller, driver, sensor, power,
comms, display): the hexapod's camera is on a ribbon cable, has no pins and has its icon; a plate, a bearing or a horn has none. The
icon stands before the name in the colour of the part's group (or its avatar's own colour), and heads its Details. **194.**
Electronics, Covers and Wires are plain lists of their parts (`FLAT_GROUPS`), the screws and nuts one fold at their end; Structure
and Motion keep the sub-assembly tree. A sub-assembly that holds only electronics or covers has no row of the outline: it is reached
through a part's hierarchy (its right-click menu, its Details) and the breadcrumb over the 3D view. Grouping Electronics by the
schematic's groups is not built.

Added by the owner on 2026-11-19 (on brief 192 as it was built; numbered 195: 193 and 194 were taken the same day):

195. **The view cube is there at once, and looks very professional.** Holding Ctrl, the box came a little slowly. It needs no
     animation: it is shown at once, so the person works fast — goes from view to view quickly and looks. Optimised, and with a
     very professional look.

How it was taken (section 6, "View cube"): it comes 90 ms after Ctrl is pressed alone (it was 250, then a fade of 140) — under
what the eye takes for a wait, and long enough that a Ctrl+Z or Ctrl+C typed at once does not flash it —, with no fade; a view
chosen on it is reached in 200 ms (it was 320), still eased so the eye follows the turn. The large cube is smoked glass — darker
than what is behind it in the dark theme, frosted in the light one — with crisp edges, labels with a halo, rims along the edges
and corners like a chamfer, and a sheen and a shade from a light fixed to the robot; the small one in the bar has the same rims
and edges on the menu's own surface.

Added by the owner on 2026-11-19 (asked what the Schematic place still lacks, for a person and above all for an agent through MCP; the
answer named four steps — A the agent's loop, B the electrical review, C suggestions, D what any board needs — and the owner said
"Yes, start A"; then, while A was being built, a second message on how such features are written):

196. **The schematic is full-function for agents, the window stays minimal, and every extra feature is a module that extends.**
     - **Through MCP an agent does the whole job.** It places, arranges, gets the rule errors, routes or has the software route;
       what is algorithmic runs inside the software, and the agent connects to it, suggests, and works with it — an interaction
       between them by which any board can be made. The agent's side matters most.
     - **The person's side stays minimal and simple.** No page full of controls and buttons; full function without that.
     - **Every feature — those there now, those added, and the extra ones that will keep coming (such as an electrical
       review) — is written very modular and clean, with clean structures and interfaces, so that it can be extended without
       limit.** No long classes.

How it was taken (`docs/schematic-agent-plan.md`, the plan; section 6, "Schematic: the agent's loop"; section 8, "Extra features
are modules"): step A was built the same day — a page written in one call, with a preview and as one Undo step; a part given no
place placed by what it connects to; and how a page reads told as findings and numbers by rules that are each a module behind one
interface (`SheetRule`, listed in `SHEET_RULES`). Nothing was added to the window. The owner then said "Start B", the same day: the
electrical review was built as a second list of such modules (section 6, "Schematic: the electrical review") — the software works out
every rail's voltage from what supplies it and what each part is; eight rules say what that means; agents read it with
`review_electrical`, the person at the top of the existing Check panel. Both lists run on one runner (`core/rules.ts`). C and D are in
the plan.

Added by the owner on 2026-11-19 (the Motion place, sent with a picture of it — Flow and Timeline under the robot; numbered 197
and 198: 196 is the schematic agent loop's of the same day):

197. **Motion's timeline is one clear, modern, visual structure — and the actions of the code are its blocks, several at once.**
     - **A better structure for flow and time line.** The bar under the robot — Flow, Timeline and the rest — is redesigned:
       very modern and professional, simple to understand and beautiful; rounded shapes, SVG, flows and animation may be used.
     - **The flow is the software's.** Actions are defined in the code of the robot's software (as motion blocks, in whatever
       form they have there); here they stand as boxes that act.
     - **Several actions in one time line.** More than one action can happen at the same moment: that must be very clear and
       visual.
198. **In control mode the robot is grabbed with the mouse and pulled, under physics, like a rubber band.** With Physics on,
     the mouse takes hold of the robot at the point clicked and pulls it — up, say — as if an elastic were tied to that point;
     let go, it falls. As NVIDIA's robotics simulator does it, with a modern, beautiful, attractive look of its own. It is an
     option of control mode; Pose and the rest stay as they are.

How they were taken (section 6, "Motion sequencer" and "Grabbing the robot"; section 5b): **197.** Flow and Timeline were two
views of one motion; they are one now, the **sequencer**: on the left the gate that starts the motion (with the keys that start
it), on the right the gate that ends it, between them a **lane** for each part of the robot that acts and the **poses** under
them, one time cursor across all of it. An action of the flow is a block on its lane from where it starts to where it ends —
named as the code names it, with the file that does it and the curves of the joints it drives — so actions that happen at the
same moment stand one above the other. A flow step gained `lane` (one lane runs one action at a time: steps of a lane that overlap
are refused) and `joints`; a flow holds 64 steps on 12 lanes. "Defined in the code" was taken as what flows already were: each
action points at the code that does it (`code.find`), and the agent writes the flow from the firmware — the window does not parse
the firmware for actions. The sample's walks are two lanes, its two tripods — Carry and Lift and swing, in opposite halves.
**198.** "Grab" in control mode's dock (on by default, while Physics is on): a press on any part holds the point under the pointer
by an elastic band — a damped spring that holds the robot's weight at 80 mm and never pulls with more than four of its weights —
to the pointer, in the plane facing the camera through that point; the engine (MuJoCo) applies it at that point, and slows the
robot as by air while it is held, so a robot that dangles comes to rest. Let go, it falls. The band is drawn over everything: it
thins as it stretches, sags while slack and turns from blue to amber (its weight) to red as it pulls harder, with a ring at each end
and how hard it pulls beside the hand. "Stand up" puts the robot on its feet again. It is the window's, as the drive is: agents
have `simulate_stand` and `simulate_motion`.

Added by the owner on 2026-11-19 (the trace of a motion; numbered 199: 197 and 198 were the Motion place's of the same day):

199. **A motion that plays leaves a trace of its path in space.** A "Trace" switch, on by default: while a motion plays, some
     points — usually the ends of the limbs whose joints move — draw their trail in space, as games draw one: a very thin streak
     of light that moves and fades away behind itself, so the person sees the trajectory of the motion.

How it was taken (section 6, "Motion trace"): the points are found by themselves — for every joint the motion moves that carries no
other joint it moves (the end of a limb), the end of what that joint carries that lies furthest from its axis; fasteners and wires
left out (`core/motionTrace.ts`). Their paths are worked out once per motion, 180 moments of one run, and read at any time; a trail
reaches back most of a cycle for a motion that repeats, all it has played for one that plays once, so each foot draws its whole
loop — the arc it swings through and the line it pushes along — dying away toward its tail. It is drawn as a ribbon facing the eye, a
white-hot line inside a glow in the colour of the lane that drives that limb in the sequencer (blue for Tripod A, amber for Tripod B),
as wide on the screen at any zoom, with a dot of light where the tip is now; over everything, so a foot behind a leg still shows. It
is drawn while the motion is shown — played, or a moment of it — not while the robot shows its own pose. The switch is in the Motion
bar and is part of how the robot is drawn (`robotView.trace`): shared by the windows, remembered, set by agents with `set_ui_state`.

Added by the owner on 2026-11-19 (while the bed plate and the AMS of a printer were being built; a message on how the
support of machines is layered; numbered 200: 197–199 were taken the same day on main by the Motion briefs):

200. **Machines in three layers: what is universal in the app, programs fetched from outside, and what is heavy and one maker's as add-ons.**
     For 3D printers, and later CNC, mills and whatever else is driven:
     - **The universal part is part of the app.**
     - **What is downloaded and installed** — drivers and the like — is outside the app altogether: the app goes and gets the
       file.
     - **What needs very heavy or complex code and is not universal is an add-on.** A standard structure for add-ons, so that
       they are installed by the user's own need — not installed by default as part of the main app, which must not be made
       heavy by them.
     Keep this in mind.

How it was taken (section 2, principle 9; section 6, "Add-ons"; the standard is `addons/README.md`): the three layers are a
product principle now, checked before any machine-specific code is written. **Programs** were already so: a slicer, the board
compiler and KiCad are pinned downloads outside the app, fetched after the person's yes. **Add-ons** were built the same day,
with the one thing in the app that was one maker's alone as the first of them: reaching a **Bambu Lab** printer — its FTP and
MQTT clients, its notices on the network, and the AMS that was being built — left the app and is `addons/bambu-lab`. An add-on
is a folder with a manifest and plain JavaScript; it says **as data** what it brings (a kind of printer link with the fields it
holds), so the window draws it and the core checks by it without running any of its code; its code runs in the server only,
through a small versioned host contract (`src/server/addons/host.ts`). It is offered — by the folder of add-ons beside the app,
or by an address the person adds, as libraries are — and installed with one click, or on an agent's request after the person's
yes, asked every time; every file is held to the size and SHA-256 its manifest gives before it is written and again before it
is loaded. A printer keeps a link whose add-on is not installed; nothing is sent through it until it is. **What stayed in the
app, and why**: the plate (every maker's printers have one), the two slicers' adapters (OrcaSlicer serves 71 makers; the
slicers themselves are downloads), PrusaLink / OctoPrint / Moonraker (small, and each serves many makers' printers).
**Open points for the owner:** (1) where add-ons are published — no address is built in, as for the libraries; (2) whether an
installer ships the `addons/` folder beside the app or only names an address; (3) an add-on is a program with the studio's own
rights: there is no sandbox and no signature — whether add-ons of other publishers are wanted at all before there is one;
(4) whether more of what is in the app should move out (the OrcaSlicer adapter and its profile reader are the largest piece
that only some people need).

Added by the owner on 2026-11-19 (a part's Details, with a picture of the femur frame's — its hierarchy over the tabs Overview /
Material / Placement):

201. **A made part's Details has a Build tab, where it is made; the hierarchy is a tab, not a block over every tab.**
     - **Material becomes Build.** For a part that is made here (by a 3D printer or anything else), the tab that was Material —
       whose icon did not fit "material" — is Build: how it is made, and making it right there. Files could be saved there
       already; where the studio can reach the 3D printer and send to it, that is done from there too.
     - **The hierarchy is a tab.** The hierarchy at the top of the Details panel made every tab crowded: it becomes a tab, here
       and wherever such a hierarchy is, so that a person who wants it goes there, sees the levels and presses Edit.

How it was taken (section 5b, "Clicking selects; details are asked for"; section 6, "Details panel"): **Build** keeps the Build
place's own icon and what Material held, and gains "Make it": the machine of the workshop its shop is made on (Workshop… opens the
Workshop dialog over the panel; without one, the way to set it up), whether the part fits it as it is printed, its print settings
in a line, and for a printed part its slice — Slice / Slice again, what PrusaSlicer says it takes, and Copy to the printer's
folder, Send, Send and print where the printer has a link, the same plan, slice and hand-over as the Make sheet (brief 183) —;
its files come right after its route. **Hierarchy**: five labelled tabs already fill the 420 px panel (a board: Overview, Specs,
Wiring, Program, Placement), so a sixth does not fit; the hierarchy took Placement's place — whose first block was the same path —
as the tab Hierarchy: the levels with their Edit, then Belongs to and the group, its position and what it is mounted on. A
sub-assembly's Organise became its Hierarchy (the levels and the sub-assemblies right under it, Belongs to, Copy, Remove), and the
window that edits a part by itself has the same tab. On a schematic sheet, where the robot's hierarchy is not shown (brief 182),
the tab stays Placement. The right-click menu keeps its compact hierarchy (brief 175), and its "Material & making" is "Build".

Added by the owner on 2026-11-19 (the Build place's Make step, sent with a picture of it; numbered 203: 201 and 202 were taken the
same day by the Details panel's Build tab and another agent's work):

203. **Make reads at a glance: what to do next, a picture of every part, one Export, the details on a click — and a workshop with
     pictures.** As a professional UI/UX designer would, in a modern design:
     - **What to do next is plain.** It was not clear what the person's next action is; the page was misleading, confusing and
       cluttered.
     - **Pictures and icons.** None were used. In Buy every product has a small picture of itself — small, so that the table is
       not stretched —, and in Make the parts too, with a far better, tidier structure.
     - **One Export.** Not a row of buttons a format each: one Export that opens a dropdown of the formats the file can be written in.
     - **Fewer badges.** Only what is needed; how a part is made opens when it is clicked — the details of what properties it has.
     - **The workshop.** The Workshop and its three tabs get a good UI: pictures, and icons on their items.

How it was taken (section 5b, "Make is told shop by shop", "A shop's machine stands under its head"; section 6, "The Make sheet",
"Part pictures"): at the top of Make a card says the one thing to do now, with its button, over the path of the step — Described,
Machines, Sliced, Files —, each done, now or still to come; it is the only primary button on the sheet. A part is one row: its
picture, its name and how many, its designators and size, its route as icons joined by arrows, its mass, one mark of where it
stands, Export ▾ and a chevron; a click opens how it is made step by step, its specification and making it on the machine. The
tolerance classes, threads and fits left the row for that specification, and the paragraph that explained the formats became the
lines of the Export menu. A part's picture is the project's own picture of it (its schematic avatar, a board's), a standard
component's drawn picture, else the part itself drawn in 3D — the kernel's solid where it has one —; the machines are drawn as
flat illustrations in the theme's colours (a 3D printer, a laser cutter, a milling machine, a lathe, a press brake, a board):
nothing was photographed or generated. "Its three tabs" was taken as the Workshop's Machine, Calibration and Slicer, under a head
with the machine's picture and its marks. No mock-up file was made first: as for brief 174, the owner asked for the page to be
put right, and it was built on the real data and looked at in a sandbox, both themes, wide and narrow.

### 1.2 Original wording (Persian, verbatim)

> میخوام یه پروژه‌ای درست بکنی به اسم ربات استودیو و این ایدم درش اینه که یه محیطی میخوام
> که توش ماژولای سخت افزاری، ماژولای منظورم الکترونیک و ماژولای مکانیکی درش قرار بگیرن و
> هدفش اینه که بشه باهاش ربات‌های کاستوم ساخت. محیط سه‌بعدی داشته باشه، محیط شماتیک داشته
> باشه، برد، کدنویسی برد، و طراحی مکانیکی، قطعات استاندارد مثل بولبرینگا، رولبرینگا،
> موتورها، همه اینا بشه به صورت ماژول بهش اد کرد و بشناسه اینا. و عملا کارکرد اصلش اینه که
> یه MCP سرور داخلی داره که AI ایجنت ها بهش وصل میشن و میتونن باش کار کنن. قاعدتا این
> نرم افزار باید تحت دیسکتاپ اجرا بتونه بشه، مثلا تحت ویندوز. ما الان میخوایم اجراش بکنیم،
> وقتی هم که کدنویسیشو میکنیم اجرا میکنیم، میخوام لایو اجرا بشه که بتونم تغییرات و …

> دقت بکن که الان تو باید این چیزایی که من بهت میگم تحت عنوان یه AI Agent Guideline داخل
> این فولدر پروژه قرار بدی تا هرچی من میگم تو ذهنت بمونه AI Agent های دیگه هم که باش کار
> میکنن بتونن کار رو کامل در بیارن و توی مسیر درست برن، از مسیر منحرف [ن]شن. قاعدتا UI
> مدرن و ساختار کامل میخوام و قابل …

(Both messages were cut off mid-sentence by the owner; do not invent the missing part —
ask if it matters.)

Third message (2026-11-13, complete):

> ببین قاعدتا AI با این محیط کار میکنه دیگه، و خب برای انسان باید خیلی راحت باشه فهم و
> درکش. یه باید هدفمون رو اینطوری بزنیم که بگیم خب ما یه ربات میخوایم طراحی بکنیم و
> ابزارهایی که لازم براش رو درست بکنیم. مثلا یه ربات مثلا 6 پا با استپ موتور و دوربین و
> اتصال مثلا وای فای و اینها میخوایم داشته باشه، خب که بتونه پرش تصویر کنه، مسیرش رو
> پیدا بکنه و حرکت بکنه، خب با استپ موتور و اینا، با هزینه معقول، با 3D پرینتر و اینا
> بشه ساخت. خب ببین این اولا خب یه مکانیک کلی اسمبلی داره، ولی این اسمبلی ساب اسمبلی
> هایی داره که اون هر ساب اسمبلی میتونه پارت های خودش رو داشته باشه. یه سری پارت ها
> مکانیکال هم، بولبرینگ، رولبرینگ، اینا استاندارد گرفته میشن هستن. یک سری دیگه کاستوم
> دیزاین میشن، باید با 3D پرینتر یا CNC یا هر چیزی درست بشه که خب اینا میتونن متریال و
> چیزهای مختلف داشته باشن. بعد یه قسمت موشن استودیو داره، یه قسمت ممکنه چندین تا PCB
> لازم داشته باشه این بورد، و خب باید این قابلیت‌ها در نظر گرفته بشه، و فریم‌ور هر کدوم
> از این چیپست‌ها و PCB و اینها هم خب متناسب باهاش ارتباط داره که اینا میتونه به صورت
> فلوچارتی بهش وصل بشه که طرف بفهمه چیه. مثلا دکمه‌شو میزنه پروگرام بکنه، بره چک بکنه
> پروگرامر وصله نیست، چه پروگرامری اصلا میخواد. اینها رو میتونه در حقیقت پشتیبانی بکنه.
> و در حقیقت حالا اون اسمبلی و 3D کلی و اینا. بعد این ساختار و UI UX و هایراکی خیلی
> مرتب و یوزر فرندلی و کاربر بتونه باش راحت ارتباط برقرار کنه، حتی بتونه شاید سری موشن
> ها رو سیمولیت بکنه. و خب قاعدتا قرار نیست یه موشن فیزیکی کامل رو ما تو این سیمولیت
> بکنیم الان، ولی یه حرکت های ابتدایی اینا قراره سیمولیت بشه. حالا اگر مثلا خیلی دیگه
> ادوانس بخواد سیمولیشن انجام بده، میتونه وصل بشه به نرم افزار مدل سازی که انویدیا
> داده، ولی در حد اولیه اینا میتونه یه سری مثلا انیمیشن و اینا هم براش تعریف بشه،
> مکانیکال واقعی باشن دیگه، یعنی یه بیس انجین فیزیکال اوپن سورس قوی خیلی استاندارد خفن
> رو داشته باشه، و یوآیش خیلی مینیمال و جمع و جور باشه، ولی این هایراکی هر کدوم بتونه
> توشون حرکت کنه و ببینه، چون عملا AI داره اینجا دیزاین رو انجام میده دیگه. حتی لایو
> دیزاین هم نشون میده، یعنی با MCP وقتی AI وصل میشه و ادیت رو انجام میده و پارتا رو اد
> میکنه و اینها، بتونه اونجا حتی به صورت لایو توی ربات استودیو بعد بتونه ببینه. برای
> کدی که می‌نویسی خیلی هایراکی داشته باشه، کلاس اصلا بزرگ و کد نویسیش سنگین و اینها
> نباشن، بعد کد نویسی خیلی خیلی ترتمیز و مرتب باشه. و حتی این پروژه‌ای که من میدم رو
> میتونی بگیری و به عنوان اسکیل کد نویسی این پروژه اد بکنی:
> https://github.com/DietrichGebert/ponytail/tree/main

Fourth and fifth messages (2026-11-13). Note: "تویدی" is taken to mean 3D ("تری‌دی");
if the owner meant 2D (sketches / drawings), that belongs to the same mechanical CAD work.

> ببین بخش مکانیکی و تویدی خیلی الان مهم هستش در مرحله اول، باید اون واقعا کامل و
> حرفه‌ای بشه. برای بخش کور محاسبات فیزیکال و مدل سازی و حتی مدل سازی سه‌بعدی و حتی بعدا
> برای بخش کدنویسی و شماتیک پی سی بی، میتونی از کدهای اوپن سورس بسیار معروف و بسیار قوی
> و استاندارد استفاده بکنی. که نخوایم همیشه رو هی از صفر بسازیم. دقیقا این یک فضای
> مجتمع هست برای طراحی.

> مثلا ممکنه برای بخش کد نویسی از VS Code بخوای استفاده بکنی که اوپن سورسه، یه همچین
> ایده هایی میخوام داشته باشی دیگه. چرخ و اختراع نکنی.

Ninth message (2026-11-13, late evening; dictated):

> حالا ازت میخوام که باقی پلن رو اجرا بکنی و خب باقی پلن شامل این بود که برای بخش PCB
> شماتیک و کد ادیتور از لایبرری های و پروژه های آماده معروف خیلی قوی استفاده بکنیم که چرخ
> رو نخوایم از ابتدا اختراع کنیم. مثلا برای بخش کدینگ قشنگ میشه از VS Code استفاده کرد،
> VS Code هم اوپن سورسه. و باید جوری طراحی نرم افزار رو انجام بدی که دیولوپش همچنان خیلی
> سریع بمونه، یعنی همه چی ماژولار باشه، مرتب باشه، هایراکی فولدر بندی، کلاسایی که تعریف
> میشه به هیچ وجه بزرگ و گنده نباشن، و ساختار خیلی منظم و تمیز و یکپارچه‌ای داشته باشه
> که کدنویسی و ران کردن و دیولوپش خیلی سریع و ساده باشه که بتونه AI ایجنت ها سریع نرم
> افزار رو بتونن آپدیت بکنن. [...] و همچنین شامل ریدیزاین کامل UI برنامه باشه که به شدت
> UI حرفه‌ای ولی ساده‌ای داشته باشه. یعنی باید اول براش موکاپ تهیه کنیم و بعد هم اجراش
> کنیم. و چون میخوام اتومات این کار رو تا صبح انجام بدی، [...] هی از من نپرسی، همه کارا
> رو اتومات همینطور پیش برو. و دقت کن مهمترین چیزی که برای من اهمیت داره در وهله اول بخش
> مکانیکاله؛ مثلا فرض کن وقتی جوینت ها تعریف میشن، اگر کاربر رفت یه المنت رو درگ کرد
> بالا پایین کرد، اگر جوینت بهش وصله، قاعدتا نباید فری بالا پایین بره یا چپ و راست یا
> روتیت کنه، باید متصل به جوینت ها و با اون کانسترینت های جوینت ها تغییر بکنه. [...]
> برای بخش شماتیک UI خیلی خوب و تمیز و اینتیوتیو داشته باشه. برای بخش PCB همینطور
> استاندارد باشه، قاعدتا حتما برای اینها یه کور لایبرری اوپن سورس خیلی قوی وجود داره.
> ازشون استفاده کن و یه ربات استودیو درست کن که AI ایجنت باش بتونه راحت کار بکنه و هر
> کاربری که حتی دانش خیلی زیادی هم در مورد روباتیک و الکترونیک و مکانیک نداره به راحتی
> بتونه کار بکنه، نه اینکه گنگ و گیج بشه تو کلی دکمه و آپشن.

Tenth message (2026-11-14; dictated — "مکاب" is taken as mock-up, "پارس" as the Parts
place, "برشکاری" as cutting):

> برای این اپمون میخوام یه UI جدید دیزاین بکنیم خب ببین این ساختاری که خب ربات کامل
> اسمبل شده موشن بورد کد پارس اینا هست اینا خیلی خوبه ولی خب میخوام UI تمیزتری داشته
> باشه غیر شلوغتری داشته باشه مدرن باشه میخوام اول برش مکاب طراحی کنی حالت دارک مود و
> لایت مود داشته باشه و چیزایی که فقط لازمه به کاربر نشون داده بشه تا کار راحت باشه
> باهاش پارتا رو بتونه موو بکنه ببینه چه قطعاتی داره رو قطعات مثلا میزنه بتونه مثلا یه
> سری دیتیل رو ببینه یا مثلا به صورت ابسترکت بعد بزنه مثلا کامل دیتیل باز بشه بیاره که
> مثلا اون پارت مثلا برشکاری داره CNC داره چه مثلا مانیفکچرینگی داره بتونه اینو داشته
> باشه که چه پروگرامایی مثلا فریمورایی مثلا روش نصب میشه اینا رو میخوام داشته باشه حتی
> میخوام یه قسمتی داشته باشه برای اینکه بشه توش مثلا کیبورد و جویستیک و اینها رو مثلا
> همون AI ایجنت البته دیگه تعریف بکنه که مثلا به یه موشنایی به یه حرکتایی به یه چیزایی
> لینک بشه مثلا میتونه به حرکت موتوری مثلا لینک بشه یا یعنی اینکه به یه موشن کامل لینک
> بشه که میتونه مثلا حرکت باشه و انواع این موشن ها به عنوان فلو تعریف بشن و انواع موشن
> ها بتونه مثلا تعریف بشه حالا توسط AI دیگه قاعدتا توسط کاربر خیلی سخته که متناظر با یه
> سری کد باشن دیگه که اینجا سیمولیت میشن

Messages to the UI agent later on 2026-11-14 (dictated; "سبودی سازی" is taken as 3D
modelling, "عجله هیدرولیک" as hydraulic lines):

> لا اصل میخوام که روی بخش کد کار بکنی، سبودی سازی و اینها، و حتی تو بخش کنترلز یه آپشنی
> باشه که مثلا فیزیکس آن باشه. وقتی فیزیکس آن میشه مثلا گرانش و اینا وارد میشه. به شکلی که
> پرفورمنس رو پایین نیاره دیگه، یه همچین چیزی هم میخوام داشته باشه.

> در بخش مکانیکی میخوام یه گروپ بندی انجام بشه که استاندارد باشه یعنی کلا رباتایی که تو
> این ساخته میشه توی این قالب گروپ بندی قرار میگیره اسمبلیا و ساب اسمبلیا ایناش که گروهاش
> مشخص قابلیت اینو باید داشته بشه مثلا چشم داشته باشه بزنه مثلا یا غیر فعال بشه یا
> ترانسپرنت بشه یا حالا ویزیبل باشه که دیفالته اون گروپ ها چی هستن؟ بخش مکانیکال هست که
> مکانیکال منظورم شاسیه جایی که چیزایی مربوط به مثلا بدنه میشن خب اسکلت هم. یه بخش قسمت
> مکانیکال موشنه که شامل جوینت ها و اکچویتور ها و موتور ها و اینا میشه یه بخش قطعات
> الکتریکی یعنی هم بورد های الکتریکیه این گروه یه بخش سیمکشیه که خب این سیمکشی یا لوله
> کشی یا عجله هیدرولیک لوله کشی اگه سیمکشی بود سیمکشی که مثلا یک فلکسیبیلیتی و اینا هم
> تازه باید تو پارامتراشون تعریف بشه و که بعد توی مدل شبیه سازی اینا قشنگ بشه پیادهش کرد
> یه گروپ دیگه فلاپ چیه فلاپ اینه چیزاییه که کاربرد اسکلتی یا موشن اینا نداره ولی برای
> ظاهر و بدنه و اینها یا سیفتی و اینا ازش استفاده میشه این رو میخوام پیاده بکنیم گروپ
> بندی خیلی زیبا و قشنگ داشته باشه و بعد آیکونایی داشته باشه که رفلکت کنه دقیقاً که چی
> هستن و بعد در MCP این باید توضیح بده به AI ایجنت که آقا مکانیکال دیزاین باید تو این
> گروپ ها انجام شه و این گروپ ها هر کدوم چه خصوصیت چه آیتما رو بر اساس چه خصوصیتی بذار
> تو اینا بچین قرار بده که استاندارد باشه همه ربات ها

On the first version of the groups, the same day (dictated; "اتپارت" is "Add part"):

> خب قاعدتا این بخش گروپی که درست کردی باید اول باشه دیگه. اول گروپسه، حالا پارتسا و اینا
> میتونه زیر مجموعه هر گروپ قرار بگیره، یعنی میزنه باز بشه و زیر مجموعهش مثلا اون قطعات و
> اسمبلی و ساب اسمبلیاش و اینها قرار بگیره. مثلا دیالوگ، میگم اون باز کرد مثلا اد کردن
> پارت و اینا یه دیالوگ باید داشته باشه، یه یو آی خیلی خوب اینتیوتیو داشته باشه، یه دونه
> منو سمت راست باز بشه زیاد جالب نیست، این رو هم دقت کن. حتی در مورد اتپارت و اینها هم
> باید یه ساختار بهتری پیاده سازی بکنید دیگه. ام، یکم اینا قاطی پاتی هن. معلوم نیست مثلا
> اون نیو ساب اسمبلی چیه، بعد اتپارت چیه، این هم شلوغ کاری کرده اینجا.

After the groups and the Add dialog were in the window (2026-11-14):

> خب میخوام برای اینکه خب این قابلیت ها رو چک بکنی به این طراحی این هگزاپاده سیم کشی
> وایرینگ رو هم به مدل سه‌بعدی اضافه بکن.

While that was being built (two messages, dictated; the first breaks off after "برای وایرینگ"):

> برای اینکه AI ایجنت بتونه از طریق MCP بفهمه وایرینگ ها رو چه شکلی باید انجام بده، خب یه
> ایده کلی داره و پیاده میکنه اینا، ولی خب اون بخشایی که داره تداخل میکنه یا مثلا توی جسم
> صلب که نمیتونه یهو سیم رد بشه که این چیزها رو باید به عنوان یک اندپوینت مثلا دیاگنوستیک
> وایرینگ بگیره و بر اساس اون که یه سری جزئیات هم داره دیگه، مثلا اینکه آقا کدوم وایر مثلا
> تداخل کرده با چه سالیدی و مثلا باید کجا قرار بگیره. خب یا نه مثلا کجا قرار بگیره، خب نه
> تو تصمیم بگیره، ولی مثلا بگه که این باید اینقدر مثلا تداخل داره، یه همچین چیزی رو میخوام
> داشته باشه. به علاوه این که ببینه از نظر فیزیکال میتونی ویژگی اختصاص بدی به این وایرینگا
> که وقتی که به یه جسم صلب برخورد میکنن اتومات فرم بگیرن دیگه، یعنی اگر مثلا بازو رو آوردی
> بالا و اینها یا هر چیزی اونجا قرار گرفت، اون وایر کشیده بشه یا اون نره توی اون جسمه.
> قاعدتا باید توجه داشته باشی این وایرینگ ها خب مثلا ابتداهاشون و انتهاشون که مثلا قراره به
> یه چیزی وصل بشن اونا خب اوورلپ دارن به صورت منطقی با اون پینا یا قطعه مثلا موتوره و اینها.
> اون قسمت ها رو باید اکسکلود بکنید که اونا عملا یه جور کانکشن میتونی اسم گذاری بکنی، اون
> کانکشن ها رو اول آخر وایر میتونه تداخل داشته باشه، نباید به عنوان ارور لاگ بشه. برای وایرینگ

> حتی اگر خود نرم افزار به صورت الگوریتمی میشه پیادهش کرد که خب این وایرینگ رو یه حدودی
> کشیده گذاشته ولی مثلا یه الگوریتمی چیزی باشه اتومات بیاد این وایرینگ ها رو بر اساس اینکه
> مثلا یهو رفته توی یه چیز سالیدی چیزی بیاره مثلا یکم بالا پایینش بکنه برای فلکسیبلن دیگه
> این خصوصیت وایرینگ اینه که فلکسیبله میاد مثلا بالا پایین میکنه که یه جوری مثلا نشون بده
> که این درست بشه فیکس بشه جایگاهش و اینها این رو هم حتی به عنوان فیچر نرم افزار اگر میشه
> پیاده کرد میتونی پیادهش بکنی

While the cable physics was being built (dictated; "ارزم به حضورت" is a figure of speech):

> برای وایرها میخوام که خب این بخش وایر عملا باید دیگه مثل ساب اسمبلی و پارت و اینا نداره،
> یه وایره اصلا باید اسمش هم وایر باشه و وایرینگ هم پایپینگ هم نه اسمش وایر. خب حالا ای
> پایپ و هر چی هم بود میتونه داخل خودش مثلا تعریفشه، ولی مهمترین چیز اینه که خیلی باید
> سرراست باشن، یعنی طول دارن. بعد ارزم به حضورت مثلا ممکنه مثلا تعداد رشته و اینا داشته
> باشن، حالا هر چیزی این زیاد مهم نیست، مهم اینه که خیلی ساده سرراست باشن، خصوصیات
> فلکسیبیلیتی و اینا داشته باشن و اینکه بشه سایزشون قطرشون رو تغییرم داد، انتخاب کرد، یه
> چند تا سایز مثلا استاندارد وایرا رو داشته باشه، به علاوه اینکه خب چیزم باشه دیگه، حالا
> بشه مثلا سایزش هم تغییر داد برای اون وایرایی که مثلا سیم عادی و اینا هستن میشه وایراشون
> عوض کرد. ولی خب ممکنه مثلا من بعداً بگم یا شاید حتی لازم باشه مثلا کابل فلت هم اضافه
> بشه، اون وقت لازم میخوام که اینا جز وایرا باشن ولی استاندارد باشن، یعنی یه طراحی
> استانداردی داشته باشن، هر موقع لازم شد برای یه بردی با یه بردی که مثلا با فلت وصل شه
> میگه آقا از این برد بریم فلت، این قسمتای ورودی، این مختصات تعداد پیناست ورودی، اونم
> خروجیه و طولم اینقدر باشه و حالا دیگه اون میاد وایره مثلا یه کانفیگ اولیه داره، یه
> روتینگ اولیه داره و بعدم طبق فیزیک میشینه و با ای آی و فیزیک و اینها یه حالتی پیدا
> میکنه که مسیر درسته و بعدم قابلیت هم فلکسیبیلیتی و این داستان ها رو داره. عملا میخوام
> وایرینگ یه چیز خاص خودش باشه دیگه، مثلا استراکچر نیستش که مثلا اسمبلی و ساب اسمبلی و
> پارت و اینا داشته باشه. در همین طراحی که کردی یکم باید وایرا رو مثلا سایز کوچیک‌تر، قطر
> منظورم کوچیک‌تر بذاری. یکم یعنی 80% این قطر رو داشته باشه.

While the wire work was being committed (two messages, dictated; "The combat in wiring" is
taken as the computation of the wiring, "خاله‌ای" as "هاله‌ای", a halo):

> The combat in wiring خیلی اپتیمایز باشه جوری نباشه که ریسورس سخت افزاری زیادی پروسس زیادی
> ببره برام که یه بار مثلا بیلد شد دیگه حالا هرچی شد اوکیه لازم نیستش که مدام این محاسبات
> خیلی سنگینی براش اتفاق بیفته که بفهمیم کجا هستی من یعنی اینکه کانفیگوریشن مثلا جوینت ها
> مثلا تغییری بکنه اگه تغییر نکنه یه بار حساب شد باید یه الگوریتمایی باشه که اپتیمایز بکنه
> دیگه هی حالت پرش بالا پایین پیدا نکنه وقتی مثلا ربات هم حتی ثابته و خیلی این وایرینگ از نظر
> من باید اپتیمایز شده باشه چون یه چیز خیلی خیلی مهم نیست ولی مثلا در حد اینکه روتینگ و
> مسیرها رو نشون بده اینو کفایت نداره بسیار اپتیمایز شده باید درستش بکنه

> مثلا حتی مثلا میتونه وایرها یه سری خطچین باشن که خب ریسورس خیلی کمتری میبرن و یه برای
> اینکه ضخامتشون هم تقریبا یه سنسی بهش داشته باشیم یه چیز خاله‌ای دورشون باشه، مثلا یه
> هایلایت میام اینا همش حتی چیزا دو بعدی ولی به نظر سه بعدی بیاد. دورش باشه که اینطوری از
> پارت ها هم کامل مجزا میشه و بعدا حتی میتونیم انیمیتش بکنیم، خیلی کارا بکنیم.

On the first version of the dashed wires (dictated; "خدچین" is "خط‌چین", dashed line,
"گلو" is glow):

> به نظرم برای وایرا این حالتی که درست کردی و هی دایره در مسیر این خدچینا هستش، پرفورمنس رو
> میره پایین، ظاهر خوبی هم نمیده. حالا اگر به صورت یک گلوی خیلی محدودی میتونه دورش باشه،
> میتونی بذاری یه چیزی مثل ابرمانند میخوام. اما اگر نمیشه، همون خدچین خالی رو بذار. برای من
> پرفورمنس خیلی مهمه، مثلا برای این وایرا.

> میخوام بدونم این که خطچین باشه یا مثلا یه سالیدی باشه که حالا خیلی هم اپتیمایز شده باشه
> برای رندر اینا، اثری داره؟ یعنی خطچینه باعث میشه که پرفورمنس بالاتر بره یا نه همون مثل
> سیم اگر درستش کنم بهتره و هم واقعی تر دیده میشه، پرفورمنسش هم تغییر خاصی نمیکنه؟ نظر
> خودت چیه؟

On Controls (2026-11-14, dictated; "روبوتس" is the heading ROBOT of the outline, "ادو" is
"Add", "درنچه" is taken as "در نتیجه", so):

> برای اینکه این تبای اون بالا زیاد نشه بیخود، به نظرم کنترل رو میتونی بیاری پایین بذاری تو
> همون منو پایین بغل پوز و پیک فیس و فیت و اینا هست. کلیک پارتین زدم راستش من اصلا یه جایی
> داره، مثلا میتونی کنترل رو بذاری، بعد که کنترل رو میزنی مثلا بره رو حالت کنترل مود، که
> گزینه فیزیک آن و اینام داشته باشه. حالا دیفالت هم حتی فیزیک آن باشه به نظر من. برای این
> کنترل و اینا بعد ازت میخوام توی این منوی سمت چپ بالا که روبوتس نوشته کنترلز هم به صورت یه
> چیز بیاری، یه گروپ بیاری که اون فلوها و چیزایی که برای فرمانایی که براش تعریف شده داخلش
> باشه. خب یه فرمان که میرسی یه فلوی داره اجرا میکنه توی کد میکروها دیگه قاعدتا، یا یه
> پروسسی رو ران میکنه برای این کنترل ها. ممکنه حتی مثلا یه چیزی باشه، مثلا به سرور برفرستی،
> سرور به این وصله یه کاری انجام بده، اینا مثلا میشه کانکشن هاش، مسیرهای کانکشن، بلوتوس،
> وای فای، اینترنت، چیه. اینا میشه مثلا کانکشن ها. کنترل ها میشه این اکشن ها، مثلا برو جلو،
> عقب، بگرد، فلان و اینا. این میخوام تو کنترلز باشه، ولی یه خط هوریزونتال جدا کننده بذاری و
> بعد بنویسی مثلا گروپ کنترل. این خیلی کمک میکنه و خب قاعدتا ادو که میزنی خب کنترل هم باید
> بشه اینجا اد کرد دیگه. که یه فلوه عملا. حالا باید فکر کنیم ببینیم مثلا فلو اد بکنیم اینجا
> یا نه، خود کنترل مستقیم باشه. کنترل وصله به یه موشنی، یه الگوریتم، یه چیزی. چون ممکنه یه
> کنترلی داشته باشیم، یه موشن دیزاین شده اینجا نباشه، یه چیز دیگه باشه، مثلا لامپ روشن بشه.
> خب اون کنترله ولی موشن نیست. درنچه خب به نظرم کنترل کلی تره

On the first version of control mode (dictated; "فید" is "Fit"):

> در پایین این نوشته رو بردار، اصلا جای بیخودی گرفته و یه مقداری هم چیزه، وقتی عدد رو تغییر
> میکنه مدام به هم میریزه. این رو میخوام درست بکنی. و بحث فیزیک آن هم در مرحله کنترل هستش،
> نه در مرحله همین طراحی ربات و اینه که فیزیک آن معنی نداره، لازم هم نیست اصلا باشه. بین
> کنترل و فید یه خط عمودی جدا کننده، مثل همین چیزی که الان سمت راست کنترلز هست قرار بده. چون
> متفاوته دیگه همون با اینه.

On the sample (2026-11-14, dictated):

> دقت کنید این رباتی که ما داریم درست می‌کنیم ربات سمپلیه که داخل خود کد به عنوان سمپل کد هم
> باید اد شده باشه، مثلا به اون توی پروژه به عنوان سمپل کد که حالا ازش لود میکنه هر چی که
> راحت همیشه لود بشه. حالا ای ایجنت های بعدی که خواستن اپ رو دیولپ بکنن حداقل یه استارت
> پوینتی داشته باشن برای این ربات.

On the Controls section of the outline (2026-11-14, dictated; "کنترلرز" is Controls):

> دقت کن این گروه کنترلرز و کانکشنز عملا باید مثل گروه‌های اون بالای ربات باشن دیگه، یعنی وقتی
> روش زده میشه اکسپند بشن.

On the main goal and the progress report (2026-11-14, dictated; "Hoppe modeling in" and
"اسپارک" are slips of the dictation whose words are not clear, "هدف آیه" is taken as
"the goal", "گل" is "goal"):

> Hoppe modeling in اپ رو گسترش میدیم. هدف آیه هم اینه که هر رباتی رو بشه با این ساخت بخش
> مکانیکی، بخش الکترونیک، بخش برنامه‌نویسی مجتمع باشن و عملا توسط AI هم قراره همه اینا
> نوشته بشه. ولی خب بعد قابل دیدن و ادیت و حتی کنترل اینا باشه دیگه، UI داشته باشه، ولی
> قرار نیست مثلا مثل سالید ورک باشه، قرار نیست آلتیوم دیزاین باشه. ولی ربات رو میخوام خیلی
> خوب و حرفه‌ای بهتر از همه اونا بتونه طراحی کنه. ببین در راستای این هدف و رسیدن به جایی
> که رباتای حتی انسان نما و رباتای بسیار پیچیده بتونیم طراحی بکنیم، کجای مسیر هستیم،
> ارزیابی چیه، یه گزارش پیشرفتم میخوام درست بکنیم و ثبتش کنیم فایلو که به صورت یه HTML
> انگلیسی باشه خیلی طراحی مدرن وان پیج ریپورت باشه، توش به صورت پروگرس و اینها چیزایی که
> هست رو بزنیم و وقتی هم که پیشرفت میکنیم ارزیابی میکنیم مثلا اون یه آپدیتی بشه. هر بار
> گفتم ارزیابی بکن، و خیلی با UI خیلی روشنی بتونیم پیشرفت رو ببینیم، مقدار پروگرسی که
> اینا داره، تا برسیم به اون حدی که گفتم هیومانوید و رباتای خیلی پیشرفته خفن رو هوش‌های
> مصنوعی به اضافه این نرم افزار بتونن کامل طراحی بکنن، یعنی بخش مکانیکی، ساخت نقشه‌های
> فنی ساخت، مشخص کردن متریال مشخص کردن حتی تلورانس‌های ساخت، همه چی بر اساس اینکه مثلا
> CNC لیزر ماده پلکسی فرز CNC تراشکاری، همه اینا میخوام مشخص در خروجی نقش فنی داده بشه.
> اسپارک یه همچین سطحی از کار میخوام برسیم. یه ارزیابی کن ببین تو چه سطحی هستیم، و البته
> این رو به عنوان گل اصلی هدف اصلی این پروژه هم در فایل ایجنت ثبت بکن که حالا AI ایجنت
> دیگه هم کار خواستم کنم بدونن دنبال چی هستیم دیگه در نهایت.

On a cover for the hexapod (2026-11-14, dictated, before the message on Controls; it breaks
off after "یه طراحی خیلی خوب"; "فلاپ" is a cover, as in brief 48):

> حالا ازت میخوام که برای این اه، رباته اه، به اصطلاح چیزم درست کنی، اه، فلاپ هم درست بکنی.
> یه فلاپ قشنگ باشه ولی خیلی شیک و حرفه‌ای باشه، مثلا میتونه قسمت رویش مثلا قرار بگیره. حالا
> قسمت دیگهش رو نمیخواد براش فلاپ درست کنی، ولی برای اینکه حتما فلاپ و کاور و اینم یه چکی
> شده باشه، خوبه که یه طراحی خیلی خوب

On the project package (2026-11-14, dictated; "آن زیپ" is unzip, "است‌ها" assets, "تبع" is
taken as "tab"; the message breaks off):

> یکی از کارهای مهمی که در همین نقطه از پروژه باید انجام بدیم اینه که یک ساختار و فرمت
> استاندارد برای پروژه ربات استودیو تعریف بکنیم. یعنی چی؟ یعنی فایل‌های پروژه ربات استودیو خب
> باید یه پکیج باشه. پکیجش خب وقتی قراره مثلا اکسپورت میشه به صورت یه دونه زیپ اکسپورت میشه،
> اونورم آن زیپ میشه. خب فرمت خاصی نیست، ولی داخلش فولدر بندی باید هایراکی خیلی استانداردی
> داشته باشه. یعنی لایبرری جدا باشه، دیزاین کاستوم دیزاین ها جدا باشه، بخش های مربوط به
> مکانیکال جدا، الکتریکال یعنی شماتیک، پی سی بی جدا، که خود اونام باز تو فولدرهای استاندارد
> مشخصی باید قرار بگیرن، و فایل های مربوط به کد ها اینا تو فولدر جدا، و اینها توی یه فولدر
> قرار میگیرن. بعد توی فولدر یه فایلیه به اسم پراجکت، مثلا یه فرمتی مثلا داره دیگه، حالا
> عجیب غریبی نیست، میتونه جیسون باشه مثلا، خب که آدرس دهی این فایل‌ها و است‌ها و اینا تو اون
> فولدرها رو دقیق به این اونجا مشخص میکنه. و اینطوری وقتی یه پروژه لود میشه مثلا تمام بخش
> مکانیکال و کد و شماتیک و پی سی بی و لایبرری هایی که اون پی سی بی نیاز داره و شماتیک لود
> بشه همش با هم لود میشن، کاماندا، همه چی هر چی هست، یعنی فول 100%. این خیلی مهمه. میخوام
> یه استاندارد طراحی بکنی و بعد این استاندارد رو به عنوان فرمت این داخل برنامه قرار بدی، و
> این پروژه هم که سمپل باز میشه اما اول چیز هم به همین استاندارد دیگه قرار بگه. چیزی نباید
> هارد کد باشه در اپ. به این ترتیب ما یه سیستم داریم که خب پروژه رو مثلا اکسپورت میکنه که یه
> فایل باید بشه، بعد مثلا ایمپورت یا اوپن یا فرق نمیکنه، اوپن رو که میزنم اون فایل هم میتونه
> فولدر انتخاب بکنه پروژه رو، هم که میره در فولدر انتخاب نمیکنه، میره اون فایل پراجکت رو
> انتخاب میکنه که شاید مثلا بهتر یه فرمت یونیک هم بذاری براش که با فایل های دیگه قاطی نشه،
> کاملا هم تو اونجا فیلتر بشه بفهمه اون فایل پراجکت رو باید انتخاب بکنه، همون که فرمت داخلش
> مثلا جیسونه. و پروژکت ربات استودیو و مثلا میتونی دات مثلا ربات استودیو باشه، مثلا یه چیزی
> دیگه دات استودیو باشه، دات ربات باشه اصلا. خب و اون دیگه میره لود میکنه و اینها داخل در حد
> دیگه میدونه همه asset ها و اینا رو لود میکنه، حتی یک بخشی هستش به تبع اضافه باید بکنی تحت
> عنوان همین مثلا پراجکت که توش دیگه مرتب شده، تر و تمیز asset ها هستن، هایراکیشون هست، وقتی
> روش میزنه سمت راست ای پریویوی چیزی داره مثلا میتونه نشون بده، یه چیز این شکلی میخوام ازت که
> برام پیاده طراحی بکنی اول و بعد

On a Build place and the project's files (2026-11-14, dictated; "توان اصلی" is taken as
"تب اصلی", the top bar; "مگر اینکه اینا اوپن سورس باشن" as the condition it reads as):

> به توان اصلی میخوام یه تب اضافه بکنی آخرش به عنوان بیلد. و این یا مثلا میک، نمیدونم یه چیز
> این شکلی. خب که وقتی داخلش میره تمام کارهایی که باید بکنه برای اینکه این ربات ساخته بشه قرار
> بگیره به صورت اتومات از روی اطلاعاتی که داره دیگه. مثلا چی؟ مثلا قسمت های مکانیکی میاد، آقا
> مثلا اکسپورت مانیفکتچرینگش رو مثلا داشته باشه، بزنه تمام فایل های مانیفکتچرینگ لازم با اسم
> قطعات و مرتب و ترتمیز با فرمت مناسب اکسپورت بشه. یعنی سیو بکنه دیگه، اکسپورتش مثلا توی فولدری
> که انتخاب میکنه سیو بشه. یا اینکه یه اکسپورت آل هم داشته باشه دیگه، همه رو مثلا توی فولدری
> اکسپورت بکنه، چیزای مانیفکتچرینگ. یکی دیگه میخوام مثلا این باشه که بحثای مثلا پی سی بی و
> مونتاژ و اینها رو اکسپورت بکنه، دیتاش، چیزی که استاندارد مانیفکتچرینگ اونه. حالا با فرمت
> مختلفی ساپورت می‌کنه، فرمت مختلف اجازه میده. یکی دیگه‌اش اینه که مثلا بای پروداکت، پروداکتی که
> بعد بخره رو لیست بکنه مشخص بکنه. بتونه بزنه پرینت کنه، اکسپورت کنه پی دی اف. یکی دیگه بحث
> پروگرام کردن میکروهاست. خب قاعدتا من دلم نمیخواد که بیام اینجا پروگرامر بسازم که، مثلا باید
> احتمالاً وصل شه به اون نرم افزاری که مگر اینکه اینا اوپن سورس باشن، یعنی اگر اینطوری باشه که
> پروگرامرهای آرم و پروگرام مثلا اونی که بیلد میکنین برای همه میکرو اوپن سورس و همه چی آماده
> است، طرف فقط یه پکیج میتونه بگیره و چیز کنه، خب خودمون میتونیم انجام بدیم. اما اگر نه، خب بعد
> با آیدی که اونا میدن دیگه کار انجام بشه دیگه، ادامش. اینا رو میخوام یه همچین چیزی رو دیزاین
> بکنی، اول طراحی بکنی و بعد پیاده سازی بکنی. در ضمن در مورد بخش مربوط به همون لیست آیتم، لیست
> پراجکت که بهت گفتم، باید یه هایراکی فایل و اینها تو بتونی نشون بدی که من الان توی نمیبینم اصلا
> جایی همچین چیزی گذاشته، چون پارتس لیستی که گذاشته خیلی مربوط به بخش فقط همین طراحی مکانیکاله،
> در حالی که من چیزی که خواستم این بود که یه جایی باشه که طرف بزنه ساختار پراجکتش بر اساس فایل
> ها و چیزایی که هست رو بتونه ببینه. حالا همین تا همون بیلد هم میتونی، البته یه جا بذاری که مثلا
> هایراکی شده، ولی اون قسمت فرعیه. چیز اصلی که گفتم باید داشته باشه همینی که گفتم. عملا میتونی
> فکر کنی ساخته یه ربات چه کارهایی میخواد، اون باید اونجا ساختار مرتب و منظمی داشته باشه.

On a Home page (2026-11-14, brief 102):

> وقتی در نوار بالا روی ربات استودیو زده میشه، میخوام یه صفحه هوم دیزاین شده خیلی مدرن و
> قشنگ نشون داده بشه که توش last project ها لیستش باشه و اینکه مثلا یه دکمه‌ای که بتونه بزنه
> مثلا open project و new project رو داشته باشه. یه توضیح هم داشته باشن هر کدومشون دیگه. یه
> همچین چیزی رو میخوام پیاده بکنم. و چیزایی که لازمه داخلش باشه

On merging finished work (2026-11-14, brief 103; dictated, it opens with a few English words
the dictation misheard and breaks off at the end):

> Hope, I mean, in Codeigneur, رو هم الان روی شاخه اصلی مرج کن دیگه، با دقت و اینا مرج کن.
> دقت هم با هر فایل کدی چیزی اگر توی گیت ترک نمیشه باید در گیت باشه اینا، اد بکن و در نهایت
> هم پوش بکن. دقت کن به خاطر چی؟ به خاطر اینکه الان یه نفر دیگه اگر اون پروژه کلون کرد باید
> بتونه پروژه رو بسازه دیگه. در این چک رو میخوام الان انجام بدیم و به طور کلی هم وقتی داری
> کار میکنی، حالا چون تو کلاد روی ورک تری کار میکنه حتما وقتی کدا تموم نوشته شده اینا حتما به
> شاخه اصلی مین مرج بشه و توی پروژه اصلی توی کامپیوتر هم تو مسیر اصلیش دیگه کپی بشه، قرار
> بگیره دیگه، جایگزین بشه کدا. که یه وقت کدی که درست کردیم از

On a list page for the heads of the schematic navigator (2026-11-14, brief 106; dictated,
"کنترل کریر" is the board "Controller carrier", "اکچویتورز" is Actuators):

> وقتی روی سردسته شیت ها کلیک میشه مثلا توی این تصویر روی کنترل کریر کلیک میشه یا بعد مثلا رو
> اکچویتورز کلیک میشه میخوام یه صفحه باز بشه که توی اون صفحه شیت ها باشن با یه تصویر چیزی ازشون
> که طرف بتونه راحت روش کلیک بکنه باز کنه. میتونه به صورت لیستی باشه یعنی یه آواتار باشه بعد
> تایتل باشه بعد تاریخ آخرین ادیت باشه یه مشخصه خیلی ابسترکتی ازش باشه که راحت روش بتونه کلیک
> بکنه. یه یو آی خیلی هم خوب و مدرن داشته باشه اون مثلا اگر صفحه خیلی کش اومده بود برای عرض این
> تیبله یه چیز ماکسیمومی ثابت بمونه ثابت باشه. یه چیز این شکلی میخوام دیزاین بکنید که روش کلیک
> میکنه بره توی اون شیته. حالا دیگه اکسپند شدن اینا قاعدتا روی اون فلش باید کلیک کنه اکسپند و
> کلپس رو تغییر بده.

On the cores under Schematic and PCB (2026-11-14, brief 107):

> میخوام بدونم برای طراحی شماتیک و PCB، مخصوصا PCB، آیا ما از همون هسته اوپن سورس خیلی قوی
> استفاده کردیم در پروژمون یا نه داریم با JS و اینا می نویسیم و در نتیجه سیستم خیلی ضعیفه؟
> میخوام بدونم چون قابلیت های حرفه‌ای طراحی PCB میخوام داشته باشه. عملا میخوام حتی PCB ها با
> فرمت های استاندارد معروف هم حتی بتونه باز بکنه.

On the Project place (2026-11-15, brief 109; sent with a picture of a custom part picked in it):

> تب پراجکت رو هم تو اپ میخوام طراحیش مدرن بکنیم. مثلا آیتما اگر انتخاب میشن، کدن، چیزی هستن،
> نمیخوام که کد رو نشون بده که. حالا میتونه یه گزینه‌ای داشته باشه که بزنه کد رو مثلا توی کد
> ویور نشون بده، اونم تازه با سینتکس هایلایتینگ، مثلا برای وی اس کد یه اینستنت الان درست بکنیم
> مثلا بتونه اون کد رو باز بکنه، حتی ادیتیبل و هرچی باشه. ولی میخوام مثلا چیزای کاربردی باشه،
> اطلاعات کاربردی باشه. مثلا اگر رفت روی کنترلز، کانکشنز، اینا چیزای با اینترفیس یو آی نشون
> بدی چیه، چه اتفاقی میافته، یه طراحی مدرن مناسب. یا مثلا در مورد قسمت های مکانیکال نشونش بده،
> یه پریویو نشون بده ازش. میتونه حتی سه‌بعدی باشه، طرف روتیت کنه و ببینه، به اضافه حالا یه سری
> مشخصات مربوط به متریال و مانیفکتچرینگ و حالا چیزایی از این دست. این کار رو میخوام انجام بدیم.
> مثلا تو اسمبلی میرم زیاد این روشن و مشخص نیست. یه طراحی میخوام که هم حرفه‌ای باشه، هم قابل
> فهم باشه، هم ساده باشه، هم مدرن و زیبا باشه، یک پارچه باشه با این طراحی مدرن جدیدی که داریم
> میکنیم. برای بخش پراجکت که لیست رو نشونده.

On the Project place's folders (2026-11-15, brief 110; dictated, it breaks off):

> خب برای این بخش پراجکت، برای فولدرها بر اساس اینکه خب اه، چی هستن آیکون اختصاصی درست کنم.
> حالا آیکون فولدرشون به شکل جنرال هست، ولی خب بغلشون باید یا مثلا به یه شکلی تغییر بکنم که
> اصلا مکانیکالا مشخص باشه، الکتریکال جدا، کد جدا، کنترلز جدا. یه همچین چیزی برای اون آیکون
> فولدرشون و اینا بذار که راحت فهم باشه که آقا مثلا داخل این قرار مثلا موشنزا رو ببینی یا
> الکتریکالا رو ببینی. اگه شماتیک مثلا برای شماتیک آیکون اختصاصی درست کن برای فولدرش، برای پی
> سی بیش همینطور. اه، آیکون ها همین شکلی مثلا مینیمال باشن، ولی خب اگر لازم شد مثلا یه حالت
> مثلا PNG مانند مثلا عکس دیزاین شده یه پرجزئیات بذاری هم مجازی استفاده کنی. مهم اینه که به هر
> حال کاربر نگاه میکنه راحت بفهمه که آقا این فولدر

On the Schematic place, its core and Altium's details (2026-11-15, brief 114; it breaks off; "مریروش"
is taken as "the wire", "آتو ارنج" as auto-arrange):

> الان میخوام بخش شماتیک اپ رو بررسی کنی، ببینی آیا ما از %100 امکانات و فیچرهای کور اوپن سورسی
> که انتخاب کردیم استفاده کردیم. چون قرار بود یه کور خیلی قوی یعنی قوی‌ترین کور اوپن سورس رو شروع
> بگیریم که نخواهیم چرخو از اول اختراع بکنیم و شروع به گسترشش بکنیم، یعنی همون کور رو عملا دیگه ما
> شروع بکنیم به دیولپ کردنش برای خودمون و عملا بهش فیچرهای دیگه اضافه کنیم. اگر فیچرهاش کامل نباشه
> برای انجام کارهای طراحی شماتیک، حداقل ویوشون و اینها. مثلا قابلیت‌های ادیت شماتیک مربوط به آلتیوم
> دیزاین رو بررسی میتونی کنی، ببینید چیا داره. مثلا وقتی روی وایر کلیک میکنیم میشه موضوع که مریروش
> یه حالت خاص پیدا میکنه که میشه جابجا کرد وایرها رو، مثلا یه دکمه آتو مثلا ارنج داشته باشه که خیلی
> هوشمند اینا ارنج بکنه، حالا اون آتو ارنج هم زیاد مهم نیست اگر الان فیچرش وجود نداره، اصلا مهم هم
> نیست که پیادهش کنی، نمیخواد چون AI اینا رو داره طراحی میکنه، خودش میتونه خیلی خوب و زیبا بکشه. یه
> همچین چیزایی رو میخوام. یا مثلا وقتی وایرها از رو هم رد میشن یه نیم دایره بزنه اون که مشخص بشه یه
> خط از روی خط دیگه رد شده. این ریزه‌کاری‌ها، این جزئیات، اینا برای من مهمه. یا اگر مثلا کامپوننتیه
> که عکس داره، فرض کن یه مثلا یه پروسسوره، خب میخوام این امکان وجود داشته باشه که تو شماتیک برای
> اون یونیت یه عکس، یه آیکون بشه گذاشت، عکس آیکون آواتار هر چی هست، ممکنه عکس واقعی باشه که طراحی
> شده هر چی. خب قاعدتا ما که یه لایبرری عظیم از همه قطعاتی نمیاریم بذاریم توی این، اصلا نمیذاریم.
> این لایبرری ها جزء پروژه خواهند بود، پروژه‌ای که طراحی میشن، حالا توسط AI وقتی داره ایجنت طراحی
> میکنه برای اینکه تو گایدلاینش اینه که آقا برای این یونیتا عکس هم بذار که کسی که شماتیک رو میبینه
> سریع بفهمه مثلا این رسپبری پایه، این ESP32

On several windows (2026-11-15, brief 115; dictated, "بندازه توی بکشه بندازه بیرون" is "drag it
and throw it out"):

> Okay, uh, app robot studio multi-window رو ساپورت بکنه. قاعدتا باید هم در گایدلاینش ثبت بشه،
> هم پیاده سازیش بکنی که دیگه از این به بعد ساختار مولتی ویندو رو ساپورت بکنه. دیفالت که باز
> میشه، خب یه صفحه‌ایه، ولی مثلا کاربر بتونه کدها رو مثلا همین تبای کد رو بندازه توی بکشه بندازه
> بیرون، تبدیل به یه ویندو بشه، برای مخصوصا سیستم‌های چند مانیتوره این خیلی کاربردی. یا مثلا حتی
> بخش شماتیک رو بگیره بندازه بیرون، مثلا بشه یه چیز، یا موشن رو یعنی حتی اون تبای اصلی بالا هم
> میخوام این قابلیت رو داشته باشه.

On the Code place (2026-11-15, brief 116; dictated):

> برای بخش کدینگش قرار بود از VS Code استفاده کنیم که اه، فول فیچره دیگه، میخوام بدونم که
> استفاده کردی از VS Code دیگه، درسته؟ و اگر مثلا یه محیط برنامه نویسی مورد تایید من محیط مثل
> PHP استورم و پایچارم و اینهاست، اونا خیلی خوب طراحی کردن محیطای برنامه‌نویسی رو. میخوام نزدیک
> اونها باشه این محیط طراحی کد. قاعدتا لایت مود دارک مودش از اپ گرفته میشه دیگه، ولی خب از نظر
> ساختار و اینکه مثلا کلیدای میان برداشته باشه و اینها بخش کدینگش، میخوام مطابق همونها باشه.
> یعنی هدف نهایی اینه که یه چیز فول فیچر مثل اونا بسازیم، برای کد نویسی البته رباتیک دیگه، در
> این محدوده کار بکنه و ام، البته خیلی دقت بکن، تمام این کد و اینا توسط AI عملا نوشته، AI ایجنت
> نوشته میشه دیگه، ولی محیط کد نویسی خیلی قوی و خوبی میخوام و فولی میخوام داشته باشه. که راحت
> کاربر بتونه کد رو توش ببینه حتی برای بحث رباتیک و اینا احتمالا بعدا فیچرهای خاصی بهش اضافه
> خواهیم کرد. پس از همین الان میخوام خیلی قوی باشه.

On the schematic's export (2026-11-15, brief 120; dictated — the first words, "Within Barry in", are a
slip of the dictation; "کیکت" is KiCad; "حالا من این طرف چقدر اکسپورت میخواد انجام بده" is not clear and is
not taken as a requirement):

> Within Barry in بخش شماتیک دقت بکن. اکسپورت کیکت ننویس. اکسپورت داره. حالا این اکسپورت اصلا باید
> به نظرم مثلا توی یه 3 نقطه چیزی سمت راست اد اون بالا باشه که میزنی اصلا این چیزا رو نشون بده و نه
> اینکه این پایین باشه. حالا من این طرف چقدر اکسپورت میخواد انجام بده و وقت اکسپورت رو که میزنه یه
> صفحه دیالوگ اکسپورت باز بشه که حالا توش بتونه فرمتایی که اکسپورت ساپورت میکنن رو انتخاب بکنه و
> نکست استپش بره مثلا فولدری که قراره دستینیشنی قراره اکسپورت بکنه رو مشخص کنه.

On the sample, the units and their avatars (2026-11-15, brief 121; three messages, dictated —
the first opens with a word the dictation misheard, "برده" is taken as "board", "زومات" as zoom):

> Hope مثل AI agent عملا این پروژه‌ای که الان هست میخوام تمام این قابلیت‌ها توش دیده بشه دیگه.
> این پروژه سمپل منظورمه، قاعدتا برای اون یونیت ها، برد ها، یونیت ها یه آیکونی بذاره. یونیت های
> بزرگیه مثل مثلا ESP و اینها یه چیزی در شماتیک دیده بشه که راحت فهمتر باشه دیگه دیدنش دیگه.
> این ویژگی برتر این نرم افزار نسبت به باقی نرم افزار مثل آلتیوم دیزاین اینا هم دیده بشه.

> There طراحی یونیت درست الهام گرفتیم از آلتیوم دیزاین، ولی خب خیلی طراحی بهتر از اون رو میشه
> انجام داد. یعنی مثلا همینجا این تصویر بورد که قرار میگیره مثلا کنارش اسم قطعه سمت راستش اسم
> قطعه با مثلا حالا اون مشخصه زیرش قرار بگیره. میتونیم مثلا همچین کاری انجام بده، یا مثلا به
> صورت خیلی فقط اسم قطعه مثلا تایتلش باشه، چون حالا نمیخوام خط زیاد بشه. و جوری باشه که این
> شکل برده مثلا از نسبت یا مربعی باشه یا 1:2 باشه همیشه، یه چیز استانداردی باشه که AI ایجنت هم
> بفهمه و عملا همه شماتیک‌ها یه ساختاری استاندارد داشتن. و البته از همه مهمتر اینه که نمیخوام
> این یونیت ها خیلی کش پیدا کنه، در نتیجه باید طراحی و ساختارش جوری باشه که کشدار نشه این
> شماتیک کامپوننت هاش. مثلا میتونه به صورت مثلا یه تایتل باشه، مثلا متفاوت باشه اسم قطعه و
> اسمی که در شماتیک، یه تایتل خیلی ابسترکت باشه تفسیر کنه ESP فلانه. یا مثلا ماژول فلانه. یه
> چیز فرندلی، یوزر فرندلی.

> میتونه مثلا سایزش همواره مربعی باشه آواتارش، موس که روش میره یه زومات بکنه مثلا بزرگ بشه عکسه
> که راحت‌تر بفهمه چیه. خب سایزش دیگه استاندارد مربعی باشه. بعد از اینکه خب این توی فضای کمتری
> میگیره و خیلی مهمه برام که این گفتم یونیتا در طراحی شماتی انقدر کش پیدا نکنه.

On the mouse wheel pressed, and on right-click (2026-11-15, briefs 122, 123; dictated, "PCP" is PCB,
"پنه" pan, "سالید" the solid / mechanical design; it breaks off):

> ببین، موقعی که اه، اون دکمه ویل که معمولا برای اسکرول و زوم و اینا استفاده میشه رو فشار میدیم و
> حرکت کنیم، دیگه نباید روی کامپوننت ها مثل کلیک دیده بشه. یعنی حتی رو کامپوننت ها هم وقتی که اون
> ویل فشار داده میشه باید بره تو همون حالت در حقیقت درک کردن برای موو کردن صفحه. این جز استاندارد
> در حقیقت همه جا باید برقرار باشه. از بحث شماتیک و PCP تا بخش سالید، یعنی همون طراحی مکانیکیمون،
> این دکمه ویل وقتی فشار داده میشه عملکردش پنه، یعنی دستیه که اینا تکون میده، جابجا میشیم توی صفحه،
> رو هر جا حالا این کار رو انجام بده. در ضمن برای رایت کلیک هم کانتکست منو میتونی بذاری، یعنی این
> فانکشنالیتی کانتکست منو یه سری از کارها، اکشنها، تنظیمات، اینا میتونه توی کانتکست منو باشه دیگه.
> رایت کلیک میکنه، حالا اینجا برای شماتیکه ولی خب توی گایدلاین بنویس که این قاعده کلی هر جای چیزی
> اضافه کردیم طراحی شد چیزایی که خیلی لازم نیست جلو دست باشه میتونه بره توی همین کانتکست منو قرار
> بگیره. مورد بعدی که باید رعایت بکنی بحث همین رو

On a programmed unit's code (2026-11-15, brief 124):

> ببین، در مورد بخش شماتیک ازت میخوام که اگر مثلا یه یونیتی پروگرامبل هست و پروگرام میشه، باید در
> حقیقت یه لینکی به پروژه کدش داشته باشه، پروژکت کدش داشته باشه که مثلا کلیک میکنه سریع بره تو اون
> بخش مربوط به کد نویسیش.

On the Code place's languages, running Python and its actions (2026-11-15, brief 126; dictated, it
breaks off):

> خب ببین، یه موردی که هست این که کد هایلایتر کدایی که استفاده میشه رو به هر حال باید ساپورت بکنه
> دیگه. کدایی که برای برنامه‌نویسی یه ربات استفاده میشه سی هست، پایتون هست، این دوتا خیلی مهمه.
> حالا ممکنه مثلا برای آردینو اینا چیز دیگه هم باشه، ولی خب میخوام که کد هایلایتر هم حداقل اینها رو
> دیفالت داشته باشه داخل خود کد دیگه. در ضمن برای اجرا پایتون هم میخوام که امکان اجراش باشه.
> قاعدتا اون اینترپرتر رو نمیدونم اینجور چیزها رو باید مثلا انتخاب میکنه دیگه پایتون از روی سیستم
> و اینها. یه چیز میخوام خیلی کار باهاش راحت و سر راست باشه. مثلا اون بالا من الان میبینم مثلا
> برای پایتونا ران وجود نداره. این اکشن های بالا باید متناسب باشه با فایلی که داخلش هست. یعنی مثلا
> اگر روی فایل یووانه، خب قاعدتا میشه مثلا بیلد آپلود دیگه، ولی مثلا برای پایتونه مثلا میشه ران،
> بیلد نداره پایتون که. حالا اگر قراره که روی مثلا رسپری پای مثلا ریخته بشه، مثلا گزینه دیپلوی
> مثلا میتونه داشته باشه، چیزی که استاندارد و میشه پیادهش کرد دیگه. باید

On the card that opened on a click (2026-11-15, brief 129; dictated — "PCP" is PCB, "سالید" the
3D / mechanical design, "یه آیم" is taken as "an item", "تبندی" as tabs):

> روی یه آیتم کلیک میکنیم، حالا هم در شماتیک PCP در همه جا همین هست، در سالید یه چیزی پنجره باز
> میشه سمت راست بالا که اون هم باعث پرش صفحه میشه، هم اصلا اطلاعات خوب و مفید خاصی رو نمیده. من
> ازت میخوام که این رو ورداری، تو استانداردم البته بذاری که لازم نیست همچین چیزی رو هی برای همه
> جا بذاری، ولی خود محتواش مهمه که باشه. و با یه UI خیلی بهتر و حرفه‌ای‌تر و مدرن‌تر و ویژوال‌تری
> نشون داده بشه به کاربر که موقعی که مثلا در صفحه طراحی قسمت مکانیکال رو کلیک میشه رو آیتم، اون
> پایین گزینه‌هایی که میاره یه آیم باشه. همچنین تو رایت کلیک تو کانتکست منو هم مثلا باشه آقا روش
> بزنه مثلا دیتیلزش. خب مثلا اینجا میشه دیتیلز اند متریال، مثلا بیزنه مثلا بیاره سمت راست بدون
> اینکه توی صفحه اصلی پرش ایجاد بکنه. بیاره مثلا این سمت راست نشون بده دیگه، بحث all details و
> اینا هم نیست دیگه، تبندی میتونه داشته باشه و چیزاش هم داخلش ویژوال باشه، خیلی مرتب و منظم نشون
> بده. از قسمت مکانیکال شروع کن، بعد از اینکه پیاده کردی تایید کردن میتونی برای باقی قسمت شماتیک
> و PCP و هر چیزی که هستش، هر جایی که این هستش پیاده سازی رو انجام بده.

On what an agent makes for one robot (2026-11-15, brief 133; dictated — the first word, "Problem",
is a slip of the dictation; "اجایل" is agile, "فایل اگزه" an .exe file, "منیو" is taken as "the
robot", "فایل اگزس" as "the exe file", "اساین" assign):

> Problem یه چیزی که ممکنه اه، کاربردی باشه ولی خب ما که نمیدونیم برای بردها همه بردها رو که
> نمیتونیم تو این تعریف بکنیم، اصلا هدف هم این نیست که یه نرم افزار بذاریم که بردها همه توش
> تعریفش لایبری های سنگین داشته باشه، نه یه نرم افزار اجایل ربات استودیو داریم میسازیم و AI که
> عملا خیلی از چیزها رو روش پیاده میکنه. مثلا فرض کن ممکنه AI ایجنت تصمیم بگیره که یه اپ مثلا
> جاوا اسکریپتی چیزی مثلا درست کنه، یه UI درست بکنه که یا حتی فایل اگزه، یه فایل اجرایی هر چی
> درست بکنه که اه، مثلا کاربر وقتی رانش میکنه مثلا یه محیطی رو ببینه یا یه اتفاقی بیفته، حالا
> ممکنه یه UI کنترلی باشه، ممکنه اجراش میکنه و مثلا فریمور اون برد خاص نصب میشه، ستاپ میشه،
> ایمیجش ساخته میشه، ممکنه همه این چیزا باشه دیگه. یه سری اکشن هایی که استاندارد مثلا برای اون
> ربات انجام شده، مثلا ربات خیلی پیچیده ممکنه که سیستم اجرایشون ایمیجی داشته باشن برای سیستم
> عاملشون، از این چیزا ممکنه همه اینا باشه. حالا من ازت چی میخوام یه قابلیتی بذاری که AI ایجنت
> اگر خواست یه چیز این شکلی رو اضافه بکنه، البته باید منطقی باشه دیگه، اون چیزای منطقی مثلا این
> قابلیت ها ممکنه در قسمت بیلد یعنی جایی که دیگه منیو میخوایم بسازیم اضافه بشه، خیلی بعیده توی
> ربات و نمیدونم موشن و شماتیک و PCB و کد و پارت و اینجور چیزا باشه، در نتیجه تو قسمت بیلده.
> میخوام بذاری اگر همچین چیزهایی برای خاص اساین بکنه برای یک اه، چیز خاصی، یه مثلا یه برد خاصی،
> یه کنترل خاصی، یا اصلا نه به عنوان یه مثلا دیپلوی ایمیج چیزی بخواد اصلا کنه، اجازهش رو داشته
> باشه که همچین چیزی رو توی استراکچر پراجکت بنویسه، باید یه ساختار داشته باشه که اون AI ایجنت
> بتونه از طریق MCP این نرم افزار ربات استادیو بفهمتش دیگه، و اون فایل رو جای درست هم بذاره.
> وقتی به MCP مثلا فایل اگزس هر چیزی که هست میده، ممکنه یه فایل زیپ بده، ممکنه یه مجموعه فایل
> بده، هر چی ممکنه باشه دیگه. اونها باید در یه جای خاص اختصاصی در پراجکت در استراکچر پراجکت
> ذخیره بشن که خب قاعدتش هم در فرمت فایل پراجکت ربات استودیو باید اضافه بکنی، و اینکه ممکنه
> آیکون آواتاری آیکونی چیزی داشته باشن که ویژوال دیده بشه، دکمه ها اکشناشون لینک میشه قاعدتا به
> یک چیزی دیگه، به یه مثلا فایل اجرایی که اون چیزه درست کرده، اون AI ایجنت درست کرده. قاعدتا جزء
> مثلا کدای اصلی نیست این کار، این کار برای بخش در حقیقت یک کدای اکستند شده یا چیزای مثلا نصب شده
> رو سیستم اجرا کردن و اینها هستش. یه جور اکستنشن. ولی خب این قابلیت رو هم باید داشته باشه که
> اگر مثلا یک کد مثلا که قرار رو کامپیوتر اجرا بشه، خب جز کدایی نیست که برد رو قرار پروگرام بکنه
> و اینجور چیزا دیگه، این کد هم اگر همچین کدی طراحی شده باشه توی این پراجکت، باید توی قسمت بیلد
> گزینه اجراش رو بتونه AI ایجنت اضافه بکنه که اینطوری مثلا یه دکمه خیلی خوب داشته باشه، یه آیکونی
> داشته باشه مثل یه اپ مثلا ران بشه، طرف سریع اونجا تو هم بیلدش رانو بزنه، محیط مثلا کنترل هر
> چیزی که هستش اجرا بشه، یعنی علاوه بر اینکه قاعدتا در قسمت کد باید قابلیت اجراش وجود داشته باشه،
> در قسمت بیلد هم میتونه حالا به صلاحیت خود AI ایجنت این اضافه بشه.

On how the robot is drawn (2026-11-15, brief 135; dictated, with a picture of the bar that says
"Hexapod H1" — "سالید" is the solid / 3D design, "وایر اج" wire edges, "فلافی" fluffy: soft):

> در بخش طراحی سالید اونجا یه چیزی هست که اسم پروژه رو نوشته، مثلا اینجا هگزپاد اچوانه. میخوام سمت
> راستش یه خط عمودی باشه جدا کننده و بعد چند تا آیکون باشه، مثلا یکیش حالت پرسپکتیو، یکی ایزومتریک
> درست، یعنی روش کلیک میکنه بین این دوتا سویچ بکنه. البته اگر ساپورت میکنه نمایش سه بعدی مون. یکی
> دیگه حالت در حقیقت همینطوریه که سالیدو با وایر اجا نشون میده، یکیش سالید خالی، یکیش وایر اجه. یکی
> دیگهش ریالیستیکه، البته اگه ساپورت میکنه نمایششون، یعنی رندر با نورپردازی خیلی مثلا ریالیستیک
> منظورم خیلی قشنگ و حرفه‌ای دیده بشه دیگه، حالت فلافی و خیلی خوب و تمیز و اینا. انگار یه حالت نزدیک
> به رندر. میخوام اینا رو بذاری روش، کلیک میکنه مثلا میتونه اگر دو گزینه است بینشون سویچ کنه، اگه
> بیشتر از دو گزینه است میتونه مثلا پایینش باز بشه، گزینه ها بیاد که در اون صورت نوشتن باید داشته
> باشه دیگه، که هر کدومش چی کار میکنه.
On the schematic's connections and a standard library of board components (2026-11-15, briefs 134,
136; dictated — "بحثش کنی" is taken as "join it", "بس میشه" as "connects", "دیپد" as DIP / through-hole,
"SMDN" as SMD, "بولورینگ" as bearings):

> بخش شماتیک باید فیچرهای نسبتاً کاملی از چیزایی که توی آلتیوم دیزاین هست رو داشته باشه. مثلا یه
> مقاومت که میذاری روش که کلیک میکنی میبری بالا، مثلا میخوای بحثش کنی به یه پد دیگه وصل نمیشه، باید
> وصل بشه. اگرم حتی مستقیم اون گردالی پینش بخوره به روی یک دونه از اینا پدا قرار بگیره، باید اتومات
> وصل بشه به اون مسیر. حتی وسط مسیر دیگه قاعدتا هم باشه باید همین کارو بکنه. بعد در ضمن میخوام که
> قابلیت یه سری چیزا باید داخل خود در حقیقت نرم افزارمون استاندارد تعریف شده، چیزای پرکاربرد. چیزای
> پرکاربرد چیه؟ مقاومت‌ها، انواع مقاومت‌ها، انواع خازن‌ها، انواع این دوتا خیلی مهمن. شاید سلف هم هست،
> چیزایی که خیلی پرکاربردن و میشه به جای اینکه بیایم یه عالمه ازشون تعریف کنیم، نه، به صورتی که به
> صورت مثلا استانداردن، دیپد، SMDN، سایز بندی های مختلف دارد، اهمای مختلف دارد، ارزم به حضورتون مثلا
> خازنا انواع SMDN مختلف داریم، تانتال داریم، مثلا الکترولیت داریم. اگر اینها رو میشه استاندارد خیلی
> دقیقی دارن که میشه پیاده سازیشون کرد و داخل این گذاشت که میتونی به عنوان توی پکیج استاندارد در حقیقت
> اینا رو تعریف بکنی و قرار داشته باشن و خود AI ایجنتی هم که از طریق MCP بس میشه دیگه میتونه چک بکنه
> اون کامپوننت هایی که استاندارد هست رو از همون کامپوننت های استاندارد استفاده بکنه. ولی باید خیلی
> دقیق باشه، چون باید هم شماتیک خیلی خوبی داشته باشن، هم براشون یه عکس مناسب چیزی بزنیم، مثلا تفسیری
> بفهم این خازن تانتال یا الکترولیت یا چیه. و همچنین PCBشون خیلی دقیق و درست باشه. چنین چیزی رو من یه
> لایبرری استاندارد از نظرم برای بخش طراحی برد میخوایم. البته در آینده برای بخش مکانیکال، برای
> بولورینگ ها اینها هم خواهیم داشت، ولی فعلا برای بخش برد میخوام پلن بکنی پیاده بکنی. اگرم جایی مثلا
> به صورت اوپن سورس خیلی مرتب و تمیز هست، میتونی و استاندارد و معروف و معتبر دیگه، نه هر پروژه‌ای،
> میتونی از اونها هم استفاده بکنی. حالا یا مستقیم میتونی بیاری بذاریشون در یه فولدری تحت عنوان مثلا
> لایبرری، توی لایبرری هم مثلا برای در حقیقت همین طراحی شماتیک PCB باید بذاری، چون لایبرری برای قسمت
> مکانیکال هم خواهیم داشت. مثلا قرارشون بدی لودشون بکنی یا فرمتشون رو تبدیل بکنی که مناسب برنامه‌مون
> بشه و هر کاری لازمه رو انجام بده.

On what the mechanical side lacks for a robot to be really built (2026-11-15, brief 137; dictated —
"فرسکاری" is milling, "سوراخکاری" drilling; the question it ends on was answered with the six gaps of
roadmap item 19, and "Yes, start" followed):

> حالا به نظرت ما میخوایم خب این اپ پرکتیکال باشه دیگه، یعنی واقعا نقشه های خروجی و قابل ساخت و همه
> اینا رو بده. چه چیزایی کم داره تو بخش مکانیکالش مخصوصا؟ که خب یه AI ایجنت بهش وصل میشه بتونه ربات
> طراحی کنه، مشکلات رو بفهمه و ساختار رو درست ولی طراحی کنه و بعد باید خروجی فایل ها برای ساخت آماده
> بشه. قاعدتاً AI ایجنت باید پارت ها رو درست طراحی بکنه و در پارت ها توضیح بده، آقا مثلا این فرسکاریه،
> این سوراخکاریه، این با لیزره، متریال چیه، اینا باید همه مشخص بشه دیگه. هر جایی مشخص برای AI ایجنت
> متوجه میشه و میاد و تکمیل میکنه. تا بدونم که تو به عنوان کاربر برای اینکه یه همچین رباتی رو بشه ساخت
> عملی، با تمرکز رو بخش مکانیکال و ساختش دیگه، چیا کم داره الان این نرم افزار؟
On turning symbols (2026-11-15, brief 138; the answer to what should come next):

> چرخش نمادها

On control mode (2026-11-15, brief 139; dictated, with a picture of its dock — "سرور" is the servos'
read-out, "هایراکی دیزاینر ربات" the robot's outline; it breaks off):

> حالت کنترل که اجازه میده که آیتم رو تغییر بدیم، برای اینکه انقدر شلوغ پلوغ نباشه، این در قسمت پایین
> این نوشته ها، نمیدونم سرور انقدر درصد میلیمتر، اینا رو بردار کلا و در مورد این منوی سمت چپ رو هم که
> مربوط به هایراکی دیزاینر ربات موشن الکترونیکس اینا توش هست، اون هم هاید بشه دیگه، که صفحه قابل دیدن
> و راحت باشه صفحه، فضا باز بشه برای دیدن ربات در حال

On the picker of board components (2026-11-15, brief 140; dictated — it opens with a word the dictation
misheard; "مکعب" is taken as mock-up, "این همدیگه نباشن" as "not like each other"):

> In بخش انتخاب کامپوننت توی شیت و شماتیک دیزاین بورد یکم یو آی رو بهتر بکن، مثلا اون تبای بالا مثل همین
> تبای استاندارد مدرن اپ طراحی شده باشن، یه خورده این همدیگه نباشن، اون ردیف بالا با ردیف پایین و اینا رو
> رعایت بکن، اصلاح بکن. میتونی اول براش مکعب طراحی کنی و بعد پیاده‌اش بکن.

On narrow boxes (2026-11-15, brief 141; dictated, with the picture of the Power input page):

> شماتیک ها تو MCP توضیحی بذار که AI بفهمه این کامپوننت هایی که قراره اد بکنه و اینا اینقدر شماتیکشون کش نیومدش،
> اینقدر عرض نداشته باشن، باید باریکتر باشن، نصف این چیزی که مثلا اینجا عکسشو میفرستن و تو درست کردی باشن. و در
> ضمن در خود سامپل پراجکت هم درستشون بکنه اون

On switches (2026-11-15, brief 142; sent while brief 140 was being built, with a picture of the PCB's view switch):

> ببین در طراحی این سویچ باتنا میخوام دقت بکنی. اینا باید به صورت در حقیقت وقتی سلکت هستن بک‌گراند سفید دارن و
> یه شدو متوسطی شدویی دارن که انگار سه‌بعدی اومدن بیرون انتخاب شدن. اینطوری باید باشه این دکمه. حالا میتونید
> رنگ تکست و آیکون داخلش هم همین پرایمری آبی باشه، ولی میخوام به طور کلی در تمام اپ حالتهای سویچ که انتخاب
> میشن این شکلی باشه

On the schematic's dock (2026-11-15, brief 143; with the picture of its dock):

> دقت کن در حالت دیفالت باید شو آل پین باشه در شماتیک. تایدی شیت رو حذف کن!

On keys for the 3D design (2026-11-15, brief 144; it opens with an English word the dictation added):

> Then میخوام در بخش طراحی سالید سه‌بعدی و اینا هاتکیا رو اضافه بکنیم. میتونه مطابق با استانداردهای سالید ورک هم باشه
> مثلا آندو، ریدو، اینجور چیزها رو

Eleventh message (2026-11-14, about the first version of the second mock-up):

> ببین، در نوار بالا فقط آیکون اگر بذاری کاربر اصلا نمیفهمه چی به چیه. باید نوشتش هم
> کپشنش هم باشه که آقا این کد، این موشنه، این ربات، مثلا اسمش مثلا چی به چی هستن. اینا
> باید به هر حال مشخص باشه دیگه. در اصل وایرینگ نذار، اسم اون شماتیکه. یه شماتیک داریم،
> یه پی سی بی داریم. در جای مثلا برای حالا پارتس و اینا خب خوبه، روی یو آیش کار کن،
> برای حرفه‌ای هم باید به نظر برسه دیگه، قراره که واقعا حرفه‌ای باشه.

Sixth message (2026-11-13, with the hexapod photo):

> ببين قدم بعدی همون چیزی که گفتی رو میتونی اجرا بکنی و بعدش هم بری سر وقت موشن، ولی یه
> چیزی که برای من مهمه در آن بخش مکانیکی یه بخش بسیار مهمه، این نرم افزار هست، اینه که
> این لود اولش یه سمپل واقعا خوب و قوی داشته باشه، یعنی یه ربات 6 پا با مفصل‌های مختلف،
> مثل چیزی که حالا تو تصویر می‌بینی یا اگه تو اینترنت هم سرچ کنی متوجه میشه که اسپک این
> 6 پاها چی هستش. شیش پا با فریم قوی، با فلاپ‌های دقیق، که بعدا حتی بشه خب این نرم افزار
> قسمت 3 بعدیش عملا باید این تداخلات، گیر و گورا، اینا رو لاگ بکنه، مشخص کنه که AI
> ایجنتی که بهش وصل میشه داره دیزاین انجام ده بفهمه که آقا اینجا مثلا فیزیکش غلطه،
> اینجا گیر میکنه از نظر مکانیکی. همه اینا باید به هر حال براش تمهید اندیشیده بشه،
> ماژولار باشه، لاگ بشه، به AI ایجنت گفته بشه، از طریق MCP و اینها. ولی دیزاین اول
> میخوام واقعا یه چیز شاهکار زیبا فوق‌العاده باشه، حتی فلاپ هایی هم بعدا میتونید براش
> طراحی بکنید که زیباش بکنه، ولی محدود نکنید حرکتشو. و یه چیز واقعی مهمه، چیزی که بعدا
> با گسترش نرم افزار و قابلیت هاش هم دیباگش بکنیم، نرم افزار هم نرم افزار قدرت هم در
> نهایت چیز سمپلی که روش هست، لود میشه، از نظر مکانیکال، شماتیک، PCB، فریمور، مکانیکال
> کامل باشه، کار بکنه، یعنی بعدا بتونیم حتی فایل های اجراییش رو بسازیم، کدش رو بیلد
> بکنیم، پروگرام بکنیم، PCB رو سفارش بدیم برای ساخت، قسمت های مکانیکیش رو بخریم و قسمت
> هایی که لازم ساخته بشه رو 3D پرینت بشه یا هر چیزی که هستش ساخته بشه.

On a library of standard mechanical parts (2026-11-16, brief 148; dictated — "بول بیرینگ" and "بولبورینگ" are ball
bearings, "رول بیرینگ" roller bearings):

> حالا ازت میخوام که لایبرری قطعات مکانیکال رو درست بکنی، چیزای پرکاربرد و استاندارد مثل انواع بول بیرینگ، رول بیرینگ، اه،
> چیزای این شکلی. ولی خب باید اولا ساختارشون اه، استاندارد باشه کاملا، چون اینا کدای فنی دقیقی دارن. حالا یا لایبرری آماده و
> الگوریتم آماده براشون هستش که بسازشون، یا اینکه اه، خودت باید بسازی از روی دیتا ها. به هر حال میخوام قطعات استاندارد پرکاربرد
> در ربات ها رو داشته باشه، یعنی بولبورینگ ها رو به سادگی با کد فنیشون که سرچ میکنی بیاره. و خب قاعدتا نمیخوام مثلا چند
> گیگابایت چیز باشه دیگه، لایبرری باشه دیگه. میخوام با کمترین حجم ممکن بیشترین تعداد پارت های استاندارد رو داشته باشیم. و دقت
> هم بکن، این قسمت لایبرری بخش مکانیکال مثل بخش الکتریکال ماژولاره دیگه، یعنی بعدا میتونیم مثلا لایبرری های بیشتر رو بسازیم،
> مثلا بذاریم در این سایت، در یه یو آر الی، در گیت هابی چیزی، و بعد این میره از روی اون میخونه و پکیج ها رو اجازه میده که کاربر
> با یک کلیک اضافه بکنه به نرم افزارش. هم برای الکتریکال اینطوریه، هم برای بخش مکانیکال باید اینطوری باشه.

On the libraries over MCP and in the Add dialog (2026-11-16, brief 149; dictated — "سالید" is the solid / 3D design, "نقش فنی" the
technical drawing, "سبودی" 3D):

> دقت کن برای لایبرری ها باید MCP رو بذاری، چون کل این نرم افزار قراره با MCP AI باش کار بکنه دیگه. همه بخش های این نرم افزار باید
> MCP ساپورت بکنن و MCP که میذاری باید در نظر بگیری هم بحث اینه که لیست بتونن بگیرن از پارت های استانداردی هست، هم دیتیل هر کدوم
> بتونن بگیرن، هم بتونن سرچ بکنن. اینها حتما در نظر گرفته بشه. در مورد محیط در حقیقت این قسمت Add to the Robot تو قسمت سالید خیلی
> مهمه که به نظر من این قسمت لایبرری که میاد یه دیزاین بهتری داشته باشه. یعنی مثلا هر کدوم از این پکیج ها بشه روش زد، باز بشه مثلا
> لیست قطعات و پریویو و حالا عکسشون و اینا و نقش فنیشون مثلا به صورت فشرده دیگه، مثلا سمت راستش نمایش داده بشه. حتی برای بخش در
> حقیقت Add to the Robot هم میخوام وقتی یه پارتی انتخاب میشه اگر مثلا نقش فنیش میتونه از دیتاش رسم بشه یه همچین چیزی هم باشه، مثلا
> بغل نمایش سبودیش گزینه باشه که بزنی سویچ کنه روی اون حالت و سویچ بک بکنه دوباره روش کلیک.

On what the schematic still lacks (2026-11-16, brief 150):

> ازت میخوام بررسی کنی که بخش شماتیک، طراحی شماتیک و منیج و دیدنش و همه این داستان ها، چه چیزاییش هنوز فیچرهای باقی مونده که باید بزنیم
> و پیادهشون بکنی. میخوام این کار رو انجام بدیم.

On what the PCB place lacks, and teardrops and via stitching (2026-11-16, brief 151):

> واسه طراحی PCB ببین چه فیچرهایش مونده که باید بزنیم و انجامشون بده. حالا من یه نمونه رو برات میفرستم. قاعدتا هر فیچری،
> هر امکانی هست باید در بخش طراحی PCB اپلیکیشنمون باشه که از PCB های خیلی ساده تا PCB های خیلی حرفه‌ای مثل آلتیوم دیزاین
> بشه طراحی کرد. خب حالا Teardrop و Via Stitching رو هم با خود هسته KiCad اضافه کن، با همون UI مینیمال و ساده. توی برد سمپل
> هم ازشون استفاده کن و لایو رو به‌روز نگه دار.

On tracks moved where they lie and their size in Properties (2026-11-17, brief 152):

> و این در طراحی PCB یه سری از امکانات رو لحاظ نکردیم. مثلا مثل آلتیوم دیزاین بشه ترک ها رو روش که کلیک کرد موز تغییر شکل
> بده بر اساس زاویه‌ای که در حقیقت این ترک ها روی PCB قرار گرفتن و بتونه کاربر جابجاشون بکنه. و همینطور مثلا دابل کلیک که
> میکنه بتونه قطرش رو تغییر بده. که داره کلیک که میکنه پراپرتیزش باز بشه دیگه.

On the PCB's details, in tabs and visual (2026-11-17, brief 153):

> خب بخشی که دابل کلیک روی کامپوننت و روی ترک و اینا رو میکنیم رو و اون دیتیل باز میشه که حالا باید دسته‌بندی خوبی هم داشته
> باشه، تب بندی داشته باشه و ویژوال باشه، قسمت‌های مختلفش که میشه ویژوال کرد و همونجا به صورت ویژوال چیزی رو نشون داد حتما
> داشته باشه رو اجرا کن. در ضمن برنامه لایو رو هم باز نگه دار که من آپدیت ها رو ببینم.

On work in the background (2026-11-17, brief 154; dictated — "ادیت پیپ سی بی" is "edit PCB", "بانسینگ" debouncing):

> از همه الان میخوام ساختار اجرای ادیت پیپ سی بی و اینا همه قسمتاش حالا قراره ریبیل بشه، هر چیزی بشه، اولا به صورت مولتی ترد
> اجرا بشه، اپتیمایز شده اجرا بشه، حتی پایین صفحه پروگرسی بیاد، حالت بکگراند مثلا اجرا بشه توی اون نوار پایین صفحه. به خاطر
> اینکه نمیخوام باعث شه که صفحه قفل بشه یا لگ داشته باشه کار با نرم افزار، دقت بکن این مولتی ترد کردن و نمیدونم مدیریتشون و اینا
> خیلی مهمه. مثلا فرض کن اگر یه مسیری تغییر میکنه یا ریجنی باید ریبیلد بشه، اگر دوباره اون مسیر تغییر کرد ترد قبلی باید قطع بشه،
> کلا هر جایی از دوباره مثلا ترد ریبیلدش اجرا بشه، یه بانسینگ داشته باشه، تراتلینگ داشته باشه، اپتیمایز بشه تا با سرعت بالا و خیلی
> نرم کار کنه بخش پی سی بی، طراحی پی سی بی، و این بعداً هم باید رعایت بشه. یه ساختار خیلی قوی میخوام براش بچینی و الان درست
> بکنیم پی سی بی، چون وقتی من یه مسیری رو میگیرم جابجا میکنم اصلا کل نرم افزار هنگ میکنه، بعد درست بشه.

On the silkscreen and the solder mask (2026-11-17, brief 155; dictated — "مارکاژ" is the marking, the silkscreen, "سولر ماسک"
the solder mask, "بنزاره برای بود" is taken as "بذاره برای برد", put on the board):

> خب در طراحی PCB لیر مارکاژ و سولر ماسک رو هم بذار. الان توی این لیسته نمیبینم. اینها هم باید مثل آلتیوم قابل ادیت و اینا باشن
> دیگه. اصلا ممکنه یه جایش رو بخواد کاربر طراح یا همون AI سولر ماسک رو مثلا برداره یا مارکاژ بنزاره برای بود. اینا خیلی مهمه.

Then, with a picture of the 3D board cut off at an angle (brief 155; "کراپت میشه" is "is cropped"):

> وقتی پی سی بیو زوم آوت میکنم یهو توی جاهای زاویه های کراپت میشه. ببین مشکل از چیه درستش بکن. در ضمن انتخاب گزینه برای انتخاب
> رنگ سولر ماسک هم میتونی بذاری.

On an AI designing any PCB, the navigator as a tree and the layer stack (2026-11-17, brief 156; dictated):

> میخوام برای بخش PCB ببینید چه فیچرها و امکاناتی لازمه که اضافه کنی که AI بتونه عملا هر PCB رو در سطح آلتیوم دیزاین یا حتی
> بهتر از اون بسازه. باید این قابلیت رو بذاری. به علاوه میگی تو تب سمت چپ اگر بتونی حالت ها رو، شکل و هایراکی رو ویژوال کنی،
> شکل درختی درست بکنی، گروپ بندی بشه، مثلا این ساختاری تایملاینی، یعنی مثلا یه گروپ بعد نتای زیرش نوشته بشه، ساخت درختی
> داشته باشه، یه همچین چیزی اگه بتونی پیاده بکنی خیلی بهتر و قوی‌تر خواهد بود این ساختار. و حتی در مورد بخش بورد ستاپ هم میخوام
> این بخشی که لیرها تعریف میشن و اینا اولا مولتی لیر رو ساپورت بکنه و دقت کن مولتی لیر به معنی اینه که از نظر منطقی درست باشه
> دیگه، یعنی همونجا بشه لیرها رو اضافه کرد، کم کرد، پاک کرد. فقط تاپ لیر باتم لیر دیگه پاک نمیشن، قاعدتا منطق همینه دیگه. و
> عرضم به حضورت که البته خب برای برد یه لایه هم داریم، میتونه برد یه لایه هم طراحی کنه، نه میتونه برد یه لایه باشه و هر لیر هم
> کانفیگاش بتونه اونجا انجام بشه دیگه، یعنی ویژوال بتونه مثلا حالا زخامتشه، هر چیزی که مربوط به مانیفکتچرینگ میشه، حتی رنگ
> لیاتی که مثلا قرار نشون بده اینا مشخص باشه، تعداد لیرها رو خب حتی ممکنه بیشتر از 6 لیر بخواد بسازه و اینا باید بهتر باشن از UI
> UX. مثلا سولدر ماسک رنگش مثلا تنظیماتش بخش مثلا خود سولدر ماسک باشه، برای تاپ جدا، برای باتم جدا، میتونه رنگ‌های مختلف
> داشته باشه دیگه. اینا رو میخوام دقیق و کامل پلن بکنی و اجرا بکنی.

On the project's files: the export and Open project (2026-11-18, brief 157; dictated — "آرس پراجکت آرس پراجه" is taken as
"RS Project, .rsproj", "داد روبو استدیو" as ".robotstudio", "اکسند" as expand):

> ببین دقت کن، برای اکسپورت فایل دیگه آخرش نباید دات زیپ باشه و برای ایمپورت هم همون دات ربات استودیو رو قبول بکنه دیگه، یا
> اینکه کلا یه گزینم باشه به اسم اوپن پراجکت، یعنی ام، به نظرم یکم این ساختار را مرتب تر باشه بهتره. یعنی پروژه هایی که کامل
> زیپ شده ربات استودیو، فایل پروژه هم که همون آرس پراجکت آرس پراجه و حالا اگر فولدر باشه مثلا فولدر اکسپند شده باشه خب اون فایل
> پراجکت رو انتخاب کنه. اما اگر نه مثلا فایل زیپ شده باشه که همون داد روبو استدیوه، خب اون رو انتخاب میکنه و اکسند میکنه و دیگه
> حالا اون ادامه کار.

On what a board still needs, regions and the rule check (2026-11-18, brief 158; dictated — "ریجن" is a region, a copper pour,
"کانتورا" its contours, "ریجن بیلدز" is taken as "Rebuild regions", "دی سی آر" as DRC, "وایلیشن" as violation):

> حالا بررسی کن ببین چه امکاناتی باقی مونده که هنوز بخش طراحی پی سی بی ما نداره و نیاز برای طراحی پی سی بی و ساخته فایلی که
> بتونن بسازنش و درستم کار بکنه و اونها رو اعمال بکن. در ضمن برای اینکه سیستم خیلی بهتر کار بکنه و سریعتر کار کنه، وقتی ریجن
> داریم که به اصطلاح کانتورا رو اینها رو مشخص میکنه، دور خطوط، غیر از اینکه باید کامل پراپرتیز کامل داشته باشه، مثل آلتیوم یعنی
> فاصله ها و اون چیزایی که براش تعریف میشه رو بشه با دابل کلیک کردن روش همونجا پراپرتیزش رو تنظیم کرد و اینها. برای اینکه سیستم
> اپتیمایز و قوی کار کنه، ریجن رو مثل آلتیوم اینطوری دیفالتش رو بذار که اتومات چیز نمیشه، بیلد نشه وقتی ترک ها جابجا شد. اون
> بالا بنویسه مثلا آتو بیلد موقعی که تغییرات اتفاق میافته وقتی ریجن هست، و یا مثلا دکمه ریجن بیلدز باشه که موقعی که تغییر کردم
> اون دکمه بیاد دیگه، که کاربر خودش بزنه بفهمه که اون ریجنه داره بیلد میشه و چون یه پروسس سنگینی هستش. اینا رو رعایت کن. بعد
> این قضیه دی سی آر ارور رو اینا رو براش یو آی بذار، مثل آلتیوم میتونی درستش کنی یا بهتر حتی یه چیزایی روی مثلا ترک ها و اینایی
> که رو هم افتاده و وایلیشن اتفاق افتاده بذار که قشنگ دیده بشه، مشخص بشه که اونجاها خطا وجود داره، با چشم بشه دیده شد.

On regions that cannot be picked, adding by right-click, and the rest (2026-11-18, brief 159; dictated — "کمر" is taken as
"کم‌ها", what is missing, "پی سی پی" as PCB, "اد وایاب" as "Add via", "هول" as a hole):

> ببین چیزایی که کمر رو اضافه بکن، در ضمن الان من روی این ریجنی که در حقیقت هستش من اصلا نمیتونم ادیتش کنم، اصلا معلوم
> نیست کجاست، روش دابل کلیک میکنم باید باز بشه، اصلا سلکت بشه وقتی روش کلیک میشه، در حالی که اصلا انگار قابل سلکت نیست این
> ریجن. این رو هم فانکشنالیتیش رو فول کامل بکن. در ضمن رایت کلیک میکنم، مثلا میخوام اد ریجن رو، چون ممکن ریجن های مختلف
> باشه دیگه، اد ریجن و اد وایاب و اینها رو داشته باشه، چیزایی که خب الزاما در اصلا شماتیک نیست، ولی در پی سی پی کاربر ممکنه
> بخواد اضافه کنه. اد هول رو داشته باشه، یکی میخواد هول اضافه کنه، چه شکلی باید این کار رو انجام بده؟

> متوقف هم نشو تا کار رو کامل تموم بکنیم.

On the sample board, its 3D view and its regions bar (2026-11-18, brief 160; dictated — "آتو ریبیلد" is Auto rebuild):

> ببین برای PCB این اه، برد نمونه، یعنی این سمپل اه، که لود میشه به صورت دیفالت همین هگزاپاده، خب قاعدتا باید یه شمایی از همه
> فیچرهایی که در پی سی بی هست، یا حالا در اون چیزی که لازم میشه درش پیاده سازی بشه به عنوان نمونه که بتونیم ببینیم. الان هم من
> میبینم که به نظر میاد این کار رو کرده باشه. حالا اگه چیزی از قلم افتاده هم پیاده سازی کن. در ضمن بخش رندر 3Dش رو اگرم میشه
> میتونی مثلا یه گزینه اه، به اصطلاح اه، برای مثلا مدل رندری متفاوت بده از نظر مدل رندری دیگه، شاید مثلا حالت ریالیستیک بتونی
> بذاری یا چیزی شبیه این. و توی قسمت 3D بوردش هم من نمیدونم چرا آتو ریبیلد داره. این چرا باید تو قسمت 3D بورد همچین چیزی وجود
> داشته باشه؟ این رو هم مشخص بود.

While it was being built (brief 161; "کرو" is taken as curved):

> در ضمن خود کات مربوط به بورد رو CNC رو هم به عنوان یه لیر بذار دیگه. اون کات نهایی میتونه کاربر تعریف بکنه شکلش، ممکنه اصلا
> گوشا کرو باشه، یه شکل خاصی بتونه بخواد باشه برده. این رو هم در نظر بگیر و همین دیگه.

And then (brief 162; "سولدر مست" is the solder mask, "دراوان" is taken as the drawing tools):

> در ضمن من هر لیر رو که انتخاب میکنم این سمت راست برای خودش سولدر مست کالر رو میاره و یه سری چیزا دراوان و فلان و اینا میاره.
> ببین هر لیر که انتخاب میشه تنظیمات مربوط به اون لیر باید سمت راست نشون داده بشه. این رو رعایت کن، مثل چیزی که در آلتیوم هم
> طراحی کردن دیگه. یعنی تو آلتیوم دیزاین هم این شکلی که هر لایه رو انتخاب میکنی، حالا تنظیم هر چیزی که از سمت راستش حالا مخصوص
> خودش هست نشون داده میشه. این باید درست بشه. لازم نیست هم تاپ کاپر هم باتم کاپر هم میدلا هم تاپ سیلک اینا هی با هم دیگه لیرش
> انتخاب بشن. هر لیر انتخاب میشه همون لیر انتخاب شده دیگه، حالا تنظیمات و کنترلرها و چیزای مربوط به اون لیر نشون داده میشه.
> حالا این رو رعایت کن.

On single layer mode and a layer's Properties (2026-11-18, brief 163; "سولر ماسک" is the solder mask, "خورده چیز" is taken as
the rest greyed):

> ببین وقتی که سینگل لیر انتخاب میشه دقت کن باید همون لایه نشون بده، یعنی تاپ مسک. حالا باقی خورده چیز میشن دیگه، مثل همون
> حالت انگار خاکستری و اینا میشن که قشنگ کاربر بتونه رو بفهمه الان اون سولر ماسک که الان روی تاپ کاپر روی چی هستش. در ضمن اه،
> مثلا من الان راحت نمیتونم ببینم که رنگ تاپ سیلک و اینا رو چه شکلی میتونم انتخاب بکنم. اگر روی هر کدوم از این اه، لیر را دابل
> کلیک شد، یه صفحه پراپرتیزش باز شه، رایت کلیک هم شد کانتکست منو داشته باشه که حالا هم پراپرتیز داشته باشه، حالا اگر چیز دیگه هم
> لازم بود بتونه انتخاب کنه، مثلا اینکه چشم داشته باشه بزنه، مثلا دیزیبل بشه نمایشش یا انیبل بشه. حالت دیفالت هم انیبل همشون.

On holes and a mechanical layer for drilling (2026-11-18, brief 164):

> در ضمن باید بشه سوراخ‌ها رو انتخاب کرد و حرکتشون داد و یه لیر مکانیکال هم باید بذاری دیگه. الان آوتلاین خب برش رو مشخص میکنه
> ولی مکانیکال مختص به اصطلاح سوراخکاریه. حالا هم وایاهاست، هم پینا، هم هولا، حالا هرچی که سوراخکاری و اینجور کاراست مثلا.

On net names and rule errors on the board (2026-11-18, brief 165; "دی سی آر" is DRC):

> میخوام توی پی سی بی وقتی که زوم میکنیم و اینها یه حدی بیشتر ریز اسم نت ها روی وایا ها روی پدا اینا نوشته بشه، در ضمن دی سی آر
> ارور که میاد یه سری باید علامت خطری اروری چیزی مثلا این شکلی بیاد روش، حالا به صورت مثلا میتونه سفید باشه که و فیل بکنه، یه
> پترنی باشه که اون پد یا وایا یا هر چیزی که هست رو فیل بکنه که کاربر راحت بتونه بفهمه دی سی آر ارور اونجا داری. این رو میخوام
> پیاده سازی بکنیم.

On the Schematic place as a whole and its right-click menus (2026-11-18, brief 166; "کمر" is taken as "کم‌ها", what is missing,
"هر" as a word the dictation added):

> ازت میخوام بخش شماتیک رو کامل چک بکنی، آنالیز بکنی، ببینی که چه فیچرها و امکاناتی لازمه برای اینکه بشه باهاش یک شماتیک
> پروژه از خیلی بیسیک تا خیلی پیشرفته رو بشه طراحی کرد. چیزای کمر رو اضافه کن. به علاوه اینکه توی رایت کلیک و اینا دقت بکن،
> باید مثلا گزینه اد چیزای مهم و اینا قاعدتا باشه و این چیزا میخوام درش خوب رعایت بشه. یه لیستی تهیه بکن حالا هر و بعد شروع
> بکن به اجرا و اصلاح بخش طراحی شماتیکمون.

On the chosen layer standing out (2026-11-18, brief 167; "تاپ سیل، بادم سیل" are the top and bottom silkscreen):

> ببین لیر بخش در حقیقت تاپ سیل، بادم سیل، نمیدونم ماسک، اینا رو وقتی انتخاب میکنم اون حالتی که لیرهای دیگه یکم کمرنگ میشن رو
> نداره. این رو درست بکن. عملا میخوام وقتی که یه لیر انتخاب میشه از تب پایین عملا اون خیلی خوب دیده بشه، باقی مثلا خیلی رنگشون
> کمرنگ تر به سمت طیف خاکستری بره که راحت بتونه چشم تشخیص بده، مثلا ترک ها و یا چیزایی که مربوط به اون لیر هست.

On the marking of components, regions, vias and the bottom side (2026-11-18, brief 168; "مارکاژ" is the marking, the silkscreen,
"چیز بیزن" is taken as "graphics"):

> ببین در MCP این نرم افزار دقت کن، به AI باید بگه آقا تو میتونی برای کامپوننت های شماتیک تو هر کدوم از این لیرها چیز بیزن بذاری،
> مخصوصا باید برای کامپوننت ها مثلا تاپسیل که هرچی از تعریفشه دیگه، این رو حتما دقت بکن، بذار که اون شکل قطعه و اینا روی مارکاژ و
> اینا قرار بگیره و خیلی حرفه‌ای و زیبا باشه. و نکته بعدی که هستش، توی این ریجن ها هم بهتره که نوشته بشه که مثلا اگر نت خاصی داره
> نوشته بشه که اون نت مثلا GNDه، حالا به یه شکلی که خیلی هم شلوغ بلوغ نکنه. و یه مورد دیگه هم که هستش اینه که چک کن وایاها مثلا
> برای ریجن اگر هستن گراندن به ریجن وصل بشن دیگه، یه فاصله نیافته. این رو باید دقت بکنید، با استانداردی که وایا گذاری میکنن برای
> ریجن ها اتصال اتفاق بیافته. همینطور یه قابلیتی بذار که بشه کامپوننت ها رو پشت پی سی بی هم چید، یعنی این قابلیت هم باید باشه. و
> علاوه اینکه برای همین کامپوننت هایی که الان تو پروژه سمپل هست و قاعدتا بحث مارکاژ رو کامل کردن لیرهای مختلف کامپوننت های تعریف
> شده برای شماتیک پی سی بی رو اعمال بکن. و همینطور بعدش برای کامپوننت های استانداردی که طراحی کردیم چک بکن که بحث مارکاژ ایناشون
> کامل باشه، به عنوان که به عنوان لایبرری استاندارد مثل خازن مقاومت‌های اینا قرار دادیم.

On the navigator, a callout in 3D and All layers (2026-11-18, brief 169; "نپس ها" is the Nets tab, "سبودی" 3D, "به زار" is taken as
"بذار", put):

> میخوام توی بخش PCB رندر سبودی عملا در منوی سمت چپ وقتی توی نپس ها یا کامپوننتس ها یا هر چیزی انتخاب میکنم یکی از این ساختارها
> رو، مثلا یه لیر خاص رو، حالا دیفالت هم باید باشه که دوباره روی اون لیر میزنید دیگه اون لیر سلکت نباشه دیگه، یا مثلا برای کامپوننت
> هم همینطور دوباره کلیک میکنید یه کامپوننت سلکت نباشه. میخوام که اه، یه دونه خط بیاد بالا، مثل این چیزا دیدین فیلم های مثلا نشون
> میده یه خط از روی شهره میاد بالا یه چیزی بغلش مینویسه و اینا، یه خط بیاد بالا بغلش بنویسه اون کامپوننت اسمش و یه چیزای خیلی مشخص
> و مرتبی رو بذاره، مثلا یه کد داره یه دکمه مانند باشه بغلش که لینک به کده بشه و کاربر راحت بتونه روش کار بکنه، یعنی اه، ببینه در
> حقیقت که اون کامپوننت چیز مشخص خیلی محدود داشته باشه. اگر روش دابل کلیک کرد روی کامپوننت ها توی 3D هم سمت راست اون دیتیل و اینا
> باز بشه. فرضاً توی لیرها در طراحی PCB خب الان هر لیر رو که انتخاب میکنیم اون هایلایت میشه و مشخصه. این درسته. یه گزینه آخری به
> زار به عنوان آل، حالا که میزنه دیگه هیچ چیزی مات نشه، همه با رنگ استاندارد خودشون همه لیرها نشون داده بشه.

On MCP for schematics and boards (2026-11-18, brief 170; "رود کردن" is taken as routing, wiring; "PCP" is PCB):

> میخوام بررسی بکنی ببینی که MCP اپلیکیشن برای AI ایجنت ها برای در حقیقت رسم شماتیک اد کردن کامپوننت ها، آپدیتشون، ادیتشون،
> دلیتشون در حقیقت تو لایبرری اون پروژکت و رود کردن در شماتیک و بعد در PCP پلیسمنتشون، DRC ارورا رو دیدن، بحثای اد کردن انواع
> المنت ها، اینا همه فول ساپورت بشه. حتما اینو چک کن، اگه چیزی جا افتاده اضافه کن، اگه ابزاری هنوز نیست اضافه بکن، به خاطر اینکه
> میخوام فول فانکشنالیتی رو این بخش طراحی پی سی بی مون و شماتیکمون داشته باشه برای AI ایجنت ها.

On the callout (2026-11-19, brief 171; "پی سی" is taken as PCB):

> توی طراحی پی سی وقتی یه کامپوننتی انتخاب می‌کنیم اون باکس بالاش باز میشه، اگه خارج از باکس کلیک کردیم باید اتومات باکس بسته
> بشه دیگه، همینطوری باز نمونه.

On the callout again (2026-11-19, brief 172; "ضرب در" is the × sign):

> ببین وقتی این باز دیتیل رو میزنم اتومات باید بسته اصلا بشه اون باکسه، اصلا اون باکسه باید یه ضرب درم به نظرم داشته باشه، کاربر
> روش بزنه ببنده. به علاوه این که اصلا روی اون منوی سمت راست هم که کلیک میشه اون باکسی که بالای آیتمایی که کلیک میشه رو پی سی بی
> نشون میده باز میشه، اون باید بسته بشه اونجا.

On seeing a part on the schematic (2026-11-19, brief 173; "سی این شماتیک" is "See in schematic"):

> توی این منوی دیتیلز مربوط به PCB کامپوننت ها دابل کلیک میکنیم میاره، همونجا در حقیقت زیر همون تو خود اوورویو بالای پوزیشن
> لاک، ببین پایین پوزیشن لاک توی سورس فوتپرینت تو اینا گذاشتی، بالای پوزیشن لاک یه گزینه بذار که مثلا سی این شماتیک، خب که
> بزنه روش بره تو اون شماتیک در حقیقت نشونش بده. میتونه یه حالت انیمیشنی هم داشته باشه که دورش یه هایلایتی چیزی بشه که کاربر
> راحت بفهمه کدوم قطعه از اون شماتیک.

On the Build place, the making and the printer (2026-11-19, brief 174; dictated — "رزوز" is "رزوه", thread, "قلاویز" a tap,
"هویه" a soldering iron, "نوزه" is taken as "here", "طرفین" as "the person's", "پی سی بیس" as PC-based):

> میخوام که حالا روی بخش طراحی و ساخت کار بکنیم، در حقیقت بخش ساخت بیلد کار بکنیم و این اولا یو آیش رو باید اصلاح بکنی، درست بکنی، مرتب بکنی. چیزایی که در حقیقت ترتیب و منطقی کنی. اول یه سری چیزا باید خریداری بشه قاعدتا، بعد یه سری چیزا باید طراحی به اصطلاح تولید بشه، 3D پرینت، فرز CNC، تراش، رزوز، قلاویز، هرچی. بعد یه سری بورد باید سفارش داده بشه، مونتاژ بشن، پی سی بی زده بشه، مونتاژ بشن، تست بشن، پروگرام بشن. بعد اسمبلی داره که باید همه اینا کنار هم دیگه قرار بگیرن، مراحل اسمبلی و اینا رو بتونه در خودش جا بده. و یه مرحله آخرم که دیگه اپلیکیشن ها و تولزاییه که به این بحث میشن. ممکنه نرم افزار سرور سایت بخواد، ممکنه پی سی بیس باشه، نرم افزار پی سی بیسی داشته باشه، ممکنه نرم افزار برای گوشی ها و اینا داشته باشه. اینها باید مشخص باشه، حالا اگه داشته باشه مثلا بیاد به صورتی هایراکی مانندم زیرش مشخص باشه که سری میزنه بتونه اون اپا رو ببینه یا بیلد کنه یا دیپلوی کنه. این میخوام این ساختار طراحی بشه و قسمت ساختش هم خیلی مهمه که ما در حقیقت توی تولید 3D پرینتر داریم، در لیزر داریم، CNC داریم. اینا باید با جزئیات و دقیق و اینا مشخص باشه. یعنی مثلا فرض کن توی 3D پرینتینگ قلاویز که نمیشه زد توی اون قطعه رو، که یه سری مهره هاییه که رزوه داره با هویه گرم میکنن توش. این چیزا باید در حقیقت گایدلاین های کلیش و اینها در MCP داکیومنتیشن ما باشه و به AI ایجنت بگو حواست باشه موقع طراحی قطعه مثلا با 3D پرینتر اینا رو باید رعایت بکنی. حالا بر اساس ابزارا چیزایی که استاندارد تو بازار رو اینا میتونه پیدا بکنه و در نهایت هم حتی قسمت پرینتر میخوام کار اسلایسینگ و کانفیگ و کالیبر کردن و اینها رو همه رو در نهایت داشته باشه. حالا تو این مرحله فعلا یو آی رو درست کن، بعد میتونی یه ساب پروسسی بعدا درست کنی وقتی که یو آیش تکمیل شد که روی پرینتر کار کنه، اسلایسر داشته باشه، درایور پرینترها رو بتونه نصب کنه. مستقیم دقیقاً میخوام از این نوزه مستقیم مثلا یه دکمه بزنه ارسال بشه برای پرینتر و پرینت بکنه. و حتی بحث خود پرینترها اون وقت باید کانفیگ داشته باشن تو نرم افزار که مثلا این کانفیگ مثلا کاربر حالا یه سری کانفیگ کلی میکنه، یک بخش کالیبراسیون باید داشته باشه. مثلا فرضاً یه شابلونی بده بهش آقا پرینت بکنه، بعد با کولیس اندازه بگیره بگه آقا مثلا این سوراخ 4 میلیمتر رو اینقدر میزنه، 8 میلیمتر رو اینقدر میزنه، 10 میلیمتر اینا با این متریال. هرچند خود AI باید بر اساس هوشی که داره و اطلاعات و دیتایی که تو اینترنت هست یک کالیبریشن اولیه رو با انجام بده بر اساس حالا پرینتر طرفین. این قابلیت رو باید داشته باشه. حالا تو MCP و داکیومنتیشن یا MCP برای AI ایجنت فراهم می‌کنی، اینا همه باید لحاظ بشه. اینا رو می‌خوام کلا در نظر بگیری و کارو شروع بکنی.

On the Robot place: fluid, and editing through the hierarchy (2026-11-19, brief 175; "سالید" is the solid / 3D design, "هایراکی" hierarchy,
"کانتکست منو" the context menu):

> میخوام طراحی بخش ربات، یعنی همون قسمت سالید، دیزاین و اسمبلی و طراحی پارت ها و اینها، خیلی به اصطلاح اپتیمایز و سریع و بدون لگ
> باشه. مثلا توی موو کردن این پارت ها میخوام همه چی خیلی اسموت انجام بشه، چیزایی که میتونه بک‌گراند پروسس بشه، بک‌گراند پروسس بشه،
> مولتی ترد میتونه بشه، مولتی ترد بشه، چیزایی که تو جی پی یو میتونه پروسس بشه، تو جی پی یو پروسس بشه. ما هم همینا رو رعایت بکنیم و در
> ضمن میخوام این قابلیت هم وجود داشته باشه که مثلا روی یه آیتم، یکی از این پارت ها مثلا کلیک میکنی، حالا اگر اسمبلی بعد پارت بچه به
> صورت خیلی هایراکی فشرده تو همون کانتکست منو باشه که کاربر بتونه رو هر کدومش کلیک میکنه همون رو در حقیقت بره تو ادیتش و ادیتش هم که
> بره یه دونه تب، یه ویندو جدید باز بکنه که توش اون ادیتور اون اسمبلی یا اون پارت قرار بگیره. همچنین وقتی دابل کلیک میکنه توی این
> منوی سمت راست که باز میشه هم به هر حال هایراکی قطعه باشه و همینطور دکمه برای ادیت خودش و ادیت کلی حالا هر کدوم از اون پارت ها یا
> همون اجزای هایراکیش دیگه.
On the net under the pointer (2026-11-19, brief 176; "تمپوری" is temporary):

> در طراحی PCB وقتی موس میره مثلا روی ترک، میخوام که اون ترکه یه جوره انگار هایلایت باشه نسبت به ترک های دیگه. حالا منظورم از
> اون ترک یعنی هر نتیه که مربوط بهشه، تمپوریه دیگه، یعنی میره تا موس روی اون نت، مثلا فرض کن رو گرانده هرچی ترک گرانده مثلا
> هایلایتی باشه. حالا مثلا میتونه به معنی این باشه که باقی لیرها و باقی پدا مثلا، حالا حداقل باقی لیرها نه، باقی پدا مثلا گری
> بشن، اینطوری مثلا دید به هر باید دیده بشه دیگه این مسیر دیگه. حالا حتی مولتی لیر هست، خب هرچی مثلا فرضاً موس رفته روی
> گراند، هرچی گرانده مثلا هایلایتی دیده میشه.

On brief 176 as it first was (2026-11-19, brief 177; "دورزنی" is taken as a slip of the dictation):

> در حال حاضر موضوع که میبرم روی ترکام، مثلا توی تاپ کاپر، اصلا هایلایت نمیشه، دورزنی قابل تشخیص نیست ترکای مربوط به همون نتی که
> روشم. علاوه اینکه دقت بکن این قابلیت فقط در حالت تاپ کاپر رو یعنی کلا تو کاپر لیرها باید باشه، خب، و در آل توی سیلکا و سولر
> مسکا و اینا نباید باشه.

Asked whether to start the printer phase with the machines' profiles and their calibration (2026-11-19, brief 174):

> بله، شروع کن

On tracks over a component (2026-11-19, brief 178):

> ترک هایی که روشون یه کامپوننت هست، موس که روش میره تغییر وضعیت به حالتی که بشه مثلا سلکتشون کرد یا مووشون کرد نمیدن، ولی خب
> باقی جاها که روشون کامپوننت نیست این قضیه درست کار میکنه. این رو میخوام درست بکنیم تو بخش طراحی پی سی بی.

On a chip of many pins in a bundle, and the footprint in the Details (2026-11-19, brief 179; dictated — "خدچین" is a dashed line,
"دیتیل" the Details, "دراوینگ PCB" the drawing of the PCB):

> ببین، برای بخش شماتیک دقت کن. بعضی کامپوننت ها ممکنه خیلی زیاد پین داشته باشن و اینا، مثلا 100 تا 200 تا 500 تا داشته باشن و لازم میشه تو
> چند تا کامپوننت که مثلا بخش های مختلفش مثل مموری و چیزهای مختلف جدا شده است قرار بگیرن. چنین چیزی رو میخوام قابلیتش رو بذاری که آلتیوم
> داره، ولی بهتر از آلتیوم میخوام طراحیش بکنی این شکلی که خود این کامپوننت هایی که هست ممکنه مثلا یه دونه در حقیقت یه قطعه دو تا سه تا هر چند
> تا کامپوننت باشه، اینها توی یه دونه باندل قرار بگیرن که خب هر کدوم از این پینا و اینا بهش نت و خط و هر چی میشه وصل کرد. ولی در حقیقت این
> باندل دور اون قطعات رو بگیره. حالا میتونه یه خدچین باشه با یه بک‌گراند خیلی ترانسپرنت کمی که توش نوشته شده باشه که مثلا این قطعه هستش و
> اینا، که کاربر نگاه میکنه سریع متوجه بشه که آقا این یه باندلی از هست ولی یه قطعه است. ولی تو چند تا ساب کامپوننت جدا در حقیقت قرار گرفته. یه
> قطعه است با یه فوتپرینت، برای ساب کامپوننت های چند تا ساب کامپوننت. ضمن در بخش مربوط به دیتیل کامپوننت تو شماتیک، توی این قسمت در حقیقت 3D
> گزینه‌ای یه دونه دکمه مربعی بذار که سویچ بکنه مثلا به حالت PCB مود که اون دراوینگ PCB رو در حقیقت نشون بده.

On a central Settings place (2026-11-19, brief 180; dictated — "شماتیکس پی سی پی" is Schematic, PCB, "قرار بگه" is taken as "قرار بگیره", placed):

> یک بخش ستینگز مرکزی میخوام طراحی بشه برای این اپ که توش هم مثلا برای بخش شماتیک ستینگزاش باشه، یعنی سمت چپ انتخاب بشه مثلا شماتیکس پی سی پی ربات به همون ترتیبی هم که توی صفحه هست و هر کدوم هم ستینگ های گلوبال و کلیش اونجا بتونه انتخاب بشه و تنظیم بشه. بعد بخش یه خط افقی داشته باشه، این بخش کناری پایینش حالا یه چیزایی که مربوط به این تبا نیست ولی استفاده میکنه ستینگاش قرار بگه، مثلا مثل 3D پرینتر چون قراره به 3D پرینتر ستاپ بکنه و اینا، مثلا کانفیگای 3D پرینتر، یعنی ممکنه طرف یه دونه 3D پرینتر داشته باشه، ممکنه چند تا 3D پرینتر داشته باشه و هر 3D پرینتر هم کانفیگ های خودش رو داشته باشه. البته کار تو الان نیستش که اون قسمت 3D پرینتر رو وارد کنید، بلکه باید در نظرش بگیرید و حالا وقتی که قسمت 3D پرینتر رو اینها اضافه شد که مستقیم بتونه دستور پرینت بده، خب اونجا چیز میشه و باقی چیزا، یعنی هر چیزی که عملا احتیاج داره به این وصل میشه و کنترل انجام میده تو اون بخش settings میتونه قرار بگیره. دقیقا settings های گلوبالی هستن که برای نرم افزار کاربر ست میکنه، حالا بعدها هم که امکان ساخت یوزر و ساینین و اینا گذاشتم، اینا توی سرورهای خودمون ذخیره میشه و بازیابی میشه. ولی خب خود هر پراجکتی هم میتونه ستینگ ها رو برای خودش داشته باشه و اوورراید شده باشه هر چیزی، ولی ستینگ های کلی اینجا قرار تنظیم بشه و برای ستینگز بغل همین گزینه لایت مود دارک مود میتونی یه دونه آیکون برای ستینگز بذاری که میزنه اون ستینگز کلی صفحهش باز بشه. خیلی مهمه این ستینگز اگر جایش هم میتونه کمک بکنه گرافیکال باشه که کاربر بدونه چی رو داره تنظیم میکنه، اون جایی که لازمه باشه.

On the board of a PCB in the robot (2026-11-19, brief 181; dictated — "پراجکت بورس" is "Project boards", "بر هم" is taken as "with each other"):

> PCB که برای اون برد طراحی میشه، خب به صورت یه دونه ماژول عملا وارد بخش همون هایراکی الکتریکال میشه دیگه. خب هر کدومش باید یه
> ماژول باشه، نه اینکه یه پارت اضافه میکنیم به صورت یه پارت قرار بگیره، چون قرار نیست تو قسمت مکانیکال اون رو بشه ادیت کرد یا کاری
> انجام داد. اون دابل کلیک میکنه، اگه ادیت بخواد میره تو صفحه تنظیمات پی سی بی اون پروژه. و دقت بکن، همونطور که ما شماتیک رو ممکنه
> چندین تا در حقیقت شماتیک داشته باشیم، هر کدومش پیجای متفاوتی داشته باشه، پی سی بی هم ممکنه چندین تا ما فایل پی سی بی داشته باشیم
> دیگه. این هم باید خیلی مرتب و دقیق یو آی شو ساختارش اینها وجود داشته که الان هست، یعنی پراجکت بورس رو که میزنی میاد. بعد مورد بعدی
> که خیلی مهمه، میخوام وقتی این پی سی بی خب آپدیت میشه، اینا اتومات توی بخش دیزاین سالید ربات اون ماژول آپدیت بشه دیگه. این رو هم
> رعایت بکن. البته خب به صورت یه بک‌گراند پروسسی هم اجرا بشه که نرم افزار رو اصلا کند نکنه این آپدیت و اینا. مثلا وقتی داریم پی سی بی
> رو تغییر میدیم، موو میکنیم، هی که نباید اون اجرا بشه و هی بیلد بکنه اونجا بره بذاره، که موقعی که مثلا تموم شد کار از پی سی بی میریم
> تو حالت ربات و اینها، اون موقع میتونه بیلد رو انجام بده یا سیو رو اگر زدیم بیلد رو انجام بده. این خیلی اپتیمایزتر و بهتره که برد پی
> سی بی دیزاین میکنیم اینجا با اون بر هم به اصطلاح سینک باشه.

On the hierarchy in a part's details on the schematic, and the PCB as its first action (2026-11-19, brief 182; "سی این مثلا پی سی بی"
is "See in PCB", "اد تو پی سی بی" "Add to PCB"):

> برای بخش شماتیک نیازی به چنین بخش هایراکی نیستش. این رو وردار برای دیتیل مربوط به کامپوننت شماتیک وقتی دابل کلیک میشه و فقط اون زیر اون سه
> تا دکمه، سه تا چیزی که مثلا مس و سایز و اینا رو میذاره پایینش یه مثلا اکشنایی هست دیگه. اکشن اولو بذار سی این مثلا پی سی بی، خب یا اگر در پی سی
> بی اد نیست مثلا اد تو پی سی بی، این گزینه اینجا میخوام باش.

And while it was being built (brief 182; "سبودی" is 3D):

> فقط دقت کن، مثلا کامپوننت هایی توی شماتیک ممکنه باشن که توی بخش پی سی بی هن. یه سری کامپوننت ها ممکنه در بخش مثلا اکچویتورا و اینجور چیزایی
> باشن که توی اه، بخش موشن در حقیقت قرار میگیرن. اون موشن و اکچویتورا در حقیقت مثل موتور و اینجور چیزا، اینا خب قاعدتا باید وصل به، باید در همون
> دیتیل مثلا لینکی که بهشون میشه دیگه تو پی سی بی نیست دیگه، توی بخش همین اه، طراحی ربات و شکل سبودی و اینا هستش که باید اه، نشون داده بشه. یعنی
> ما تو شماتیکمون دو بخش خواهیم داشت، یکی یه سریان که خب مربوط میشن به طراحی پی سی بی و پی سی بی شدن و اینها، یه سریا اکچویتور که وصل میشن تو همون
> دسته موشن قرار میگیرن.

Asked which slicer core to download and connect (2026-11-19, brief 183):

> PrusaSlicer

While it was being built (brief 183; dictated — "برشا" is the slicing):

> ببین دقت کن، تو نباید به عنوان AI بری برشا رو انجام بدی، یا اون نرم افزار رو، چیزی بهترین نرم افزاری که اسلایسر هستن و اینها باید
> استفاده بکنی، اوپن سورسن و استانداردن و اونها رو در برنامه قاعدتا بذاری دیگه که اسلایس رو انجام بدن. تو به عنوان AI فقط میتونی یه
> چک کنی ببینی داره کار رو درست انجام میده یا نه، و عملا قرار AI ایجنت های بقیه وقتی به این نرم افزار وصل میشن با این قابلیت اسلایسر و
> همه این چیزهایی که مربوط به 3D پرینتر هست کار بکنن که بتونه فایل خروجی رو بسازه و بده به عنوان به پرینتر.
On the PCB's locks (2026-11-19, brief 184; "تفاوت" is taken as a slip of the dictation, "سعی بفهمی" as "سریع بفهمه"):

> در بخش PCB این دکمه لاک عمومی، خب این میتونه مثلا حالت عادیش غیر لاک باشه، باید هم اینطوری باشه که تفاوت کامپوننت ها رو جابجا
> کنه. اما نکته‌ای که وجود داره اینه که خود کامپوننت هم و قابلیت لاک شدن داشته باشه. چه شکلی؟ مثلا میتونه رایت کلیک بکنه توی اون
> کانتکست منوه لاک بیاره، آن لاک بیاره که به صورت مثلا یک گزینه انگار سویچ باتنی هم باشه که لاک و آن لاک رو مثلا با آیکونه مختلف
> و اینا نشون بده، بزنه روش مثلا ببره تو اون مود. بعدم که حالت لاک میشه روی توی تصویر یه مثلا یه قفل کوچیکی کنار اون کامپوننت
> توی پی سی بی نشون بده که کاربر سعی بفهمی که لاکه دیگه.

On every kind of printer (2026-11-19, brief 185; dictated):

> ببین دقت کن که مسئله اینه که هر نوع پرینتری رو باید ساپورت بکنه. ماکسیموم اینه که میره و مثلا لایبرریش رو یا هر چیزی که هست رو چیزی که
> لازمه رو میگیره، نصب میکنه و بعد نرم افزار با هر پرینتری، پرینتر سه‌بعدی باید بتونه کار بکنه. این فلکسیبیلیتی باید داشته باشه. نه
> باید بپرسید من این چیه یا چی نیستش. با همشون باید بتونه کار بکنه دیگه. عمل اینه که ما یه طراحی داریم، قطعه داریم، یه سیستم اسلایسر و
> اینا لازمه، یه درایور لازمه و پرینتر که این درایور رو میره نصب میکنه، اسلایسر هم که یه چیز یونیورسال باید باشه و با هر پرینتری کار
> کنه.

Asked whether the next step should be built — finding printers and their profiles by themselves — and then whether Bambu Lab and
PrusaLink should be supported in the search and the hand-over (2026-11-19, brief 185; the same answer both times):

> بله، ادامه بده

Asked whether OrcaSlicer should be added as a second slicer core, so that Bambu Lab printers get their own profiles
(2026-11-19, brief 185):

> بله، اضافه کن

On a part shown from elsewhere: selected in the robot, called out there, ringed on the PCB (2026-11-19, brief 186; "سی این در ربات" is
"See it in the robot", "دیتیله" the Details):

> ببین در بخش شماتیک رو اون دیتیله اونجایی که میزنیم میره مثلا تو پی سی بی یا سی این در ربات تو 3D نشونش میده. این باید اگر میره تو
> حالت مثلا 3D اون آیتم باید سلکت بشه که کاربر بفهمه. بعد برای سلکت آیتم توی آیتمایی که در حقیقت همین الکتریکال کامپوننت هستن دیگه،
> مثل موتورا و اینا یه چیز بذار که مثل هم حالت پی سی بی که یه خط میاد بالا سمت راستش یه باکسی باز میشه یه چیزایی رو نوشته و اینا یا
> لینک میده به مثلا صفحه شماتیکش. این رو بذار یا مثلا به هر دکمه میزنید دیتیل نشون میده دیگه. در حقیقت اینم هستش. میخوام این رو
> داشته باشه اینا اختصاصا که مشخص بکنه و همینطور وقتی هم که این پی سی بی رو مثلا میزنه بعد یه حالت انیمیشن مثلا هایلایت شدنی باشه
> دور اون کامپوننت رو بفهمه کدوم کامپوننت تو پی سی بی، یعنی راحت تر بفهمه.
On area select (2026-11-19, brief 187; "اریا" is area, "خدچین" is "خط‌چین", dashed):

> در اون نوار ابزار بالا توی حالت طراحی PCB دو بعدی گزینه سلکت رو بذار. الان این سلکت، خب سلکته، منظورم سلکت با مثلا اریاس، خب که
> تو اون حالت دیگه موس یه جای کلیک کرد باعث نشه که مثلا صفحه جابجا بشه یا کلیک سمت چپ دیگه یا مثلا کامپوننت ها جابجا بشن یه ترک
> ها، بلکه امکانی رو داشته باشه که از این دیدی مثل ویندوز فایل ها رو میتونی مثلا درگ کنی، یه باکس خدچین میکشه بعد سلکت میکنی
> چیزی که داخلش رو سلکت بکنه. دقت کن دو مدل فانکشنالیتی هم بذار. سلکت از مثلا راست به چپ اینطوری باشه که هر کامپوننتی که کامل
> داخلشه از جمله ترک ها و کامپوننت ها و وایه ها رو بگیره، هرچی تو اون لیر هست دیگه منظورمه یا حضور داره، ولی کامل هست. ولی
> سلکتال چپ به راست هر جا که اشتراکی داشت با اون اریایی که سلکت شده رو سلکت بکنه، یعنی هر ترکی یا کامپوننتی که اشتراک داشت رو
> سلکت کنه تو اون لیر.

Asked which direction is which — Altium, AutoCAD and the app's schematic take left to right as "wholly inside" — the owner
answered "Altium's way".

On the padlock of a locked component (2026-11-19, brief 188):

> دقت کنین قفل برای کامپوننت ها هست دیگه، نه برای ترک ها. و دقت کن این آیکون قفل لازم نیست با زوم بزرگ و کوچیک بشه، یه چیز مثلا
> مینیمالی کنار چیز باشه، همین کامپوننت باشه که نشون بده قفله. بک‌گراندش هم نمیخواد اصلا سفید و اینجور چیزا باشه که زیاد شلوغ بکنه.
> یه چیز مینیمال طراحی بکن براش که قفل بودن رو نشون بده و همین.

On the circuit board in the robot (2026-11-19, brief 189; dictated — "سالید" is the solid, 3D design, "یک پارچه" one piece; sent with a
picture of the outline under Electronics):

> یه بخش طراحی سالید سه‌بعدی، یعنی همون قسمتی که ربات و مونتاژ اینا هستش. ببین پی سی بی رو من گفتم باید به عنوان یک کامپوننت بیاد
> زیر الکترونیکس قرار بگیره. حالا هر تعداد پی سی بی بود، 2 تا 3 تا اینا، ولی پی سی بی باشه، آیکون پی سی بی داشته باشه روش، مثلا
> دابل کلیک هم میشه بره توی صفحه طراحی مربوط به هم پی سی بی و اینها، توی شکل سه‌بعدی که روش کلیک میشه یه باکس توضیحی بالاش باز
> بشه که لینک به شماتیک و لینک به قسمت پی سی بیش بده. یه همچین چیزی میخوام در حقیقت پیاده بکنیم، نه اینکه هر کدوم از کامپوننت های
> پی سی بی قابل سلکت و دلیت و اینا باشه تو اینجا، نه. از تو قسمت اسمبلی ربات این کار فقط باعث شروع شدن این هایراکی سمت چپمون میشه.
> پی سی بی میشه یک کامپوننت، عملا یک کامپوننت یک پارچه.

On a cube to turn the view (2026-11-19, brief 190; dictated, sent with a picture of the Robot place's right-click menu of the view —
"سایت" is taken as "side", "شبه مانند" as "cube-like", "درا شده" as "drawn"):

> در بخش طراحی ربات سه‌بعدی باید قابلیت این رو داشته باشی که مثلا سایت های مختلف، مثل چیزی که تو سالید ورک هست که سایت های مختلف رو
> نشون میده، میتونه مثلا موو بکنه استاندارد دیگه، وجه های مکعب و گوشه هاش. میخوام یه چیز مثل اون درست بکنی که وقتی رایت کلیک کاربر
> میکنه بتونه روی یه یو آی، یعنی اون رو انگار ببینه، بتونه روتیت کنه. البته شاید حتی بهتر از اون، یعنی مثلا میتونی مثل سالید ورک وقتی
> کنترل رو میگیره و چیزی سلکت نیست، اون شکل شبه مانند رو نشون میده که از زوایای مختلف رو بهش مثلا به صورت پرسپکتیوی، آیکونی، درا شده،
> کشیده شده نشون بده که روش کلیک میکنه بچرخه بره، چیزی که تو سالید ورک و اینا هستش.

On Undo and Redo (2026-11-19, brief 191; "آندوریدو" is "Undo / Redo"):

> دقت کن که اون آندوریدو برای هر بخش این اپ مختص خودشه دیگه قاعدتا دیگه، یعنی مثلا اگر تو صفحه رباتی بخش طراحی سه‌بعدی آندوریدو
> خودشو داره، اگر توی یه طراحی یه دونه از اون کامپوننت‌های سه‌بعدی یا شماتیک هرچی هستیم آندوریدو خودشو داره، اگر تو بخش طراحی پی
> سی بیم آندوریدو داره، توی بخش کد همینطور، هر کی برای خودش داره. این تفکیک بندی و مجزا بودن باید حفظ بشه، دقت کن. و علاوه اینکه تو
> اون صفحه‌ای که فوکس هست کنترل Z و کنترل وای باید آندو و ریدو شورت کیا رو داشته باشه همه جا.

On where the view cube is (2026-11-19, brief 192; "کیوب" is the cube):

> این مکعب برای روتیت کردن تو رایت کلیک نمیخواد باشه، وقتی کنترل رو کاربر میگیره باید نشون بده. در ضمن میتونی بغل همون قسمته که
> پرسپکتیو ایزومتریک هستم این گزینه رو بذاری که بزنه دراپ داون باز میشه، مثلا این کیوب باشه مثلا.

On the icons of the robot's hardware (2026-11-19, brief 193; sent with a picture of Electronics opened in the outline):

> میخوام که این کامپوننت ها، یعنی بخش هایی که توی به هر حال بخش شماتیک و اینا هستن، ولی خب پی سی بی هم ندارم و اینجا خب قاعدتا
> باید کامپوننت مجزا باشن که میشه سروا، موتورا، همه این داستانا. اینا رو میخوام براشون آیکون اختصاص بدی. حالا مثلا میتونه بر
> اساس اینکه مثلا موتور و اینا اتومات اختصاص پیدا کنه، میتونه توسط اون AI ایجنت هم برای این مثلا کامپوننت خاص مثلا اختصاصی
> بشه. اینطوری راحت تره کلا مدیریتش. یعنی راحت‌تر کاربر میتونه ببینه اصلا چی هستش، باتری ها مشخص باشه، کامراها مثلا، سروها.

While it was being built (brief 194; sent with a picture of Electronics › Body › Electronics in the outline):

> در ضمن تو بخش الکترونیکس هی نوشتن بادی و الکترونیکس زیرش بی‌معنیه، چون چیز دیگه نداریم دیگه. الکترونیکس ها زیرش دیگه همون
> باتری و کنترلر و کامرا و اینا قرار میده، مگر اینکه اون هم بخواد گروه بندی بشه. یعنی مثلا خب اینا دیگه میشه تنظیمات ادوانس
> دیگه. ممکنه که اون شماتیکی هر چیزی به یک گروپی تخصص داشته باشه که خب میره توی اون قسمت گروپ مربوط به خودش که آیکون اینا داره،
> اگرم نه همینطوری خب زیرش هست دیگه، آیکون اختصاصشون هم هر کدوم دارن. برای باقی بخشا مثلا مثل کاور هم باید این رو در نظر
> بگیریم. مثلا کاورز لازم نیست زیرش بادی باشه، این معنی یعنی چی که بادی بعد دوباره یه باری کلیک کنه. زیر کاورز مثلا همون مثلا
> تاپ کاور یا هر کاورهای دیگه ای که از ساب اسمبلی و اینا هستن قرار میگیرن دیگه، اونا هم اپونی اسمبلی هم. یا مثلا در مثلا در
> بخش موشن خوبه ساختار و اینا، هی دیگه بادی و اینا توش مطرح نشد.

On how fast the view cube comes (2026-11-19, brief 195):

> وقتی کنترل رو میگیرم یکم کند این باکس نشون داده میشه. انیمیشن رو هیچی نمیخواد، میخوام فقط سریع باکسه نشون داده بشه که بشه سریع
> کار کرد دیگه، سریع ویو ها رو جابجا کرد و دید. اپتیمایز و با ظاهر خیلی حرفه‌ای میخوام باشه اون باکس.

On what the Schematic place lacks, for agents above all (2026-11-19, brief 196; "DRC" is taken as the schematic's rule check, ERC):

> به نظر خودت به عنوان یک هوش مصنوعی برتر یا یک هوش طبیعی برتر، قسمت شماتیک، طراحی شماتیک ما چه چیزی کم داره که روش کار بکنیم، اضافه
> بکنیم، هم از دید کاربر انسانی و هم از دید MCP که AI ایجنت بتونه اون کارا رو انجام بده. اون بخش AI ایجنتش هم تازه خیلی مهمتر است، اون بخش
> ابزار انسانیشه و خیلی مهمه که دیزاین همینطور مینیمال و ساده بمونه. نمیخوام یهو صفحه پر از کنترلرها و دکمه‌ها بشه، پیچیده بشه برای کاربر. ولی
> خب میخوام فول فانکشن باشه، مخصوصا اینکه برای MCP این قابلیت کاملا وجود داشته باشه که هم بچینه، بعد بتونه ارنج بکنه، بتونه DRC ارورا رو
> بگیره، بتونه روت بکنه یا مثلا این نرم افزار باش روت کنه، بعد چیزایی که الگوریتمیکه و اینها داخل خود نرم افزار اجرا میشه. ولی AI ایجنت بعد
> بتونه بهش وصل بشه، ساجستشن بده یا هر چیزی، تعاملی باید بینشون شکل بگیره که هر نوع بردی رو عملا بشه باهاش ساخت.

Then, "Yes, start A", and while it was being built:

> در ضمن دقت کن فیچرها، مخصوصا اون فیچرهایی که اکستراست مثل بازبینی الکترونیکی و اینا باید خیلی ساختار کدنویسی تمیز و ماژولار رو قابل
> اکستندی داشته باشن دیگه، چون ممکنه ما بعداً چیزهای دیگه رو هم بخوایم اضافه بکنیم. نباید مثلا یه عالم کلاس‌های خیلی طولانی کدنویسی باشه، نه،
> باید خیلی ماژولار تمیز با ساختارها و اینترفیس‌های کودی خیلی ترتمیز نوشته بشه که عملاً قابل اکستند کردن تا هر حدی باشه. هر کدوم از این
> فیچرها که اضافه شده، هر فیچری که هست همین الانم و هر فیچری که اضافه میشه و اصلا فیچرهای اکسترا که ممکنه حتی بعداً هم بیشتر و بیشتر بشه.

Then, the same day:

> Start B

On the Motion place and grabbing the robot (2026-11-19, briefs 197, 198; sent with a picture of the Motion place):

> بخش موشن رو میخوام که بهتر بکنی، مثلا دیزاین تایملاین پایینش رو خیلی مدرن و حرفه‌ای و هم ساده فهم هم زیبا انجام بدی که الان فلو هم تایملاین و
> اینها این ساختار خیلی بهتری داشته باشه از مثلا شکل‌های کروی و اس وی جی و نمیدونم فلو و انیمیت و اینا هم پایین میتونی استفاده بکنی. در ضمن در
> مورد مهمه که این فلو عملا رفلکت میکنه توی نرم افزار دیگه، یعنی یه سری اکشن ها در اون کد نرم افزار تعریف شده، اونها به عنوان مثلا بلاک های
> موشنی تعریف شدن تو حالا خودن تو چی هرچی هستن و اینجا میتونن به عنوان مثلا باکس هایی که عمل میکنن قرار بگیرن. ممکنه توی یه دونه تایملاین
> چندین تا اکشن اتفاق بیافته و میخوام که این خیلی روشن و مشخص باشه، ساختارش یو آی خیلی خوبی داشته باشه، خیلی ویژوال باشه و همچنین دیگه اون
> قضایای مثلا پوز میخواد داشته باشه، هیچی اونا هست در حالت همچنین کنترلز که قرار میگیره. میخوام که یه گزینه بذاری، خب الان کنترلز وقتی هستش
> عملا موس و اینا در جای خاص قرار گرفت، موس بتونه مثلا این ربات رو بگیره بکشه بالا ولش بکنه در حالتی که فیزیکس هست دیگه، یه حالتی که انگار
> نقطه‌ای که گرفته از اون نقطه انگار یه دونه کش وصل می‌کنی می‌کشیش بالا، چه شکلی خواهد شد همون شکلی می‌خوام. چه حتی از نظر یو آی نه می‌خوام یه
> یو آی خیلی مدرن قشنگ جالب جذابی این قضیه داشته باشه، مثل چیزی که فکر کنم انویدیا هم توی این نرم افزار مدل سازی رباتیکش گذاشته که میتونه با
> موس کلیک کنه بکشه بالا ولش کنه میافته پایین.

On the trace of a motion (2026-11-19, brief 199):

> میخوام یه حالت داشته باشه تریس آن، دیفالتش هم آن باشه که وقتی موشن پلی میشه یه سری نقاط، معمولا مثلا نقاط انتهایی مثلا اون جوینت
> هایی که حرکت میکنه اینا تریسشون کشیده بشه روی در حقیقت در فضا. البته این تریسی که میگم خب مثلا مثل این تریس این بازی ها هستش، مثلا یه
> نوری باریکه خیلی باریکی مثلا حرکت میکنه و هی هم پشت سرش محو میشه، یه همچین چیزی داشته باشه که تریس و تراجکتوری حرکت رو کاربر بتونه
> حتی ببینه.

Asked whether the next step should be built — choosing the bed plate and the AMS for each printer (2026-11-19, brief 185):

> بله، بساز

While it was being built, on how the support of machines is layered (2026-11-19, brief 200; dictated — "ادان" is add-on,
"اینستال" install):

> دقت کن، همونطور که گفتم خود این بحث پرینتر سه‌بعدی یا حالا هر چیزی که مربوط میشه به حالا بعداً CNC و فرز و پرینترها و اینها، یه بخش
> یونیورسالش خب جزء اپه، یه بخشش که قاعدتاً مثلا دانلود اینستال میکنه، اون که مثلا درایورها و ایناست، این که خب خارج از اصلا اپ
> هستش، فایلش و اینا میره ازش میگیره و دانلود و هر چیز. یه بخشی اگر خیلی کد سنگینی و چیز پیچیده‌ای و اینا میخواد که یونیورسال هم
> نیست، اونها باید به صورت ادان باشن، یعنی یه ساختار استانداری برای ادان درست بکنی که این ادان ها بر اساس نیاز خود کاربر نصب بشن،
> نه اینکه جزء خود اپ اصلی دیفالت نصب بشن که بخوام هم خیلی سنگین کنم. این رو در نظر داشته باش.

On a part's Details: Build, and the hierarchy as a tab (2026-11-19, brief 201; sent with a picture of the femur frame's Details):

> میخوام در این بخش دیتیل کامپوننت، وقتی که دیتیل کامپوننت مثلا یه پارتیه که کاستوم پارته و باید مثلا ساخته بشه، حالا با 3D پرینتر
> یا هر چیزی، میخوام که بذاریش اینجا، یعنی توی مثلا بعد از پلیسمنت تب مثلا بیلدو بذاری که روش که میزنی اون رو بیاد. ببین بعد آیکون
> متریال رو ببین، آیکون متریال الان به متریال نمیخوره، خب یعنی ما باید ببریم تبدیلش کنیم به بیلد به نظر من، یعنی حالا نمیخواد بعد
> از پلیسمنت بذاری ولی متریال رو بکنش تبدیلش کنیم به بیلد. و اگر مثلا بحث مثلا ساخت داره، چون ما یه سری الان فایل ها رو میتونه
> دانلود بکنه، ولی خب اگر امکان اتصال به پرینتر سه‌بعدی داره و ارسالش و اینا رو میتونه توی همینجا در حقیقت قرار بده. اینکه خیلی هم
> شلوغ نشه این هایراکی بالا رو تبدیل به یه تب بکن. حالا چه اینجا چه جای دیگه اگر مثلا این بحث هایراکی و اینها قرار داشت تبدیلش بکن
> به یه تب که حالا اگه کاربر خواست بره تو اون هایراکی ببینه دکمه ادیت و اینا رو بزنه اونجا بره و کارش رو انجام بده. برای بالای همه
> تبا اینطوری شلوغ نکنه.

On the Build place's Make step (2026-11-19, brief 203; dictated, with a picture of it — "بای" is Buy, "فایلزا" the files, "بج" badges,
"اسپک ساخت" the specification of how a part is made, "سه تا ورکشاپ" is taken as the Workshop's three tabs):

> میخوام مثل یک طراح حرفه‌ای طراح UI/UX برای این اپلیکیشن با دیزاین مدرن این بخش میک رو درست بکنی، مرتب بکنی. الان مثلا معلوم نیستش
> که نکس اکشن طرف چیه، آیکون و ایمیج و اینا توش استفاده نشد، یکم گمراه کننده گیج کننده است این صفحه، خیلی شلوغ پلوغ انگار. میخوام اینا
> رو درست بکنی. حالا هم تو قسمت بای باید عملی عکس کوچیک از محصوله باشه که کوچیک ها که کش نیاره تیبل رو، هم تو بخش میک عملا باید ساختار
> و شکل و اینها خیلی بهتر باشه، مرتبتر باشه. مثلا برای فایلزا دیگه هر سکتور این شکلی، هر چند تا اینجا نذاره، یه مثلا اکسپورت داره که
> میزنه دراپ داون فرمت هایی که میتونه اکسپورت کنه فایل رو بیاره. اینقدر مثلا بج و نمیدونم اینا نیاد، یه چیزایی که لازمه بیاد. اگر اسپک
> ساخت مثلا روش که میزنه مثلا اکسپند بشه، دیتیل بیاره که آقا چه خصوصیات و اینایی داره، یه چیز این شکلی میخوام. اون ورکشاپ و سه تا ورکشاپ
> اینه باید یو آیش خوب بشه، ایمیج داشته باشن، آیتماش آیکون داشته باشن، چیز مناسب بساز.

---

## 2. Product principles (do not drift from these)

1. **One model, many views.** There is exactly one project document. The 3D assembly, the
   schematic, the PCB, the firmware and the BOM are *views of the same data*. Adding a
   motor in 3D makes its pins appear in the schematic and its footprint in the PCB tray.
   Never create a second, view-private copy of project data.
2. **Agents are first-class users.** Every mutation goes through a *command*
   (`src/core/commands.ts`). The UI and the MCP server both dispatch the same commands.
   When you add a feature: add the command first, then the MCP tool, then the UI. A
   feature that exists only in the UI is unfinished.
3. **Modules are data, not code.** A module (bearing, motor, MCU board, bracket …) is a
   JSON-serialisable `ModuleDef`: specs, declarative 3D geometry, electrical pins,
   mechanical ports. Anyone — the built-in catalog, a JSON file in the user library, an
   agent through MCP — can add one. Never special-case a module id in view code.
4. **Real engineering data.** Catalog dimensions and pinouts come from standards and
   datasheets (ISO 15 bearings, NEMA frames, real board pinouts). If you are not sure of
   a value, look it up; do not guess silently. Mark approximations in `description`.
5. **Honest state.** If something is not implemented, it is absent or clearly labelled —
   never a button that does nothing.
6. **Live by default.** `npm run dev` must always work and hot-reload. Do not merge a
   change that breaks the dev loop.
7. **Integrate, do not reinvent.** Robot Studio is the integrated environment; its
   engines are standard open-source projects. Before writing a core capability
   (geometry kernel, physics, code editor, EDA, file formats), look for the established
   open-source project that already does it and wrap it behind our command layer. We
   write the model, the commands, the MCP tools and the UI that tie them together —
   not another kernel. Check a candidate's maintenance, licence and how it runs inside
   Electron *from its primary sources* before adopting it; record the decision in 2b.
8. **Agile, not encyclopedic.** Robot Studio does not try to know every board, every
   flasher and every robot's own tooling, and must not grow a heavy library to pretend it
   does (brief 133). What one robot needs beyond the studio — a control panel, the
   installer of one particular board, a script that builds its system image — is an
   **extension of that project**, made by the agent and kept in its package. Before adding
   a board-specific or robot-specific capability to the app, ask whether it is an
   extension instead.
9. **Three layers for whatever the studio drives** (brief 200) — printers now; mills,
   lasers and anything else later. **The app** holds what is universal and the contracts
   everything else plugs into. **A program** the studio only runs (a slicer, a compiler,
   a driver) is outside the app: a pinned download, checked, fetched after the person's
   yes. **What is one maker's alone, or heavy and not for everybody, is an add-on**
   (`addons/README.md`): installed on a computer when the person there needs it, never by
   default. Before writing machine-specific code, say which layer it is; code for one
   maker's machine does not go into `src/`.

---

## 2b. Open-source foundations (principle 7 in practice)

What each core capability is built on. "Selected" means chosen from research against
primary sources on 2026-11-13 but **not yet run in this app** — the first step of
adopting it is a small spike inside Electron on Windows, behind our own interface, with
the version pinned exactly.

| Capability | Built on | State |
| --- | --- | --- |
| 3D rendering | three.js + react-three-fiber / drei | In use |
| How a part is made (brief 137) | A typed model of our own (`core/making.ts`): no manufacturing-planning library fits a route of a dozen kinds of step. Metric threads from **ISO 261** (coarse pitches) and **ISO 2306** (tap drills), 13 sizes M1.6 … M24 transcribed (`core/drawing/thread.ts`); a fine thread's tap drill is its nominal diameter less its pitch. Material densities are handbook values (`core/templates.ts`) | **In use**, 2026-11-15. Not there: strength of the materials (nothing reads it yet), inch threads, thread tolerance classes (6H / 6g). |
| Realistic display (brief 135) | three.js's own shadow maps and post-processing — `EffectComposer`, `GTAOPass` (ambient occlusion), `OutputPass` from `three/examples`, behind `three/Studio.tsx` — no new dependency | **In use**, looked at in a sandbox 2026-11-15. `@react-three/postprocessing` / N8AO would do the same for a dependency more. No path tracing: a render-like view, not a renderer. |
| Solid modelling (B-rep, booleans, fillets, STEP) | **Open CASCADE (OCCT 8)** through `replicad` 1.2.1 + `replicad-opencascadejs` (WASM, versions pinned), in a Node worker thread owned by the server, behind `KernelApi` (`src/server/kernel`) | **In use**, verified here 2026-11-13 |
| Physics / motion | **MuJoCo** 4.0.1 through Google DeepMind's official `@mujoco/mujoco` WASM package (single-thread build, version pinned), behind `src/server/sim/SimEngine.ts`; MJCF (`src/core/mjcf.ts`) as the model format | **In use** for the standing analysis, verified here 2026-11-13 (tests, and inside the Electron main process) |
| Hand-off to NVIDIA Isaac Sim | `export_mjcf` writes the model (boxes, no meshes yet); Isaac Sim imports MJCF directly | Export exists; the import into Isaac Sim has not been tried |
| Firmware toolchain | `arduino-cli` 1.6.0 | In use, verified |
| Agent protocol | `@modelcontextprotocol/sdk` | In use |
| Code editor | **Monaco** 0.57.0, the editor of VS Code (`monaco-editor`, MIT, version pinned), behind `features/code/monaco.ts`; native **clangd** 23.1.0 over Microsoft's `vscode-jsonrpc` 8.2.1, behind `src/server/language`; the place around it is JetBrains' structure and default keymap, written by us (brief 116, `docs/code-ide-plan.md`) | **In use**: clangd's protocol — completion, definition, type definition, implementation, references, hover, highlights, signature help, formatting (clang-format), code actions, inlay hints, semantic tokens, folding, prepare-rename and rename across a controller's files — each tested against clangd 23.1.0 (2026-11-15) and looked at in an isolated web sandbox. Rejected for now: `@codingame/monaco-vscode-api` and code-server — both bring VS Code's own layout, settings and extension host, not JetBrains' structure, outside the command layer and the two themes; worth looking at again only if running VS Code extensions becomes a goal. Real installed-board context remains a separate gate. |
| Serial monitor | **arduino-cli**'s own `monitor` (the pinned toolchain), behind `src/server/serial/SerialMonitor.ts` — no serial library | **Built**, tested with a stand-in process; **not yet run against a real board** (none connected here). |
| Code colouring (brief 126) | Monaco's own Monarch grammars for C/C++ and Python, extended in `features/code/editor/languages.ts` (functions where declared and called, types, constants, builtins, `self`, decorators, docstrings); clangd's semantic tokens over C++ | **In use**, looked at in a sandbox. VS Code's TextMate grammars (`vscode-textmate` + `vscode-oniguruma`, MIT) would be exact but must be downloaded: not added without the owner's yes. |
| Running Python, deploying to a Pi (brief 126) | The computer's own Python interpreters (found through the `py` launcher and the PATH, `src/server/python/interpreters.ts`); the system's **OpenSSH** `ssh` and **tar** for deploying (`core/deploy.ts`, `RunService`) — no new dependency | **Built**: a run on this machine's Python 3.12 tested (output, input, exit code); deploy tested up to the connection (no Pi here) — **never yet against a real Raspberry Pi**. |
| PCB routing | **Freerouting** 2.5.0 (GPL-3.0) with a pinned portable **Temurin** 25.0.5+8 runtime, using official **KiCad** 10.0.8 Python DSN/SES export/import, behind `server/eda/freerouting`. Separate headless processes; no GUI, API server, analytics or cloud routing. | **Integrated**, actual H1 proof: 127 segments / 1 via, only the requested 0.25 / 1.0 mm widths, zero native DRC/open/parity and zero internal DRC/current-screen failures. Automatic neckdown is off. The optional runtime fails explicitly if missing; the exact-request-guarded H1 reference copper opens without it. The native Graal executable was rejected after real serialization failures. |
| PCB interchange, design-rule check, fabrication files, KiCad hand-off | **tscircuit** `@tscircuit/core` 0.0.2360, `@tscircuit/checks` 0.0.277, `circuit-json-to-gerber` 0.0.123, `circuit-json-to-kicad` 0.0.275 (MIT, pinned in `eda/`); **circuit-json** is the interchange format. **kicadts** 0.0.53 writes native stacks/rules; **KiCad** 10.0.8 CLI checks DRC, carrier/source ERC and schematic parity and exports fabrication/STEP/GLB. | **In use** for boards of 1 to 10 copper layers (brief 156: the stack layer by layer — each copper layer's weight and use, each dielectric's thickness, kind, material, εr and tan δ, each side's mask and ink — is written into KiCad's own board stackup; ten layers and a single-sided board are built, checked and plotted by KiCad 10.0.8, `stack-native.test.ts`). Exact physical pads, duplicate logical-ground contacts, NPTH, local symbol/footprint libraries, model assets and assembly notes are retained in portable native packages. Readiness screens actual copper/via/PTH geometry against explicit engineering assumptions; file generation, process/electrical readiness and physical validation are separate. See `docs/verification/2026-11-14-pcb-v2.md`. |
| Live PCB 3D review | **three.js / react-three-fiber / drei**, behind `features/board/three`; the same physical pads, drilled substrate, copper layers and component transforms as native KiCad. A pinned library of 23 licensed STEP/GLB assets uses lazy local previews; no arbitrary project model paths or runtime downloads. | **In use**. Source/vendor geometry is distinguished from nominal library or source-dimensioned envelopes in the UI and export manifests. Eight native/live transform poses were checked. Full manufacturer detail is not available for every purchased module; these limits are explicit rather than fictional component interiors. |
| Schematic drawing and native EDA validation | The interactive sheet remains local; native board/page hierarchy generation uses the pinned `circuit-json-to-kicad` converter and `kicadts`. **KiCad** 10.0.8 CLI is isolated behind `src/server/kicad`. Native fabrication includes a physical mating-contact carrier schematic and the complete logical system schematic, each with matching local libraries and audited intentional-unused-pin policy. | **In use**. H1 has 31 system nets and three board pages. Actual carrier and whole-system ERC, library/footprint checks and schematic-to-copper parity are release gates; no finding exclusions turn a failure into readiness. Process/electrical checks do not constitute physical hardware qualification. **Audit for brief 114** (`docs/schematic-core-audit.md`, 2026-11-15): the interactive sheet — symbols on it, routing, hand-drawn wires, hops, pictures — is our own TypeScript (`core/schematicDrawing.ts` and its neighbours); KiCad is used headless only, for export, ERC and parity. **Since 2026-11-15 the exported `.kicad_sch` carries the drawing** (`kicad/sheetWires.ts`, `kicad/sheetPictures.ts`): a net the sheet draws with wires on its board page becomes KiCad wires, cut at every joint, with junctions and one global label that keeps the net's name, through the converter's own `schematic_trace` support. Supplies, nets that leave a page and nets the sheet labels keep a global label at every pin. A part's picture is a sheet image in its symbol's band: KiCad 10.0.8 reads PNG, JPEG and WebP data and keeps the bytes (tried); the resolution the file states is dropped, so KiCad sizes it at 300 ppi. The project turns hop-overs on at the sheet's size (`hop_over_size_choice` 2, 0.61 mm), and the fabrication package plots the whole-system schematic to `system-schematic/robot.pdf` with `--draw-hop-over`. The carrier schematic keeps labels, because it is arranged afresh from physical pads (`drawing: false`). On H1 the native netlist is the same 108 nets, pin for pin, and ERC is still clean. The BOM export runs in the fabrication package. Simulation and KiCad's editor are not used; its symbol and footprint libraries, and reading a sheet a person brings, are since brief 166, S3d (section 6, "Schematic: KiCad's libraries and schematics"). KiCad 10 has no images inside symbols (planned for 11.0). There is no browser build of Eeschema to embed. |
| Multi-board sheets and standard component symbols | One global net graph; board membership and independent PCB layouts in `core/boards.ts`. Compact vectors adapted from KiCad's Device and Connector_Generic libraries, behind `core/symbols.ts`; retained licence/attribution in `third_party/kicad-symbols/`. | **In use**, verified 2026-11-14: overview → board sheets, eight sourced THT component variants, board-scoped routing/check/export and native KiCad standard-symbol netlist/SVG tests. No new runtime dependency. |
| Manufacturing drawings: views, sections, tolerances, sheets | Views and sections by **Open CASCADE's hidden-line removal** (`HLRBRep_Algo`) through the pinned `replicad` (`makeProjectedEdges`), behind `KernelApi.drawing` (`src/server/kernel/drawing.ts`) — no new dependency. Tolerances from the tables of **ISO 2768-1** and **ISO 286-1** (`core/drawing/tolerance.ts`). Sheets written by small writers of our own in `core/drawing`: SVG, PDF 1.4 (the reader's own Helvetica, nothing embedded) and DXF R12. | **In use**, verified 2026-11-14: the eleven sheets of the hexapod's made parts drawn, exported and looked at (the PDFs opened by Ghostscript, an independent reader); 18 tolerance classes checked against the published tables at 8 sizes each. Not there: geometric tolerances, dimensions beyond overall sizes and holes, detail views, assembly drawings. Evidence, with the eleven sheets: `docs/verification/2026-11-14-drawings-v1.md`. |
| Slicing printed parts (briefs 174, 183) | **PrusaSlicer** 2.9.7 (AGPL-3.0): its console program, run as a process of its own behind `src/server/slicer` (`PrusaSlicer.ts` is the only file that starts it). Found by `ROBOT_STUDIO_PRUSASLICER`, as the app's own copy, or where its installer puts it; the app's own copy is the pinned official release (`PrusaSlicer-2.9.7.zip`, 106,602,381 bytes, SHA-256 in `slicer/releases.ts`), installed after the person's yes. Profiles are its own vendor bundles (34 makers of filament printers), named — not copied: Robot Studio prepares a data folder in which one printer model is installed and asks PrusaSlicer which profiles there are and go together (`--query-printer-models`, `--query-print-filament-profiles`), then slices with `--printer-profile`, `--print-profile`, `--material-profile` and the part's own settings as options. No new npm dependency. | **In use**, verified here 2026-11-19 with the real program: the hexapod's printed parts sliced for an MK4S profile in 2–4 s each, each as high as the face it says it is printed on; its two body plates refused (242 × 212 mm on a 250 × 210 mm bed). What was measured: it ends with 0 also when it wrote nothing (the file decides); a binary-G-code profile needs `--no-binary-gcode` for the time and filament comments; 100 % infill is refused with any pattern but straight lines; it has **one** compensation number (`xy_size_compensation`), no hole compensation; no profiles for Bambu Lab printers. OrcaSlicer (AGPL-3.0, a 202 MB download) has two numbers and those printers, and a command line with open issues: the candidate for a second core, not taken. **No file sliced here has been printed.** |
| A second slicer: OrcaSlicer (brief 185) | **OrcaSlicer** 2.5.1 (AGPL-3.0): its one program, run as a process of its own behind `src/server/slicer/OrcaSlicer.ts` (the only file that starts it). Found by `ROBOT_STUDIO_ORCASLICER`, as the app's own copy, or where its installer puts it; the app's own copy is the pinned official release (`OrcaSlicer_Windows_V2.5.1_x64_portable.zip`, 201,859,696 bytes, SHA-256 in `slicer/releases.ts`, from github.com/OrcaSlicer/OrcaSlicer — where the project moved from SoftFever's account), installed after the person's yes. **Its profiles** ship as one binary file per maker (`resources/profiles/<Vendor>.opc`, 72 of them — the JSON trees of its repository are compiled away): `core/orcaProfiles.ts` reads them by the layout of OrcaSlicer's own `src/libslic3r/PresetCacheFormat.cpp` (format 2: header, option keys with their types, enum names, the vendor with its printer models, then process, filament and machine presets in source form — own values, `inherits`, `includes`) and resolves inheritance itself for the few values it needs (a printer profile's model, variant, bed and plate; which printers a process or a filament goes with). **Slicing**: a data folder of our own with `system/<Vendor>.opc` and `system/OrcaFilamentLibrary.opc` copied in, three presets written into its `user/default/{machine,process,filament}` that name the chosen system presets as `inherits` — the part's settings as the process preset's own keys — then `--slice 0 --curr-bed-type <plate> --load-settings "machine;process" --load-filaments filament --outputdir D part.stl`, which writes `D/plate_1.gcode`. No new npm dependency. | **In use**, verified here 2026-11-19 with the real program: all 72 vendor files read whole; the hexapod's ten printed parts sliced for a Bambu Lab P1S in 0.7–3 s each with the maker's own start G-code, each as high as the face it is printed on — its two body plates among them, which the MK4S bed refused. What was measured: it has no console of its own — `--help` would open one, so its version is read from a log (`--debug 3 --logfile F --info`); a settings file **without** `inherits` is taken as complete and sliced with every default (bed 200 × 200, no printer model) and exit 0, and one with `inherits` is resolved only when it is a preset of the data folder's own (by file, not by name); `curr_bed_type` is honoured only on the command line, and its default, Cool Plate, refuses PETG (exit −61); exit codes are negative (Windows shows them unsigned): −50 no object fully inside the print volume, tried once more with `--allow-rotations`; the time is in the first lines for a Bambu Lab printer and in the last for the others, the filament at the end; `xy_contour_compensation` +0.3 grew a part by 0.6 mm overall and `xy_hole_compensation` +0.3 used less filament — both are per side, positive is larger; `result.json` and its warnings exist on Linux only. Open issues of its command line that touch us: arrange ignores a P1S's excluded bed corner (#15971), a preset inheriting another user preset fails (#15604), heap corruption with raft layers (#16474). **No file sliced with it has been printed.** |
| Hand-over to printers (briefs 183, 185) | Small clients of our own, no library. HTTP with Node's `fetch` for **PrusaLink** (`PUT /api/v1/files/<storage>/<name>`), **OctoPrint** (`POST /api/files/local`) and **Moonraker** (`POST /server/files/upload`). For **Bambu Lab** printers, which have no web interface: FTP over implicit TLS (port 990, user `bblp`, the access code as password; the printer's certificate is its maker's own and is not checked; TLS no newer than 1.2; the data connection resumes the control connection's session; a plain data connection is tried once when the protected one hangs) and one MQTT 3.1.1 publish over TLS (port 8883, topic `device/<serial>/request`, command `project_file` for a 3MF whose `Metadata/plate_1.gcode` is the G-code) — both, since brief 200, in the Bambu Lab add-on (`addons/bambu-lab/index.mjs`), about 180 lines of it. Discovery (`core/discovery.ts`, `server/printer/discover.ts`): multicast DNS for `_prusalink._tcp`, `_octoprint._tcp`, `_moonraker._tcp`, and the SSDP notices Bambu Lab printers send to ports 2021 and 1990. **Sources**: Prusa-Firmware-Buddy `lib/WUI/mdns` and Prusa-Link `service_discovery.py` (PrusaLink's service; PrusaSlicer's own Browse asks only for `_octoprint`). Bambu Lab publishes no specification — OpenBambuAPI (`ftp.md`, `mqtt.md`, `tls.md`), bambulabs_api (`mqtt_client.py`, and `examples/print/print_gcode.py` for the wrapped G-code), ha-bambulab and bambuddy (the notices, FTP quirks by model, the authorization firmware), Bambu Studio's `resources/printers` (model codes). | **Built**, 2026-11-19, tested against stand-ins on this computer: HTTP; FTP and MQTT over plain sockets and over TLS with a self-signed certificate and an FTP server that turns away a data connection which does not resume the session. **Never against a real printer.** Rejected: `basic-ftp` and `mqtt` (npm) — a dependency each for one upload and one publish. Not known: whether FTP takes a file outside Developer Mode on newer Bambu firmware (the sources disagree); whether `gcode_file` starts a plain G-code file (one report says no — hence the wrapped 3MF); whether a Bambu Lab printer prints a generic profile's G-code well. |
| Add-ons (brief 200) | A format of our own (`core/addons.ts`, `addons/README.md`): a manifest `addon.json` that lists every file with its size and SHA-256 and declares as data what the add-on brings, an `index.json` that lists a source's add-ons, and code as plain ES modules (`.mjs`, Node's own modules only) loaded by dynamic `import()` of the installed file, with a counter in its address so that an update's code is the one that runs. Sources are read like library sources (https, or this computer; a GitHub repository's raw files). No package manager, no bundler, no sandbox, no signature, no new dependency. | **In use**, 2026-11-19: the Bambu Lab add-on installed from the folder beside the app — in the tests, in a sandbox from the window with one click and by an agent after the person's yes — and loaded again after a restart of the bundled server; an add-on of a source served from this computer installed, updated (the new code answers) and refused in every way the tests could think of (a file that is not its manifest's, a driver for a kind not declared, none for one declared, a throw while starting, a newer host contract, a path that leaves the folder). **Never from a real published address** — none exists. Looked at as models and not taken: VS Code's extension host and OctoPrint's plugins (both run third-party code unsandboxed, as this does; both need a package manager, which this avoids by forbidding dependencies), a WebAssembly sandbox (it could not open the sockets a printer link needs). |
| Parametric sketch and general assembly solvers | PlaneGCS through **`@salusoft89/planegcs` 1.3.0** WASM; separate **OndselSolver** native spike | **Spikes passed**, not product features. Reproducible probes and licensing/provenance notes are in `spikes/constraints/README.md`; sketch authoring and closed-loop assembly integration remain open. |
| Reading KiCad files a person brings (brief 107) | A generic, lossless s-expression tree of our own (~100 lines, no KiCad knowledge), with typed views on top, each checked against a KiCad export that answers the same question (IPC-D-356 for pads and nets). **KiCad 10.0.8** is the judge of every file written: its saved form must equal its saved form of the original. Other formats reach it through `kicad-cli pcb import`. Not kicadts (it stops on KiCad 9/10 tokens and silently changed 5 sheets) and not `pcbnew` Python (deprecated). | **Spike passed** (IMP0, 2026-11-15), not a product feature. It reads all 40 boards, 246 sheets, 15,468 footprints and 223 symbol libraries of the corpus, byte for byte, and two Altium and two Eagle open-hardware boards after `pcb import`. KiCad refuses its own Eagle conversions until their `UNDEFINED` layers are mapped. KiCad keeps all of them written in a new layout. All 38,208 pads agree with KiCad. The 85 MB board reads in 1.3–2.8 s but takes 1.1 GB of heap. Evidence: `spikes/kicad-import/README.md`. The importer itself (IMP1) is not built. **A schematic is opened another way** (brief 166, S3d, 2026-11-18): KiCad's own netlist (`kicad-cli sch export netlist`) says what is connected, and a small reader of our own (`core/kicadSexpr.ts`) takes the symbols and places from the sheet files; on KiCad's demos every net equals KiCad's, pin for pin. |
| Standard board components (brief 134) | **KiCad's official footprint libraries** 10.0.8 (CC-BY-SA 4.0 with the libraries exception; notice in `third_party/kicad-footprints/`) for the land patterns: 61 footprints of `Resistor_SMD`, `Resistor_THT`, `Capacitor_SMD`, `Capacitor_Tantalum_SMD`, `Capacitor_THT`, `Inductor_SMD`, `Inductor_THT`, converted — not copied by hand — into `library/electrical/footprints` by `scripts/library/import-kicad-footprints.mjs` (pads, courtyard, silkscreen; each with the SHA-256 of its source file). **IEC 60063** for the values (E6 … E96) and IEC 60062 for how they are written. Ratings and body sizes from manufacturers' datasheets, each named in `library/README.md`. KiCad's `Device:L` for the inductor symbol. No new dependency. | **In use**, verified 2026-11-15: every package makes a part that passes the module gate; a board of 0603 resistors, a radial can and a tantalum chip on the bottom is clean in KiCad 10.0.8's DRC at every severity (`standard-native.test.ts`). The 3D bodies are drawn from the packages' dimensions, not KiCad's STEP models (recorded by name only). The 0201 size is left out: KiCad gives it paste apertures of their own, which the pad model does not hold. |
| Standard bearings (brief 148) | Tables of our own in `library/mechanical/bearings`, read by script from the standards' dimension plans and makers' catalogues: **ISO 15** (radial bearings; the plan itself is a test fixture, each cell in ISO's text or agreed by two readings — ES 535, the ISO previews, NSK, Koyo, GOST), ISO 355 (tapered), ISO 104 (thrust), ISO 3245 / ISO 1206 (needle), ISO 12240 (plain, rod ends); ratings from NSK CAT. No. E1103, NTN CAT. No. 2203/E and 2300/E, SKF PUB 17000/1 and 06116/1, THK General Catalog 515-1E — each series names its source (`library/mechanical/bearings/README.md`). No new dependency. | **In use**, 2026-11-16: 2,460 bearings from 1,418 rows in 166 kB; all 578 rows of the ISO 15 series agree with the plan in D and B; tapered, thrust and needle sizes agree between two makers wherever both list one. Looked at and rejected as the source: **bd_warehouse** (Apache-2.0; about 100 bearings — two rows are used, notice in `third_party/bd_warehouse`) and **BOLTS** (LGPL; about 40). Not there: inch sizes, bores over 200 mm, exact internal geometry (a bearing is drawn as rings in its true envelope). |
| Standard fasteners (roadmap item 20) | Tables of our own in `library/mechanical/fasteners`, **converted by script** (`scripts/library/import-fastener-tables.mjs`) from two open transcriptions of the standards: **bd_warehouse** (Apache-2.0, `src/bd_warehouse/data/*.csv`, commit f28e0e9) and the **FreeCAD Fasteners Workbench** (LGPL-2.1, `FsData/*.csv`, commit e85214c) — notices in `third_party/bd_warehouse` and `third_party/freecad-fasteners-workbench`. Held against a third reading, `scripts/library/fastener-standards.json` (written by `read-fastener-standards.py` beside it) — the standards' own tables: the ISO samples on iTeh's server for ISO 7089, 7092, 7093-1, 7380-1, 10642, 7040 and 10511 (text layer, by script); the Indian Standards that adopt the ISO text unchanged, on Public.Resource.Org, for ISO 4762, 4017, 4026 / 4027 / 4029, 4032, 4035, 2338 and 8734 (page images, by eye); for DIN 471 / 472 the Seeger-Orbis catalogue (text layer), with which every cell MÄDLER's catalogue lists agrees. The clearance holes of ISO 273 from bd_warehouse; tap drills from the app's own thread table. No new dependency. | **In use**, 2026-11-16: 1,607 fasteners from 393 rows in 46 kB. The two transcriptions are not independent — they share mistakes — which is why the third reading decides: a cell it gives is the library's. 81 cells corrected, 23 filled in, 44 in which the two transcriptions differ, each in `library/mechanical/fasteners/CROSSCHECK.md`; the tests hold the library to the 2,094 cells of the third reading. Not covered by it: the head and socket of eight sizes of ISO 4762, ISO 4017 M3.5, six sizes of ISO 4032 / 4035, rings over 150 mm, the nominal lengths of ISO 8734, the thread table. The editions read are not the newest for ISO 4017 and ISO 10642. The LGPL share is data beside the app; how it ships is the owner's call (brief 148, open point 4). Not there: property classes, fine and inch threads, other heads and drives, the exact points of set screws. |
| Library packages (brief 148) | A format of our own (`core/library/packages.ts`): a manifest `library.json` that names a package's files, an `index.json` that lists a source's packages — JSON over https, fetched with Node's own `fetch`. No package manager, no archive format, no new dependency. | **In use**, 2026-11-16: both built-in libraries are such packages; a package was added from a source on this computer in a sandbox and in the tests. **Never yet from a real published address** — none exists. No signatures or checksums: a package is data, limited in size and checked for its form and for every part it makes. |

Notes that decide how they are used:

- **Solid modelling.** Geometry is stored as a *feature list* in the project and
  re-evaluated by the kernel; B-rep and meshes are a cache, never the source of truth.
  Faces and edges are referenced by finders (direction, plane, point), never by index.
  It runs in a worker thread rather than an Electron `utilityProcess` because the server
  must also run without Electron (the headless tests); nothing outside
  `src/server/kernel` may import `replicad`. Measured here: kernel ready in ~0.2 s, a
  filleted and drilled part built, meshed and exported in ~0.3 s.
  Known gaps to fill ourselves: the inertia tensor (six axis calls), names / colours on
  STEP import, and 3MF export (from the mesh). Licence: replicad is MIT, the OCCT WASM is
  LGPL-2.1 with the OCCT exception — ship the `.wasm` as a separate, replaceable file and
  include the notice. Biggest risk: the JS/WASM layer has very few maintainers — hence
  our own `Kernel` interface in front of it. Same-kernel fallbacks: `libcascade`, `brepjs`.
  Rejected: Manifold and JSCAD (mesh-only, no STEP), a bundled Python/CadQuery or
  FreeCAD (hundreds of MB), truck and Fornjot (immature / discontinued).
- **Physics.** MuJoCo is the only candidate with official JS bindings, reduced-coordinate
  robot dynamics and a built-in MJCF/URDF reader. The bindings are young and call Windows
  "experimental", so the spike comes first; keep it behind a `SimEngine` interface.
  Runner-up if the spike fails: PhysX (`physx-js-webidl`). Rapier is out for now: its
  reduced-coordinate joints have no motors in the JS API. MuJoCo has no stepper-motor
  actuator; steppers are modelled as a position actuator with a quantised, rate-limited
  set-point. Do not write USD ourselves.
- **MuJoCo, as measured in the spike** (scripts kept outside the repo; these are the
  facts to build on):
  - Package `@mujoco/mujoco` 4.0.1, Apache-2.0, ESM only, ~11 MB `.wasm`; keep it
    *external* (not bundled) so it finds its `.wasm`; load with
    `const mujoco = await (await import('@mujoco/mujoco')).default()`. Use the
    single-thread build — the `/mt` build starts one thread per CPU (500 MB) and is no
    faster. Never use the unscoped npm package `mujoco` (not DeepMind's).
  - Init 40–60 ms; an 18-joint hexapod compiles in 2–10 ms and steps in ~0.03 ms
    (dt 2 ms); `mj_kinematics` + `mj_collision` tests a pose in <0.01 ms.
  - Load from a string: `MjModel.from_xml_string(xml, vfs)`; binary STL through
    `vfs.addBuffer('name.stl', bytes)` (the extension is required; at most 200 000
    faces). Mass and inertia come from the true mesh volume, but **collision uses the
    convex hull** — exact interference stays the CAD kernel's job.
  - SI units (m, kg, rad in the API; XML angles are degrees): convert from mm. Z-up like
    ours. Quaternions are w, x, y, z.
  - Nothing is garbage-collected: `delete()` MjData, MjModel, MjVFS, `data.contact` and
    each `contact.get(i)`, and every `data.body()/jnt()` accessor — but **never**
    `data.warning` (that aborts the process). Typed-array views (`data.qpos` …) die when
    the heap grows: re-read them, never cache. `<size memory="1M"/>` keeps an MjData
    from reserving 14 MiB.
  - Enums need `.value` (`mjtObj.mjOBJ_BODY.value`). Touching an unexported runtime
    member (e.g. `mujoco.HEAPF64`) aborts the module.
  - A body fixed to the world still collides with its child: add `<contact><exclude>`
    for rigidly joined neighbours. Joint limits are soft — clamp the command
    (`inheritrange="1"`). Warnings are silent: poll `data.warning`.
  - Stable recipe: `integrator="implicitfast"`, joint `armature`, `<position kp kv>`.
- **EDA core (tscircuit), as evaluated and measured** (spike 2026-11-13, kept outside
  the repo):
  - Why it: the only open-source EDA stack that runs in Node / Electron without an
    install — autorouter, DRC, Gerber and KiCad writers are all JavaScript working on
    one JSON format. KiCad itself has no headless autorouter and `kicad-cli` needs a
    ~900 MB install; Freerouting (GPL-3, a 19 MB native CLI, DSN in / SES out) is the
    fallback router as a sidecar process if tscircuit's ever fails us.
  - **It lives in `eda/`, not in the app's dependencies.** These packages are 0.0.x,
    publish many versions a day, declare their peers as `*` and import packages they
    do not declare (ten had to be added by hand). `eda/package.json` pins every one
    exactly (the set the spike verified); `eda/index.mjs` is the only door, imported by
    path from `src/server/eda/sidecar.ts` so everything resolves from `eda/node_modules`.
    The root `postinstall` installs it (`--legacy-peer-deps`: they ask for TypeScript 5
    and zod 3 as peers). To upgrade: change versions in `eda/package.json` as one set,
    run the tests — never let one float.
  - **The router never reports failure and does not guarantee clearance.** Its answer
    is judged by the design-rule check and by our own ratsnest, every time
    (`BoardService.autoroute`).
  - Its defaults are not manufacturable (0.15 mm tracks, 0.2 / 0.3 mm vias): the rules
    are always given explicitly, from `PCB_RULES` in `src/core/pcb.ts`. `minTraceWidth`
    is the width the router falls back to, so it is set to the signal width.
  - Routing goes through `@tscircuit/core` (elements in, circuit-json out — the path
    that came out rule-clean); the bare solver fed by hand left a 0.13 mm gap in the
    spike. Checks and exports read circuit-json written from **our own** board model,
    so hand-drawn copper is checked and exported like routed copper.
  - Conventions: theirs is mm from the board centre, +Y up; ours mm from the top-left
    corner, +Y down. Parts are handed over unrotated with absolute pad positions, so no
    rotation or mirror convention has to agree. A segment takes the width of its start
    point. A `pcb_via` must name a trace of its own net or the checks call it a short.
    Net names may only hold letters, digits and `_`.
  - Measured: the hexapod's board (6 modules, 9 nets) routes in 2–3 s, 41–49 traces,
    11–17 vias, rule-clean; routing is deterministic for the same input. The route
    blocks its thread — it runs in a worker (`eda-worker`).
  - `autorouter: 'auto_local'` only. `'auto_cloud'` would send the board to a server.
  - Not done: the KiCad file has not been opened in KiCad; the Gerbers have not been
    sent to a fabricator (the spike's were parsed and rendered with tracespace: sizes,
    drills and outline were right); `circuit-to-svg`, the React viewers and the
    schematic layout of tscircuit are not used.
- **Drawings, as decided and measured** (2026-11-14):
  - Why the kernel we have: `replicad` already wraps OCCT's exact hidden-line removal
    (`makeProjectedEdges(shape, camera, withHidden)`), so views cost no dependency. A
    view takes 4–15 ms on a plate; the whole sheet of the hexapod's top plate (five
    views, 44 holes probed at both ends) about 7 s, most parts under 1.5 s.
    `HLRBRep_PolyAlgo` and `BRepClass3d_SolidClassifier` are not in this WASM build.
  - The camera: `new ProjectionCamera([0, 0, 0], out, right)` — `out` is the direction
    *toward the viewer*; a point p lands on paper at (p · right, p · (out × right)).
  - The projection names most arcs and straight silhouettes `BSPLINE_CURVE`. Every edge
    that is not a `LINE` is therefore sampled and measured — a line, an arc of a circle,
    else its points — which is what keeps circles circles in the DXF a laser reads.
  - The hidden edges repeat the visible ones they lie under: dropped in the core.
  - `face.outerWire()` and `innerWires()` use up the face: call them on `face.clone()`.
    The edges of a wire come in no order: the core joins them end to end.
  - Through or blind: with no point classifier, a 0.02 mm box just beyond each end of a
    hole is intersected with the solid — material there means the end is closed.
  - Why writers of our own for the files: a sheet is six kinds of marks (line, arc,
    polyline, filled arrowhead, text) and each writer is under 80 lines; pdfkit or jsPDF
    would add megabytes for font embedding we do not use, and R12 is the DXF every CAM
    and laser program reads. If embedded fonts, PDF/A or layers in the PDF are ever
    needed, pdfkit (MIT) is the library to take.
  - The tolerance tables were transcribed — ISO 2768-1 table 1; ISO 286-1 grades IT4 …
    IT13, shafts d e f g h js k m n p and the holes of the same letters by the standard's
    rule (ES = −ei + Δ, with its exceptions), sizes up to 500 mm — and checked against
    scans of the standards themselves (IS 2102-1:1993 and IS 919-1 / -2:1993, identical
    adoptions of the ISO texts) and a second published table. A class outside that set
    is refused, never estimated. Not transcribed: ISO 2768-1 tables 2 and 3 (radii,
    angles), ISO 2768-2, other letters and grades.
- Sources: <https://github.com/tscircuit/tscircuit>, <https://github.com/sgenoud/replicad>,
  <https://github.com/google-deepmind/mujoco/blob/main/wasm/README.md>,
  <https://docs.isaacsim.omniverse.nvidia.com/latest/importer_exporter/import_mjcf.html>.

---

## 3. Architecture

```
eda/           The EDA core's own package folder (pinned tscircuit set). See section 2b.
addons/        The add-ons that come beside the app (brief 200): each a folder with its manifest addon.json and its code as
               plain .mjs — offered in Settings → Add-ons, installed and loaded only when asked for. bambu-lab/ (a Bambu Lab
               printer's link: FTP over TLS, MQTT, its notices, its AMS). README.md is the standard; index.json lists them, so
               the folder can be published as it stands. Sealed by `npm run addons` (scripts/addons/seal.mjs), kept byte for byte.
library/       The standard libraries that ship with the app, each a package with its manifest library.json (briefs 134,
               148): electrical/ (families of resistors, capacitors, inductors as data; footprints converted from KiCad) and
               mechanical/bearings/ (rolling bearings as tables: a row is a bearing) and mechanical/fasteners/ (screws,
               nuts, washers, retaining rings and pins as tables: a row is a size, made in its standard's lengths;
               CROSSCHECK.md there says where the readings differ). index.json lists them: the folder can be published
               as it stands.
samples/       The sample robots, each a project package (section 6d). Written by `npm run samples`, never by hand.
src/
  core/        Pure TypeScript. No Electron, no DOM, no Node APIs. Shared by everything.
    types.ts        Project / ModuleDef / Assembly / PartInstance / Net / Mate / Pcb … (the schema)
    commands.ts     applyCommand(project, command) → new project   (the ONLY mutation path)
    commands/       one file per domain (assemblies.ts is the model) + shared.ts helpers; assemblySteps.ts (how the
                    robot is put together, the whole sequence at once — brief 174); schematicCopy.ts copies
                    symbols as a piece of circuit (brief 150); schematicNotes.ts (a page's notes), schematicAlign.ts
                    (symbols aligned and distributed), partSwap.ts (a part given another module in place) (brief 166);
                    schematicPage.ts (a page's frame and the title block, its lines, arrows and rectangles) (brief 166, S2);
                    schematicErc.ts (how strict KiCad's check is) (brief 166, S3); schematicCopy.ts also repeats as channels;
                    kicadPart.ts (a part of a module the command brings, defined and added as one step) (brief 166, S3d);
                    it also holds component.define (a component defined or changed, its symbol edit put away, a part placed) (S3e);
                    designBlock.ts (a design block placed: its modules defined or kept apart, its parts, nets and wires) (S3f);
                    schematicWrite.ts (a page written in one step: removals, parts by module with keys or by designator, connections,
                    no-connect flags, placement by connections — the commands it is made of, one Undo step) (brief 196)
    assembly.ts     questions about the robot → sub-assembly → part tree
                    (the parts inside a sub-assembly as one set; the hierarchy a part or a sub-assembly sits in, brief 175)
    share.ts        structural sharing of plain data (brief 175): a project told with the objects of the one before wherever
                    nothing changed (shared), and a copy that shares nothing, several times faster than structuredClone (clonePlain)
    settings.ts     the settings of the studio (brief 180): one table — key, page, heading, what it changes, its kind, its
                    default, the person's or this computer's, whether a project may set it —, checking, and the value in
                    effect (default → the person's → the project's)
    boardModule.ts  a circuit board as it stands in the robot (brief 181): the module its PCB makes (boardSpec — outline, thickness,
                    drills, hole and site ports, pure and quick), where a placed component stands on it (sitePose), which boards
                    are no longer as their PCBs are (staleBoards), a board with components that is not in the robot (an issue), what
                    each board in the robot carries — one component with it (boardCarriers, brief 189)
    wireLay.ts      laying wires through poses, and testing them against the solids, as one job on plain data — what a
                    worker thread is handed (brief 175)
    geometry.ts     declarative primitives → bounds
    math.ts         transforms (mm, degrees, Z-up)
    mate.ts         port-to-port mating maths
    checks.ts       design rule checks (electrical + mechanical)
    bom.ts          bill of materials
    pinmap.ts       firmware pin map generated from the nets
    sketch.ts       a controller's files as a compilable sketch; compiler message parser
    codeLinks.ts    what a controller's source file is to the robot: the pins it names, the motion
                    steps that point into it, the controls that reach its board (brief 116)
    codeSearch.ts   Find in Files: text or a regular expression across the controllers' files
    deploy.ts       where a Linux controller's files go (user@host, folder, port), checked; the ssh / tar commands
    programFlow.ts  the guided "Program" steps and port choice (shared by UI and MCP)
    schematic.ts    schematic symbol layout (with the band for a part's picture, brief 114), Tidy
    schematicScope.ts which parts a page or a device view draws, and where
    schematicRouting.ts orthogonal routing of a net's pins (pin to pin, around symbols; started from
                    runs drawn by hand), trunks merged, junction dots
    schematicDrawing.ts a sheet as drawn: its symbols, each net as wires or labels, the runs pin to pin,
                    hops where wires of two nets cross — what the window draws and get_schematic_sheet tells
    schematicWires.ts wires drawn by hand (brief 114): runs pin to pin through bend points, by net id —
                    validation, pruning, the orthogonal line through the bend points
    schematicConnect.ts a pin that rests on a pin or a wire is connected to it (brief 136): what a symbol's pins touch
                    where it stands (one symbol or several moved together), whether a new symbol's place touches
                    nothing, and what a sheet shows that it is not (sheetFindings, brief 150)
    symbols.ts      the standard symbols as strokes and pins; a symbol turned in quarter turns (brief 138)
    schematicEdits.ts when a schematic sheet or a part's electrical side last changed: stamped after every
                    command on what its drawing shows (brief 106)
    schematicNear.ts where a symbol given no place goes, by what it connects to on its page (brief 196): between the two signals it
                    joins, out from the one pin it hangs on, a decoupling capacitor upright by the rail pin it serves; clear of
                    symbols, pins, wires and labels
    rules.ts        the one pattern of every list of checks (brief 196): Rule (id, title, what, check), runRules — errors first,
                    counted, a rule that fails reported without stopping the others
    electricalReview/ what the design means electrically (brief 196, B): types, view (every net's kind, voltage from its sources or
                    its name, its sources and loads; every part's role — chip, bought board, resistor … — and logic level), pullups
                    (a signal's pull-ups, an I²C line), rules/ — one per file —, index (ELECTRICAL_RULES, reviewElectrical, railFacts)
    sheetReview/    how a schematic page reads (brief 196): types (SheetView, SheetIssue, SheetRule), view (a page as the window
                    draws it), geometry (bodies, extents, runs, a label's box), rules/ — one check per file —, index (SHEET_RULES,
                    reviewSheet, the page's numbers)
    schematicNotes.ts the notes of a page (brief 166): text beside the circuit, its frame, its box on the sheet, checked
    schematicShapes.ts lines, arrows and rectangles of a page (brief 166, S2): two points each, an arrow's head, checked
    schematicFrame.ts a page's frame of a paper size and the title block (brief 166, S2): its geometry, zones, placed round
                    what a page draws, checked
    schematicErc.ts KiCad's electrical rule check as people read it (brief 166, S2): a violation with its pins, its rule in
                    words, which schematic a result is of (its key), violations grouped by rule
    schematicErcSettings.ts how strict that check is (brief 166, S3): each rule's severity, KiCad's pin conflicts map, KiCad's
                    defaults, what the KiCad project file says of them
    schematicSymbolEdits.ts how this project draws a module's box (brief 166, S3c): each pin's side and order, applied by
                    the project's lookup to the same module object for the same edit
    kicadSexpr.ts   KiCad's s-expressions read as a tree (brief 166, S3d): a node's child, children, numbers, property
    kicadLibrary.ts a symbol of KiCad's libraries as a module (pins with their numbers, names, kinds and sides; units in one
                    box; Device R / C / L as the studio's symbols) and a footprint as pads; footprint filters, ranked
    schematicUnits.ts a box drawn as sub-components (brief 166, S3g, brief 179): which one each pin is in, a first split at a click
                    (supplies apart, ports by the letters their names begin with); the layout of a part in a bundle is schematic.ts's
    componentSpec.ts a component defined from nothing (brief 166, S3e): its pins by number with names, kinds and sides, a pasted
                    pin list read, the module it is (pads joined by number), read back to edit, which modules edit as one
    designBlocks.ts  a design block (brief 166, S3f): symbols kept with the connections among them, their drawn wires and supplies
                    by name, the modules a project may lack; read and checked from a file; said in a few numbers
    kicadSchematic.ts a schematic drawn in KiCad as a project (brief 166, S3d): kicad-cli's netlist and the sheet files read,
                    pages, parts under their references at their places, nets — from text, so it runs in a worker
    schematicBuses.ts a page's buses (brief 166, S3b): their shape, pruned with their nets, where a member's 45° entry
                    meets the line (each at a place of its own), what KiCad's group bus label says
    schematicDirectives.ts a net's directives (brief 166, S3): a differential pair's halves read from names, partners ranked,
                    a pair or a length added to or taken from the board's routing rules, the words a tag on the wire says
    schematicExport.ts what the schematic is exported as (brief 120): the formats, what each is for, the
                    file each writes, the export's name
    pcb.ts          pads in board coordinates, open connections (ratsnest), fabrication rules
    pcbTeardrops.ts teardrops as a board setting: KiCad's parameters, checked (brief 151)
    pcbStitching.ts via stitching: the spec, its marked free vias, what the native job is given (brief 151)
    pcbGraphics.ts  the silkscreen and the mask (brief 155): graphics on four layers (a mask graphic is an opening),
                    checked; the mask settings; a graphic's box, move and words; silkscreen too fine to print; a graphic on a
                    side the stack makes no silkscreen or mask for
    pcbStack.ts     the stack layer by layer (brief 156): 1–10 copper layers with weight, use and display colour, the
                    dielectrics, each side's mask and ink; resolved from the four old fields when a board says nothing more
                    (so its identity is unchanged), checked, merged with a patch, written out whole for an editor
    pcbOutline.ts   the board's shape (brief 159): rounded corners, an outline of its own inside its box, cutouts; checked,
                    as rings for drawing, circuit-json and 3D; onBoard; each corner of an outline of its own rounded by its own
                    radius, an outline drawn anywhere fitted to the box of its cut (brief 161)
    pcbMove.ts      everything on a board moved by one offset: what an outline drawn anywhere does to it (brief 161)
    pcbPadOverrides.ts a pad's own solder mask and paste (brief 159): by part and pad number, checked, patched, in words
    pcbDrawing.ts   the fabrication drawing (brief 159): the outline dimensioned and the notes of what the board says;
                    which graphics are the generator's
    pcbScopedRules.ts rules scoped to nets, two net classes, layers or an area (brief 159): checked to tighten, in words;
                    hasNativeRules (whether KiCad's rules must judge an edit)
    pcbAlign.ts     aligning and distributing components by their courtyards (brief 159); a placed part's box
    pcbZoneLabels.ts where a region writes its net (brief 168): an island's point farthest from its edges (polylabel)
    pcbDrcCopper.ts which of the board's tracks, vias and pads a KiCad violation names, by position, net and layer (briefs 158, 170)
    pcbDrc.ts       KiCad's rule check as people read it (brief 158): a violation, its rule in words, its items and their
                    kind and layer, what it measured; which board a result is of (its key), violations grouped by rule
    boardCircuit.ts the board as a routing job and as circuit-json (for the EDA core)
    boardFiles.ts   the board's parts list and positions as CSV
    templates.ts    parametric mechanical part templates
    joints.ts       joints = mates that keep one freedom; forward kinematics (poseAt); kinematics (what each joint carries,
                    worked out once for a robot) and posedParts (only the parts a pose moves — and, from the pose before,
                    only what the joints that changed carry, every other part keeping its object)
    motion.ts       motions = joints over time: keyframes, interpolation, sampling, speeds
    motionChecks.ts what is wrong with a motion without simulating it (limits, speed, loop)
    ik.ts           inverse kinematics of one limb, solved numerically on the robot's joints
    controls.ts     controls (what the robot can be told: a motion, one motor, stop, a command a board
                    handles) and connections (how commands reach it): names, what each does in words
    extensions.ts   extensions (brief 133): the apps and tools made for one robot — their names, what starts
                    a file (a script by its interpreter, a program as it is), what a button does in words;
                    their files are on disk in the project folder, never in the project document
    flow.ts         a motion told as a flow (briefs 38, 197): its lanes, the actions live at a time (one a lane), how far
                    through one is, overlaps refused, the code an action points at
    groups.ts       the five standard groups (brief 48): what each is, the group of a part, the
                    check that a kind of wire says how it bends
    drive.ts        a frame of the robot driven in the physics engine; the robot at rest (atRest); a point held (DriveGrab)
    elastic.ts      the elastic band a person holds the robot by (brief 198): its stiffness, damping and limit, the force
    motionTrace.ts  the trace of a motion (brief 199): the tips of the limbs it moves, their paths over a run, a path read at a time
    routes.ts       the route of a wire: places on other parts, in order, and the line laid
                    through them (straight runs, corners as arcs)
    wires.ts        a wire as a thing of its own (brief 58): what its kind looks like, how long it
                    is (given, or what its route needs over the travel of the joints it crosses),
                    its facts, what is wrong with it as laid
    wirePhysics.ts  a wire as a chain: it keeps its length, hangs, bends no tighter than it may, is
                    held at its ties and kept out of the solids (how it lies in a pose)
    distanceField.ts a solid as a grid of distances to its surface: what a wire is pushed out of
    meshField.ts    a point against a solid's mesh: inside or not, how far, the nearest surface
    wireClash.ts    a wire against the solids: where it runs through one (its ends excepted:
                    they are connections), and mending a roughly laid route (settle)
    constraints.ts  mates hold: what holds a part, and the one way it can still move
    interference.ts which pairs to test, relative poses, how a clash is worded (no kernel)
    diagnostics.ts  issue identity, what appeared / was resolved, the diagnostics log
    jobs.ts         a background job as the window and agents are told about it (brief 154)
    solidShape.ts   any module as a feature list (catalog shapes → solids)
    facePort.ts     a face of a solid in words, and as a mounting point (port)
    mjcf.ts         the robot as a MuJoCo model: bodies from rigid mates, hinges from joints
    samples/hexapod the reference robot, built by code (section 6c)
    build/          what it takes to build the robot (briefs 94–99, 174): plan (the five steps — buy, make,
                    boards, assemble, apps — read from the design), make (the made parts by shop and material,
                    each with its route; the bench work after the machines and its tools), boards (every board:
                    what is soldered on and how, its rails and test points, its controllers; the bring-up
                    checklist), assembly (the order the sub-assemblies give, alike ones as one stage with their
                    kits; the written steps resolved), program (how each controller is programmed: built in,
                    copied, or the maker's tool), status (each step and each phase of a board in words), layout
                    (the build folder, file by file), machines (the made parts against the workshop: each shop's machine, the
                    parts that do not fit it, its calibrations), shopping (the list as CSV, PDF and a page to print), pdf
                    (A4 text and rules in Helvetica), readme (the words that go with the files: README, the
                    assembly guide, a board's bring-up, the bench work)
    shops.ts        the shop a made part goes to (brief 174): the machine its shape comes from — a process, and for
                    a machined part the first step of its route (milled or turned)
    processGuides.ts the rules a part is designed by, per shop (brief 174): 3D printing, laser, milling, turning,
                    sheet metal — rules with ids, the heat-set insert table, sources; what the window shows under a
                    shop and get_process_guide gives an agent
    processChecks.ts what a made part asks of its shop that the shop cannot do: a thread tapped into a print, a fit no
                    step makes, class f on a print, a hole a laser cannot cut
    workshop.ts     the person's workshop (brief 174): a machine — printer, laser, mill, lathe — with what it holds,
                    validated; which machine a shop's parts are made on; whether a box fits it (flat, only upright,
                    not at all); a printer's calibration per material and what it comes to for the slicer
    gauge.ts        the calibration gauge: its holes and pegs, where each sits, and the plate as a feature list
    printing.ts     a printed part's settings as numbers (brief 183): the face on the bed, layers, walls, infill, supports —
                    validated, in words; a box and a binary STL turned onto the bed
    slicing.ts      the words to and from the slicers — PrusaSlicer and OrcaSlicer (SlicerCore, coreOf): a printer's profiles by name,
                    the printers of a vendor bundle, a part's settings as each slicer's options, a calibration as PrusaSlicer's one XY
                    number with what stays off and as OrcaSlicer's two, the time and filament a sliced file states, a slice as the
                    window and agents are told of it
    orcaProfiles.ts OrcaSlicer's own profile files read (<Vendor>.opc, its format 2): a vendor's printer models and presets, a
                    model's printer profiles with the bed and plate each inherits, the print and filament profiles that go with one
        printerLink.ts  how a sliced file reaches a printer: a kind of link as data (PrinterLinkSpec: what it is, how its printer is reached,
                    the key it asks for, the fields it holds) — the app's own kinds (folder, PrusaLink, OctoPrint, Moonraker) and
                    those the installed add-ons bring, put in effect (setAddonLinks); a link held to its kind's fields and to the
                    local network; a stored link of a kind whose add-on is not installed, kept
    addons.ts       add-ons, the pure half (brief 200): the manifest and a source's index, validated; what an add-on brings as
                    data (AddonProvides); what the window and agents are told (AddonsState); the kinds of link in effect
    discovery.ts    the printers of the local network (brief 185): the multicast DNS question, and the answers read —
                                        the kind of interface, its name, where it answers (a printer that answers as PrusaLink and as OctoPrint counted
                    once). A printer that shows itself its maker's own way is found by its add-on
    package/        the project as a package (section 6d, docs/project-format.md): format (the manifest, paths,
                    how JSON is written), pack (project → files: the layout of the standard), unpack (files →
                    project, by what each file holds), folders (what each standard folder is, in words)
    windows.ts      the windows of the studio (brief 115): what a window of its own shows (a place, or one
                    source file), the name of that view, and in which window a place is shown
    robotView.ts    how the robot is drawn in the 3D view (brief 135): the projection and the display style —
                    window state, cleaned of anything that is not one of them
    making.ts       how a made part is made (brief 137): the kinds of step of a route, the forms of stock,
                    manufacturing data validated as a whole, and what a part leaves unsaid (no material,
                    no route, no stock, a thread no step cuts, a sheet that is not as thick as the part)
    solid.ts        the feature list a solid is made of (schema + validation, no kernel)
    meshCodec.ts    binary mesh format shared by the server and the 3D view
    drawing/        the manufacturing drawing of a made part, pure: tolerance (ISO 2768-1 classes,
                    ISO 286 classes as limits, validation), views (which views and from where, where
                    the section is cut), bores (holes and bosses out of the kernel's cylindrical
                    faces; which tolerance finds which), holes (the hole table), layout + sheet +
                    titleBlock + dimension + hatch (the A3 sheet as marks), svg / pdf / dxf (the sheet
                    as a file), outline (the flat DXF a laser cuts by), checks (a made part without a
                    general tolerance), thread (metric threads: coarse pitch and tap drill)
    library/        the standard board components (brief 134): electrical (the families and converted footprints of
                    library/electrical, typed), values (IEC 60063 series; "4k7", "100n" read and written), standard
                    (a choice of package, value and rating ↔ its id "std.r.0603.10k.1pct" ↔ its module — made from
                    the id, never listed), body (the 3D body from a package's dimensions), picture (the same as an SVG);
                    and the libraries as packages (brief 148): packages (the format: manifest, index, the packages in
                    effect), assemble (a package from its manifest and files, checked for form), builtin (the packages of
                    library/, built in), check (every part a package makes through the module gate; the address of a
                    source), bearingData (a series of bearings as data, validated), bearings (every bearing as a part: by
                    id, by designation as makers write it, by the room there is), fastenerData (a family of fasteners
                    as data, validated; the thread table), fasteners (every fastener as a part: by id, by its standard
                    or kind and its size as people write it, by need), browse (brief 149: a library as it is looked
                    through — its groups, the parts of a group or of a search a page at a time, the library a part comes
                    from), partDrawing (the dimension drawing of a part from its own data: a view along its axis and one
                    onto its end, its sizes under their letters — marks of drawing/), index (libraryModule: where every
                    lookup of a module ends; the catalogue searched together with the libraries)
    catalog/        built-in module library (motors, electronics, hardware; its bearings and fasteners are the libraries'
                    popular sizes — only what no standard's table holds, such as standoffs, is written by hand)
  server/      Node only (no Electron imports). Owns the live project.
    store.ts        ProjectStore: state, undo/redo, autosave into the project's package, user library
    package/        the package on disk: PackageFolder (reads a folder, writes the files that changed),
                    locate (by what a file holds: a project.rsproj, a folder, a .robotstudio export or an older file → the folder),
                    archive (a plain zip, written and read)
    http.ts         HTTP server on 127.0.0.1: POST /mcp (agents) + WS /ui (the UI)
    mcp.ts          MCP tool definitions — thin wrappers over commands/queries
    mcp/            one tool file per domain (firmwareTools.ts is the model to follow)
                    standardTools.ts: list_standard_components, standard_component
                    projectLibraryTools.ts: list_project_modules, update_module, remove_module; pcbHoleTools.ts:
                    set_pcb_mounting_hole, remove_pcb_mounting_holes (brief 170)
                    kicadLibraryTools.ts: search_kicad_symbols, get_kicad_symbol, add_kicad_symbol (brief 166, S3d)
                    componentTools.ts: search_kicad_footprints, define_component (brief 166, S3e)
                    schematicWriteTools.ts: write_schematic_page, review_schematic_sheet (brief 196); electricalReviewTools.ts:
                    review_electrical (brief 196, B)
                    designBlockTools.ts: list_design_blocks, get_design_block, save_design_block, place_design_block,
                    remove_design_block (brief 166, S3f)
                    bearingTools.ts: list_standard_bearings, find_bearing; fastenerTools.ts: list_standard_fasteners,
                    find_fastener; libraryTools.ts: list_libraries, install_library; libraryBrowseTools.ts: get_library,
                    list_library_parts, get_dimension_drawing (and what get_module says of a part's library)
                    addonTools.ts: list_addons, install_addon, remove_addon (brief 200)
    Approvals.ts    agent requests that wait for the user's yes/no
    windows/        WindowService: which places and files are in a window of their own (every connected
                    window says what it shows), where a place is shown when somebody asks for it, opening /
                    closing / putting back a window through the shell's hooks (section 5d)
    diagnostics/    DiagnosticsService (runs the analyzers after every change — keeping the answer of each whose
                    inputs did not change, Analyzer.depends — as a background job, logs, tells
                    agents) and its analyzers: RuleAnalyzer, InterferenceAnalyzer (kernel),
                    JointSweepAnalyzer (every joint through its travel). New analyses are
                    added here as an Analyzer. MotionSweep plays a motion through the
                    solids on request (check_motion). BoardAnalyzer: the board's copper
                    against the fabrication rules. ToleranceAnalyzer: a tolerance that no
                    longer finds its hole on the solid.
    samples/        SampleService: the packages of `samples/`, opened as copies; the generator that writes the
                    hexapod's package from its code (shipped.test.ts checks the two agree)
    recent/         RecentProjects: the projects opened lately (recent.json in the data folder),
                    what each holds (read from its package without opening it), opening and
                    forgetting one; Thumbnails: a picture per project (thumbs/ in the data
                    folder) — the Home page's data
    settings/       SettingsService: the person's own settings for every project (settings.json in the data folder, brief
                    180) — checked whole, written whole, told to the windows; the one place that will hand them to an account
    wires/          WireService: how the wires lie in a pose (laid by physics, taken there in
                    stages) — worked out once per wire for what its shape depends on, and kept
                    (brief 69) — that against the kernel's meshes of the parts (check), their
                    shapes for the window (the ones laid so far: it asks again for the rest), and
                    mending a route (settle); WireQueue: the wires waiting to be laid or measured —
                    a portion of about a second at a time on the compute threads, a wire asked for
                    by name first, what nobody wants any more dropped; WireAnalyzer in
                    diagnostics/ reports what it finds after every change
    sim/            SimEngine: MuJoCo. The only file that may import @mujoco/mujoco.
                    DriveService: the robot driven live (Controls → Physics) — ticks the
                    engine, sends frames to the window; DriveApi + worker + DriveClient run
                    it in a worker thread (`sim-worker`), in the server's thread without one.
    eda/            the EDA core (tscircuit) behind EdaApi: sidecar (loads eda/index.mjs),
                    route (board → autorouter → our copper), Eda (check / Gerber / KiCad),
                    worker + EdaClient. The only folder that knows which packages answer.
    board/          BoardService: autoroute, design-rule check, fabrication and KiCad export
                    BoardRobot: the boards in the robot kept as their PCBs are (brief 181) — built by the kernel as a background
                    job once no window shows the PCB place, or when asked; stored without an Undo step (ProjectStore.amend)
    kicad/boardGraphics.ts the board's silkscreen, mask openings and mask settings written into every native board
                    (nativeFootprintBundle), in KiCad 10's own words, with a stable UUID per graphic
    zones/          KiCad's own fill: provider (a private native board, the fixed pcbnew bridge — zones, keepouts,
                    teardrop parameters, free stitching vias, the stitching grid —, kicad-cli refill and DRC),
                    ZoneFillService (one fill or stitching job at a time, committed only to an unchanged board)
    kicad/          KiCad 10 headless (KicadService: ERC, DRC with parity, the fabrication package).
                    KicadLibraries: KiCad's symbol and footprint libraries where KiCad installs them, indexed once in the
                    background, searched; a footprint read from a KiCad project's fp-lib-table or KiCad's (brief 166, S3d);
                    KicadSchematicImport: a .kicad_sch opened — kicad-cli's netlist, the sheet files, built in the compute worker.
                    components: a component defined from nothing as it would be — its footprint read, what does not fit said —
                    and saved as one step (brief 166, S3e); KicadLibraries also searches KiCad's footprints.
                    schematic: the project as .kicad_sch pages; sheetWires (a page's drawn nets
                    as KiCad wires, junctions and a naming label), sheetNotes (what a page draws beside the circuit — notes, lines, arrows, rectangles — and its title block, as KiCad
                    items), sheetBuses (a page's buses and bus entries and its group bus labels, put into the page), ErcService (KiCad's ERC of the whole schematic as a job, kept, told to the windows), sheetPictures (a part's picture as
                    a sheet image); carrierSchematic (the carrier's mating contacts, for parity);
                    schematicExport (the Export dialog's job: a new folder in the destination, the
                    KiCad schematic, and what kicad-cli draws from it)
    blocks/         DesignBlocks: the design blocks kept on this computer, one JSON file each in the data folder's blocks/; saving
                    the open project's symbols as one, placing one (brief 166, S3f). The only code that touches those files.
    threads/        WorkerHost + serve: a heavy engine in a worker thread (kernel, EDA, physics, compute):
                    one request at a time, its time limit running from when the worker starts on it; a
                    request that runs too long fails alone, those waiting go on with a fresh worker
    jobs/           Jobs (brief 154): the server's background work — keyed jobs that supersede or queue, debounced,
                    with progress and a way to stop them; broadcast to the windows ("jobs"), listed over MCP
    compute/        ComputeApi: pure computations too heavy for the server's thread (a wire's distance field, wires laid
                    and measured a portion at a time, a KiCad schematic built as a project), in worker threads
                    (`compute-worker`: up to four for the wires, let go when idle), in the calling thread without one
    kernel/         Open CASCADE behind KernelApi: occt (loader), evaluate (features →
                    shape), Kernel (build / export), drawing (views by hidden-line removal,
                    sections, how far each cylindrical face runs), worker + KernelClient
                    (worker thread). The only folder that may import replicad.
    solids/         SolidService: derives and caches solids, serves meshes by hash,
                    STEP import, STEP / STL export. DrawingService: the drawing of a part
                    (kernel views → the core's sheet), written as SVG / PDF / DXF, and the
                    flat outline of a sheet part
    slicer/         The slicers behind SlicerService (briefs 183, 185): releases (the pinned downloads), SlicerLocator and
                    SlicerInstaller (either slicer; to disk as it arrives, unpacked only when size and SHA-256 match), program (what
                    a slicer is to the service: vendors, printers, choices, slice), PrusaSlicer (the only file that starts it:
                    profile queries in a prepared data folder, a slice, the generic profile), OrcaSlicer (the only file that starts
                    it: its profile files read, a slice through presets of a data folder of our own, the bed plate named),
                    SlicerService (status of both, install and slices as jobs, a printer's profiles found and checked in the
                    slicer they name, results kept until the app closes)
        printer/        PrinterService: the current slice of a part handed to its printer — copied into a folder, uploaded to
                    PrusaLink, OctoPrint or Moonraker on the local network, or handed to the driver an add-on brings for its kind
                    of link; the key a printer asks for kept in printer-keys.json of the data folder, never sent to a window or an
                    agent; standInCert (a throwaway certificate for the tests' TLS stand-ins); discover (asks the local network by
                    multicast DNS who is a printer, and each installed add-on that finds its maker's printers)
    addons/         AddonService (brief 200): what is offered (the folder beside the app, the addresses the person added), installing
                    — every file held to its manifest's size and SHA-256, written beside and swapped in, the old version back when
                    the new one cannot be loaded —, loading (the module imported, activate(host) called, its drivers held to what
                    its manifest declares) and taking out; host.ts is the host contract: the only way an add-on's code reaches
                    the studio. The only code that loads an add-on
    workshop/       WorkshopService (brief 174): the machines of this computer's workshop and a printer's calibrations,
                    kept in workshop.json of the data folder (replaced, never edited in place; emits "change"); the
                    calibration gauge as an STL through the kernel
    build/          BuildService: writes the build folder, one folder per step — the shopping list, made
                    parts through the kernel and the bench work, every board through the EDA core with its
                    bring-up checklist and its controllers' sketches and compiled programs, the assembly guide,
                    the apps' files — only into a folder it made, removing only what its own manifest
                    (build.json) says it wrote
    serial/         SerialMonitor: arduino-cli's `monitor` on the port the person chose; agents read only
    python/         RunService (the Run console: a Python file run here, a Linux controller deployed over
                    SSH, a program of an extension), interpreters (the computer's Pythons), sourceTree (a
                    controller's files in a run folder), hosted (a program started so that its console is
                    hidden and its own windows show; ending it with everything it started)
    library/        LibraryService: the library packages a person added — sources (addresses of an index), what each
                    offers, fetching a package, checking it whole, keeping it in the data folder (library/packages) and
                    putting it in effect (brief 148). The only code that reaches the network for a library.
    extensions/     ExtensionService: an extension's files in the project folder (taken in as texts, files,
                    a folder or a zip — checked before anything is written), what is on disk, and pressing a
                    button: asked once for each extension of a project on this computer
                    (trusted-extensions.json in the data folder). The only code that touches those files.
    language/       clangd behind LanguageService: ClangdClient, LanguageWorkspace (source mirrors),
                    CompilationDatabase, requests (kind → LSP request), results (LSP → our shapes),
                    applyRename (one Undo step)
    firmware/       arduino-cli: releases (pinned downloads), CliLocator, CliInstaller,
                    ArduinoCli (process wrapper), SketchWorkspace, CompileOutput,
                    FirmwareService (orchestration only)
  main/        Electron shell: starts the server, opens the windows, native dialogs. windows.ts: the main
               window and one for each place or file taken out of it (the same page, loaded with what it
               shows in its address); layout.ts: which windows were out and where, kept in windows.json
               of the data folder, and the geometry of putting a window on a screen (pure, tested).
  renderer/    React UI. A *client* of the server over WebSocket. Holds no authority.
    src/app/        App (the window's composition — the main window's, and a window of its own's),
                    workspaces.ts (the eight places, and control mode), shortcuts.ts
    src/state/      store.ts (zustand), api.ts (the WebSocket client; reads from the address what this
                    window shows), popups.ts (a window of its own in a plain browser, where no shell makes one),
                    settings.ts (useSetting / settingNow: a setting as it is in effect here; setting the person's or the project's)
    src/shell/      BackgroundWork (the server's background work: in the bar at the foot of PCB and Code, in the
                    corner elsewhere; every job on a click, brief 154), TopBar (project, the places by name, pills, theme; barRows — one row or two, by the room measured), WindowBar (the bar of a window of
                    its own), ProjectMenu, Pills (health — or reconnecting, in its place —, agent), InsightPanel (what the pills
                    open: problems, agent activity, parts list), Toasts, ErrorBoundary — the frame around
                    every place
    src/features/   one folder per thing the window does:
      robot/        the 3D view: Assembly3D, RobotDock (its few tools, "Pose", "Details" of what is
                    selected, and what a picked face is), ViewOffset (keeps the robot clear of the
                    outline — never of the Details panel, brief 129), RobotMenu + menuItems (the
                    right-click menu of a part, a sub-assembly or the view; the outline opens it
                    too), mover (what the selection may move),
                    facePick (pick mode: the face under the cursor, the picked face),
                    JointMover (useBodyDrag + bodyTravel: drag a part by its body;
                    JointHandle: the ring), GroupMover, CameraRig, PartObject, Wires (the wires as solid
                    meshes, a bunch of 48 each — written again in place where a wire moved, and only that
                    stretch sent to the graphics card), useWireShapes (asks the server how the wires lie once the pose is
                    still; carries them along by their ties while it changes) on wireCarry (a wire carried by its
                    parts — pure —, WireCarrier, which carries a wire again only when its shape or one of its parts
                    is another object, and heldAfter: what the window holds of the server's wires after an answer — a wire keeps the shape it had, with where its parts stood then, until its new one comes), partsById (the parts of the robot by id, once for a list), Breadcrumb (the bar over the view: where
                    you are in the robot and, behind a line, ViewModes + viewIcons — how it is drawn, brief 135, and where it looks from: the cube's dropdown, brief 192),
                    projection (the view's two cameras: where it stands is told as a direction and a
                    distance, so a view passes from one projection to the other without a jump)
                    keys/ (brief 144): keymap (every key of the 3D view, SolidWorks' among them — the one
                    table the window acts by and the list of keys is drawn from), orient (standard views,
                    turning, moving, Normal To — pure), ViewKeys (in the canvas: eases the camera there; Tab /
                    Shift+Tab under the pointer), robotKeys (what a key does), KeysSheet (the list, ?),
                    OrientIcon, viewBus (a key's camera move on its way to the canvas; where the pointer is)
                    cube/ (brief 190): cubeModel (the view cube — 26 regions, each face cut in nine tiles, drawn from a
                    camera's turn in perspective or parallel; pure), cameraPose (how this window's 3D camera stands, written
                    by CameraPoseSync in the canvas on a frame in which it moved), ViewCube (the cube as SVG: a click looks
                    from a region, a drag turns the view), ViewSelector (large around what the view looks at: Ctrl held, or Ctrl+Space)
                    pose/ (brief 175): PoseLayer (where the parts of a view stand right now — written onto their
                    objects, never rendered: a pose being shown, the gizmo's rigid move), PosePreview (listens to the
                    store and moves the parts; posesAt, shared with the wires: each pose worked out from the one before);
                    RobotWires (the wires following a pose, the only component that renders for one — and of the wires,
                    only those tied to a part that moved are carried or routed again); a `scope` on Assembly3D draws one sub-assembly or one part alone
                    PartCallout + partCalloutModel (pure) (an electrical part selected in the robot called out, standing on where the
                    pose layer has it — standsOf —; its way to the schematic, the PCB, its code, its details; brief 186)
                    batch/ (brief 175): batches (which parts of a view are drawn together — one module, one look — and what
                    a batch's numbers do when its parts come, go or move; pure), PartBatch (a batch in the scene: its
                    InstanceSet, each part told where it stands by the pose layer), hit (the part a hit belongs to: a copy
                    by its number, a part drawn by itself by its object); partEvents (what a click, a double-click and a
                    right-click on a part do, however it is drawn — on what a circuit board carries, the board's: pickedAs, brief 189); PartObject is the part drawn by itself — the one that
                    shows its mounting points, and those whose faces are picked
      wiring/       the schematic: WiringView (composition), wiringModel (the core's drawing of the
                    sheet with the theme's colours), SymbolBox (with a part's picture), NetLines (wires
                    with their hops), NetList, useSymbolDrag; WireEditor + useWireDrag + wireEdit (a
                    selected net's wires dragged segment by segment — pure where it can be, brief 114);
                    SheetNavigator (the groups, boards and sheets), SchematicListPage +
                    schematicListModel (a group or a board as a list — pure) + SheetThumbnail
                    (a sheet in miniature) (brief 106); SchematicMoreMenu ("⋮" at the end of the
                    bar) + SchematicExportDialog (formats, then the destination folder; brief 120);
                    useBoxSelect (a box drawn on the empty sheet selects), useSheetEditing (turn, mirror, copy,
                    paste, duplicate, select all, no-connect flags, labels — and the keys that ask for them),
                    sheetClipboard (what this window copied), sheetMenu + SheetMarks (what is wrong, where) (brief 150);
                    SheetNotes (a page's notes, drawn and dragged), navigatorMenu (the right-click menus of the navigator,
                    the page tabs, the System overview and the list pages), SchematicFind (Ctrl+F), SchematicNoteDialog,
                    SchematicNetDialog (a pin joined to a net by its name), SchematicRenameDialog, SchematicValueDialog
                    (a standard part's value changed in place) (brief 166); SheetFrame (a page's frame and title block),
                    SheetShapes (its lines, arrows, rectangles), SchematicFrameDialog, SchematicErcPanel + schematicErc.css
                    (KiCad's rule check, listed by rule) (brief 166, S2); SchematicErcSettings (its rules and pin map),
                    SheetDirectives (a net's tag on its wire), SchematicLengthDialog, SchematicRepeatDialog (brief 166, S3);
                    SheetBuses (a page's buses, their entries and names), SchematicBusDialog (brief 166, S3b);
                    SchematicSymbolDialog (a box's pins on its four sides, with the box as it will be) (brief 166, S3c);
                    SchematicComponentDialog (one of the project's own components changed whole) (brief 166, S3e);
                    DesignBlockPicker (the blocks kept, searched, the one chosen drawn as it will be placed) +
                    SchematicBlockSaveDialog + designBlocks.css (brief 166, S3f); SchematicUnitsDialog + schematicUnits.css (a box
                    split into sub-components; SymbolBox draws a part's bundle) (brief 166, S3g, brief 179); ElectricalReviewSection (the
                    design review at the top of the Check panel) (brief 196, B)
      code/         the Code place as a JetBrains-style IDE (brief 116): FirmwareView (composition),
                    model/ (pure: keymap — JetBrains' keys, lineAuthors — who changed which line,
                    symbols, match — popup matching), editor/ (Monaco: sources — one model per
                    file, CodeEditor, clangd — the query bridge, providers — every language
                    feature, diagnostics, useDecorations — gutter marks, useSourceModels, keybindings),
                    ide/ (codeStore — tabs, tool windows, bookmarks, history, authors; actions — every
                    action by name; MainToolbar, ToolStripe, ToolWindowFrame, EditorTabs, Breadcrumbs,
                    StatusLine, InspectionWidget, usePlaceKeys), windows/ (one file per tool window),
                    popups/ (Search Everywhere, Recent Files, File Structure, Find in Files, Rename,
                    Keymap), ProgramPanel + BuildOutput (the guided Program flow), code.css;
                    FileWindow (one source file in a window of its own)
      editor/       a sub-assembly or a part edited by itself in a window of its own (brief 175): EditorWindow (the 3D
                    view scoped to it; a part's details pinned beside it), PartDesign (the Shape tab: a template part's
                    dimensions, a feature part's list), editor.css
      windows/      tearOff (dragging a thing out of where it lives makes it a window: a place out of the
                    top bar, a file out of the file list; Shift+click does the same), windows.css
      board/        the PCB: BoardView (composition), BoardSheet (the drawing),
                    BoardToolbar, BoardActions (route / order), PartsTray,
                    useFootprintDrag, useRouting (copper by hand, with vias), boardMenu (the
                    right-click menu of the canvas: Properties are asked for there, brief 129),
                    copperHandles + useCopperPress (copper dragged where it lies with Select, its cursor
                    turned to the track), BoardCopperFields (a track's width, a via's size; brief 152)
                    BoardContext + details/ (the PCB's Details panel, brief 153: boardDetailsModel — tabs,
                    framing, a net's copper, pure —, pcbArt and copperArt — the pictures —, ComponentDetails,
                    CopperDetails, BoardSummary, PlacementFields, pcbDetails.css)
                    graphics/ (brief 155: the silkscreen and the mask — graphicsModel, what a tool draws of its clicks,
                    pure —, useBoardGraphics, BoardGraphicsArtwork on the sheet, BoardGraphicsPanel, BoardGraphicsDrawingBar,
                    graphics.css); three/BoardArtwork3D (the ink and the bare copper of an opening on the 3D board)
                    navigator/ (brief 156: navTreeModel — the nets by kind or net class, the components by kind or side,
                    pure —, NavTree — a group's head and its rows on one line, navTree.css), used by BoardNets, PartsTray and
                    BoardLayers; dialogs/StackupSettings + stackEdit (the stack edited row by row — adding, removing, one or
                    two sides, scaling — pure and tested) + stackEditor.css
                    PickFilter + pickFilter.css (the selection filter: what a click picks)
                    boardRegionPick (the regions under a point, picked by area, in turn — pure), BoardMeasure + measureModel
                    (the measure tool), dialogs/BoardAddDialogs (Add via, mounting hole), dialogs/BoardShape (the board's
                    shape on the Board page; brief 159); details/PadMaskPaste (a pad's own mask and paste),
                    dialogs/ScopedRulesSettings + scopedRules.css (Board setup's Scoped rules), BoardRuleAreas (an area
                    rule as a room), boardBoxSelect (the components a box takes — pure);
                    layers/ (brief 162: BoardLayerPanel — the current layer's own panel —, CopperLayerBody, SideSettings — a
                    silkscreen's ink, a mask's colour, this side only —, layerPanel.css; brief 163: layerView — single layer
                    mode and each layer's eye, pure —, LayerMenu — a layer's right-click menu); graphics/BoardMaskOpenings (a
                    mask shown alone: where it is open); holes/ (brief 164: drillModel — every hole and the drill table, pure —,
                    useBoardHoles — mounting holes picked and dragged —, BoardHoles — the drill map and their handles), and
                    layers/DrillLayerBody (the drill layer's Properties); outline/ (brief 161: outlineModel —
                    the outline as an editor holds it, pure —, useBoardOutline, BoardOutlineHandles on the board,
                    OutlineLayerBody in the panel)
                    SilkMarks (a footprint's silkscreen marks on the board, the Details picture and the library preview; brief 168)
                    three/ComponentCallout + calloutModel (pure) (the selected component called out in 3D; brief 169 — the card is three/Callout)
                    BoardRegionsBar + pcbRegions.css (the regions' state over the board: out of date, Rebuild regions, Auto
                    rebuild; brief 158); details/RegionDetails + regionModel + regionArt (a region's properties on a
                    double-click, with pictures); drc/ (the rule check: BoardDrcPanel, BoardViolations — the marks on the
                    board —, drcOverlayModel — where a violation's mark goes and what the view frames, pure; which copper it names is core/pcbDrcCopper —, drc.css)
      parts/        mechanical design (templates, kernel preview, custom parts)
      outline/      the robot's outline: treeModel (the rows: groups → sub-assemblies → parts,
                    pure), AssemblyTree (composition), GroupRow (with its eye), AssemblyRow,
                    PartRow, useTreeDrop (drag onto a sub-assembly or a group)
      add/          the Add dialog: AddDialog (the four kinds), CatalogPicker + CatalogFilters (groups, kinds and the
                    libraries) + CatalogList + PartRow (one row) + ModuleDetails (the picked part: 3D, or its
                    dimension drawing / footprint, brief 149), LibraryBrowser (one library opened: its groups, each
                    onto its parts; LibraryAbout), NewAssembly, NewDesign, NewControl (a control or a connection),
                    addModule
      inspector/    the sections a thing's details are made of, shared by the Details panel, the
                    Project place and the Add dialog: sections/ (HowMade, Program, WiredTo, Mating,
                    Pins, Wire, Drawing, Specs, Transform …), JointsPanel (every joint's slider),
                    inspector.css — each section loads it itself. The card that opened on a click
                    lived here; it is gone (brief 129)
      details/      the Details panel (brief 129): DetailsPanel (what is selected, when it is asked
                    for — in the 3D views and beside the schematic's stage), DetailsFrame (head,
                    tabs, body), PartDetails + tabs/ (PartOverview, Making — the Build tab — with
                    MakeIt — making it on the workshop's machine, its slice and the printer, brief 201 —,
                    SpecSheet, Wiring, Placement — the Hierarchy tab in the 3D places), PartHero (the part alone in 3D), Moves (a joint as a dial),
                    AssemblyDetails, SelectionDetails, NetDetails (a connection), blocks (block,
                    number tile, meter, group bar), detailsModel (which tabs a part has, what a
                    connection carries, numbers as words — pure), process (a picture and a line
                    per process; what is known of a material), details.css
      libraries/    LibrariesDialog (brief 148): the library packages in effect, the sources, and adding a package of a
      addons/       AddonsBody (brief 200): the Add-ons page of Settings — what is installed, what each source offers, one button each; addons.css
                    source with one click; libraries.css
      library/      ComponentTabs (the families and the catalogue as one row of the app's tabs, brief 140),
                    StandardPartPicker (one family: kind with its picture, surface-mount and through-hole side by
                    side → package → value and rating; shows the part's picture, symbol and footprint to scale),
                    FootprintPreview, KicadPartPicker (a part of KiCad's libraries: searched, its footprint chosen, the
                    symbol and footprint shown before it is added — brief 166, S3d), ComponentEditor (a component defined
                    from nothing or changed: pins typed or pasted, a footprint of KiCad's searched, the symbol and footprint
                    shown — S3e), useAnswer (asks the server, forgets a stale answer), library.css
      insight/      ChecksPanel, ActivityFeed, BomTable (what the InsightPanel shows)
      motion/       MotionView (the robot + the bar), MotionBar (the transport row), usePlayback (the clock;
                    shows a moment as a preview), motion.css; sequencer/ (brief 197): Sequencer (the gates, the
                    lanes, the poses, the time cursor, the links between them), ActionBlock (one action on its
                    lane), Gate (what starts and ends it), CodeCard (the code behind an action), sequencerModel
                    (the time scale, ticks, where a click lands, the joints' curves — pure), sequencer.css; trace/
                    (brief 199): MotionTrace (the trails in the scene, written in place every frame), traceRibbon
                    (a ribbon facing the eye, fading to its tail — pure)
      controls/     control mode of the Robot place: ControlsView, DeviceViews (keyboard, gamepad),
                    ControlList, useDrive (keys and a gamepad give their controls, as a preview),
                    usePhysics (the Physics switch: the server's drive follows the preview);
                    ControlOutline + ControlGroup (the controls and the connections as two groups
                    of the robot's outline, which open like the groups above them); grab/ (brief 198):
                    PhysicsGrab (a press on a part holds it by the band; in the canvas), GrabBand (the band,
                    its rings and how hard it pulls), grabModel (thickness, sag, colour — pure), grab.css
      agent/        McpDialog, ApprovalDialog
      build/        the Build place (briefs 94–99, 133, 174): BuildView (composition), BuildPanel (the five
                    steps, each opening onto what is in it — or the folder as files: FileTree; the build folder
                    and "Export all"), one sheet per step — BuySheet (each part with its picture), MakeSheet (composition: what to do next,
                    the shops, the bench) with make/ (brief 203: makeProgress — the path of the step and what to do now,
                    pure —, MakeNext, ShopSection, PartRow + PartSpec — a part a row, opened on a click —, ExportMenu,
                    BenchSection, ops — a step's icon —, make.css) and ShopRules (a shop's design rules, folded),
                    BoardsSheet (a card per board with its four phases on the app's tabs) with ControllerCard
                    (one controller: reuses code/ProgramPanel), AssembleSheet (the written steps as a line,
                    the kits by stage), AppsSheet (the apps by where they run, the console of what a button
                    started, the question before a first run) —, SheetHead (the head every sheet shares,
                    Fact, Tag), ToolCard (one extension as an app), ToolAvatar (its picture or icon),
                    useBuild, useExtensions (what the server knows of their files; pressing, removing),
                    build.css; workshop/ (brief 174): WorkshopDialog (the machines, the one picked in two tabs),
                    MachineForm, CalibrationForm (the gauge and what the caliper reads), GaugeArt (the gauge
                    to scale), MachineBar (a shop's machine under its head in Make: does every part fit,
                    what to tell the slicer), MachineArt (the machines drawn: printer, laser, mill, lathe, press brake,
                    board — brief 203), useWorkshop, workshop.css; SlicerForm (a printer's Slicer tab: install
                                        PrusaSlicer, or its maker, model, nozzle and profiles; the bed plate on it), LinkFields (how files reach it,
                    its key, and whatever fields its kind of link declares — an add-on's too),
                    SliceBar (under a printer in Make: the slicer and profiles, how many parts are sliced, Slice all;
                    SliceLine — a part's time and filament, Show, Send; useSliceOf), useSlicer
      project/      the Project place: ProjectView (composition), treeModel (the package's files as folders — pure),
                    FileTree, FolderIcon (each standard folder's own icon, brief 110), FilePreview (one file:
                    its overview, or the file itself), SourceView (the file
                    in Monaco: a source file edited, the rest read), codeOutline (what a source file holds —
                    pure), BoardThumb, useProjectFiles; views/ — one overview per kind of file (brief 109):
                    overviewOf (which view a file gets), blocks (the shared page, numbers, blocks, tags),
                    Project, Assembly, Joints, Wires, Motion, Nets, Schematic, Board, Targets, Code,
                    Controls, Connections, Extensions, Asset overviews and ModuleView (a part in 3D beside its sheet)
      home/         the Home page behind "Robot Studio" (brief 102): HomeView (composition),
                    StartActions (new / open / the samples), ContinueCard (the project open now),
                    RecentCard, AgentStrip, useRecent; goHome + snapshot (the picture of the
                    robot taken from the 3D view as the person leaves it), home.css
      settings/     the Settings place behind the gear (brief 180): SettingsView (the pages on the left, the page, All
                    projects / This project), settingsPages (the pages, in the top bar's order, then what the studio
                    connects to), SettingRow (one setting of the table: its control by kind, where its value comes from),
                    pictures (what a choice does, drawn), blocks (theme, how the robot is drawn, the code as the editor
                    shows it, the build's folders), ToolsPage (the programs on this computer), settings.css; the Workshop,
                    Agents and Libraries pages are the bodies of their dialogs (WorkshopBody, AgentConnection, LibrariesBody)
    src/ui/         shared controls, stable (useStable: a handler that never changes identity, for memoized drawings),
                    PartKindIcon (the small picture of a kind of hardware — servo, battery, camera …; brief 193),
                    PartThumb + partThumb.css (a small picture of a part in a list: its own picture, a standard component's, or
                    drawn in 3D; brief 203),
                    useSheetView (pan / zoom of a flat drawing), GroupIcon (a
                    standard group's icon in its colour), assemblyLabel ("Robot › Leg 1 › Foot"), Tabs + tabs.css
                    (the app's tabs, brief 140: the Details panel's and the Add dialog's), Spotlight + spotlight.css (the ring round
                    a thing shown from elsewhere on a flat drawing — a symbol, a footprint —, briefs 173, 186)
    src/three/      partPictures.ts (small pictures of parts drawn by one offscreen renderer, one a task, kept for the session; brief 203),
                    Callout + callout.css (a thing called out in 3D: the leader line, its dot and the card with its buttons — the PCB's
                    components and the robot's parts, briefs 169, 186), scene helpers, kernel meshes, theme.ts (the 3D scene's colours per theme),
                    tubes.ts (many round tubes as one mesh: what the wires are drawn with — a box for every tube, so that
                    where the mesh lies, which stretches of its buffers were written and what a ray meets are told
                    without going through every vertex)
                    instances.ts (one shape drawn many times: an instanced mesh for each kind of material and instanced
                    edge lines, on one shared buffer of matrices — what the parts of a robot are drawn with)
                    display.ts (the materials of a part's look in each display style), Studio.tsx (the
                    realistic display: its lights, its floor, the pass that darkens where surfaces meet)
    src/styles/     tokens.css (the only place colours are defined, once per theme), shell.css (the
                    frame: top bar, floating panels, dock), app.css (the places); new feature styles
                    live beside the feature (inspector.css, controls.css, flow.css)
```

### Rules that follow from this layout

- `src/core` must stay pure and deterministic. It may import `three` **only for maths**
  (Vector3/Quaternion/Matrix4). No rendering code, no I/O.
- **On disk the project is a package** (section 6d): a folder in the standard layout, named by its manifest
  `project.rsproj` (exported, one `.robotstudio` file, brief 157). Nothing of a project may be kept anywhere else — not in the app's data folder, not
  in the window. `src/core/package/pack.ts` is the one place that says which part of the project goes to
  which file.
- The **server owns the project**. The renderer never mutates its copy; it sends
  `dispatch(command)` and re-renders when the server broadcasts the new project.
  Optimistic local state is allowed only for in-flight gestures (dragging).
- Renderer files import each other through the `@/` alias (`@/state/store`), never by
  relative paths across folders, so a file can move without breaking its users.
- The renderer talks to the server **only** through `src/renderer/src/state/api.ts`
  (WebSocket). There is deliberately no Electron IPC/preload: the same UI runs inside the
  Electron window and in a plain browser tab at `http://localhost:5173`, which is how
  agents preview it.
- **Every window is the same page** (brief 115, section 5d). What a window of its own shows
  is in its address (`?view=place:schematic`, `?view=file:U1:main.ino`), read once in
  `state/api.ts` (`client.view`) and told to the server when the socket connects. In the
  desktop app windows are made by the shell, asked through the server (`window.open` →
  the `openWindow` hook) — never by `window.open` from a page; only a plain browser tab
  opens its own (`state/popups.ts`).
- **One `UiState`, shared by all windows — except the place.** `workspace` is the place of
  the main window; a window of its own keeps the place of its address. Everything else a
  window reports (`ui.update`) is sent on to the other windows. What lives only in the
  renderer's store (a joint being dragged, the selected net, an open panel) is that
  window's alone: if two windows must agree on it, it belongs in `UiState`.
- The MCP endpoint is **stateless Streamable HTTP** on `127.0.0.1` only, with Host/Origin
  checks. Do not bind to `0.0.0.0`, do not add remote access without the owner asking.

### Conventions (also what MCP clients are told)

- Units: **millimetres** and **degrees**. World is **Z-up**, right-handed.
- Rotations are Euler XYZ in degrees.
- Geometry primitives are **centred on their `position`**; cylinder / tube / extrude axis
  is local **+Z**.
- Part ids are reference designators (`U1`, `M2`, `B3`) and never change. Pins are
  addressed as `PART.PIN` (`U1.D13`), mechanical ports as `PART.PORT` (`M1.shaft`).
- Motors: output shaft along +Z, mounting face at z = 0.

---

## 4. How to add things (follow the path, do not invent a new one)

**A new catalog module** → add it to the right file in `src/core/catalog/` using the
helpers in `catalog/helpers.ts`. Give it specs, geometry, pins (with footprint positions)
and ports. It then works in every view and over MCP with no other change.

**A new capability** (e.g. "route a trace", "add a joint"):
1. extend the schema in `core/types.ts` (keep old project files loading — see
   `normalizeProject`),
2. add a command in `core/commands.ts`,
3. expose it as an MCP tool in `server/mcp.ts` with a precise description and zod schema,
4. build the UI for it,
5. add a check in `core/checks.ts` if it can be wrong; work that can take long runs as a job (section 5e),
6. give what it added to the project its file in the package (`core/package/pack.ts`, and the table in
   `docs/project-format.md`) — until then it is saved in the manifest's `settings`, lost by nobody but in
   no folder of its own,
7. update section 6 of this file.

**A new bearing, or a series of bearings** → it is data: add the rows, with the catalogue they were read from, to a file of
`library/mechanical/bearings` (`README.md` there says the columns) and run `npm test` — every part is made and put through
the module gate, and a series with a `plan` is held to ISO 15. Never write a bearing into the catalogue by hand, and never
type a size from memory: a row is read from a source that is named. A new *type* of bearing is a case in
`core/library/bearings.ts` (`shape`, `specsOf`) and a word in `BEARING_TYPES`.

**A new fastener: a size, or a family** → it is data, and it is converted, not typed. The families are described in
`scripts/library/import-fastener-tables.mjs`, which reads the tables of bd_warehouse and the FreeCAD Fasteners Workbench and
writes `library/mechanical/fasteners/*.json` (`npm run library:fasteners -- <bd_warehouse data folder> <FsData folder>`;
`README.md` there says the columns). Give the third reading — the standard's own table — through
`scripts/library/read-fastener-standards.py`, which writes `scripts/library/fastener-standards.json`: a table whose PDF has a
text layer is read there by script, a scanned one is entered as it was read from the page, each with its document and page.
A cell the third reading gives is the one the library has, the converter reports each cell it changes, and the tests hold
the library to it. Never write a screw, a nut, a
washer, a retaining ring or a pin of a standard into the catalogue by hand. A new *type* of fastener is a word in
`FASTENER_TYPES` (`core/library/fastenerData.ts`) and a case in `shape` and `specsOf` (`core/library/fasteners.ts`).

**A new library, or a new kind of library content** → a library is a package (`library/README.md`): a folder with
`library.json`, listed in `library/index.json`; one that ships with the app is also imported in `core/library/builtin.ts`.
A new kind of content (as the tables of bearings and of fasteners are) is a word in `HOLDS` (`core/library/packages.ts`), its reader in
`core/library/assemble.ts`, its check in `core/library/check.ts`, and the parts it makes in `core/library/index.ts`
(`libraryModule`, `searchLibrary`) — so that every lookup, the catalogue search, the project's package and the window find
them without knowing the kind. Its groups are a case in `core/library/browse.ts` (what the Add dialog and `get_library` list),
and the sizes its parts carry on their dimension drawing a case in `dimsOf` of `core/library/partDrawing.ts`.

**A new standard board component** (a package, a kind of capacitor, a family) → it is data: add it to
`library/electrical/families/*.json` with the KiCad footprint it uses, run `npm run library:footprints -- <KiCad's
footprints folder>` and `npm test` (`library/README.md`). Never add a resistor, capacitor or inductor to the catalog
by hand, and never draw a land pattern: it is converted from KiCad's library.

**A new parametric mechanical part** → add a template in `core/templates.ts`. It appears
in the Mechanical workspace and in the `create_parametric_part` MCP tool automatically.

**A new check of how a schematic page reads** → one file in `core/sheetReview/rules/` that implements `SheetRule` (an id, a line of
what it looks for, `check(view)` returning findings with a severity, a sentence, where and what they name) and one line in
`SHEET_RULES` (`core/sheetReview/index.ts`). Nothing else changes: the review, `write_schematic_page`, `review_schematic_sheet` and
the description agents read take it from the list. What a rule needs of the page's geometry goes into `sheetReview/geometry.ts`,
where the other rules and the placement can use it.

**A new rule of the electrical review** → one file in `core/electricalReview/rules/` that implements `ElectricalRule` (an id, a
title, a line of what it looks for, `check(view)` returning findings that name their parts, pins and nets) and one line in
`ELECTRICAL_RULES` (`core/electricalReview/index.ts`). It reads the design through the review's view (`electricalView`: each net's
kind, voltage and where that comes from, its sources and loads; each part's role and logic level) — what a rule needs that the view
lacks is added there, once, for every rule. Say what is assumed: a finding that rests on data the module does not state is `info`.

**Support for one maker's machine, or anything heavy that is not for everybody** → an add-on, not `src/` (principle 9;
`addons/README.md` is the standard). A folder in `addons/` with `addon.json` and plain `.mjs` on Node's own modules; what it
brings is declared in its manifest and driven through the host contract; `npm run addons` seals it; its tests load it by its
path, as the studio does (`src/server/addons/bambuLab.test.ts` is the model). **A new kind of thing an add-on can bring** (a
machine controller, a file format): a key of `AddonProvides` in `core/addons.ts` with its validation, a method of `AddonHost`
and its driver type in `server/addons/host.ts` (add, never change), the app's own service asking `AddonService` for the driver
as `PrinterService` does, and the window drawing it from what the manifest declares — no code of an add-on runs in a window.

**A new setting** → a row in `SETTINGS` and its default in `SETTING_DEFAULTS` (`core/settings.ts`): its page and heading, what it
changes in a line, its kind, `user` or `machine`, and `project: true` only if it is a convention of one design. Read it where it
acts with `useSetting` / `settingNow` (`@/state/settings`) — on the server `settings.inEffect(project.preferences)` — and draw a
picture of its choices in `features/settings/pictures.tsx` where one says more than the words. It is then on its page, over MCP
and in a project's `settings.json` with no other change. A setting nothing reads is not added. A place that gains its first
setting gets a page in `settingsPages.ts`, in the top bar's order; something new the studio connects to or drives (a printer, a
programmer, a robot reached over the network) gets a page under the line.

---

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
- **Eight places, each with its name beside its icon, always** (brief 39) — Robot,
  Motion, Schematic, PCB, Code, Parts, Project (brief 93: the project as its files, with a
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
- **Build is the order the robot is built in** (briefs 94–99, 174): on the left five steps —
  Buy, Make, Circuit boards, Assemble, Apps & tools — joined by a rail, each with its state in a
  few words and a dot (green ready, amber to do); the step that is open shows what is in it
  (its groups, shops, boards, stages, or its apps under where they run); or the same as the
  files of the build folder ("Steps" / "Files"); under them where the build goes and "Export
  all". On the right the sheet of one step: "Step n of 5", what it is, one sentence on where
  it stands, its export, and its content in titled sections — a shop, a board, a kind of app —
  each with its icon, a line of what it is and a count. Nothing is selected here, so no part
  card opens. A new thing a build needs is a section of the step it belongs to, or a phase of
  a board — never a sixth step without the owner asking.
- **Make says what to do next, then is told shop by shop** (briefs 174, 203). At the top a card names the one thing to do
  now and its button — the only primary button of the sheet —, over the path of the step: Described, Machines, Sliced, Files,
  each done, now or to come. Then a section for each machine — 3D printing, laser cutting, CNC milling, CNC turning, sheet metal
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
- **A board has four phases** (brief 174): Order, Assemble, Test, Program — the app's tabs,
  each with its number in the colour of its state; the card opens on the first phase that has
  something to do. The sentence of the phase stands under the tabs.
- **Assembly is steps, then kits** (brief 174): the written steps as a numbered line from
  first to last — title, the sub-assembly, the text, tools and the parts fitted as chips —
  then the kits by stage in the order they are built, alike sub-assemblies as one card. While
  nobody has written steps the sheet says so, and shows the kits.
- **A shop's machine stands under its head** (briefs 174, 203): in Make, each shop's machine and its slicing are one card.
  Its first row: the machine's picture, "Made on" and its name — a select when the workshop has several —, what it holds, and
  a chip each for whether every part fits (or how many are too large, or only upright) and for each material's calibration
  (measured green, estimated in the agent's teal, "Calibrate PETG" leading to the gauge); under it one line for each thing that
  is wrong — a part that does not fit (red), one that fits only standing on a smaller face (amber), a material the machine is not
  set up for. Without a machine the row says what adding one gives, with "Add a 3D printer" (the dialog opens on adding that
  kind). The **Workshop** is one dialog — a row above the build folder opens it, showing the machines' pictures —: on the left
  your machines as picture tiles and "Add a machine" as four picture cards (what each makes in a line); on the right a head with
  the machine's picture, name, size and marks (calibrated, slicer profiles, linked), then for a printer three tabs — Machine
  (the form, an icon on each field), Calibration (the gauge drawn to scale, how it is printed and measured, a field beside every
  size with how far off it is, the sentence for the slicer), Slicer. An estimate wears the agent's teal, a measurement green. A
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
  with "Look for printers on this network", which lists the ones that answer; a click takes one as the link. The Slicer tab opens with a switch of two — PrusaSlicer, OrcaSlicer — raised on the one in effect and marked "in use" on the one the printer's profiles are of; a slicer that is not installed offers to be, saying what that downloads; saving profiles under the other slicer changes which one slices the printer. A part sliced by OrcaSlicer wears the plate its file is for ("for a Textured PEI Plate"). Nothing
  the slicer offers is typed from memory: every list is PrusaSlicer's own answer.
- **What an add-on brings looks like the app's own** (brief 200). Settings → **Add-ons** (under the line, after Libraries): what
  is installed on this computer — name, version, what it brings, where it came from, Remove — and what each source offers, each
  with one button, Install; a line says that an add-on is a program. A kind of printer link an add-on brings stands in the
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
- **The tools of a place are a dock: one row under the work, and no line of text**
  (brief 81). In Robot: Pose (every joint's slider, on request), Pick faces, Fit — Move /
  Rotate / Snap only while the gizmo moves the selection, Details and Delete while
  something is selected — and, behind a line of its own, Controls. A face picked with
  Pick faces says what it is in a small card right above the dock. In control mode: Controls (to leave) and the Physics switch (on by default; it
  is nowhere else) — and, while Physics is on, behind a line, Grab and Stand up (brief 198) — and nothing more (brief 139): no line
  of what the drive is doing, no numbers.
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
- A new control has to earn its place: if it is not needed for most selections it goes
  under a fold or into a menu. No toolbar may grow past one row.

### 5c. The second redesign (briefs 35–41) — the mock-up, and what of it is built

`docs/ui-mockup-v2.html` is one file with no dependencies: open it in a browser, or
start the `mockup` entry of `.claude/launch.json` and open
`http://localhost:5180/ui-mockup-v2.html`. It works — parts can be clicked and dragged,
keys walk the robot. The owner accepted it on 2026-11-14 ("Yes, build it") and it was
built into the app the same day: section 5b describes the result, "Not built yet" in
section 6 lists what of the mock-up is still missing. What it proposes:

- **The robot fills the window.** A bar across the top holds the project, the places
  and health / agent / theme; panels float over the robot — the parts list on the
  left, a dock with the place's few tools at the bottom. No status strip, no always-open
  right panel.
- **Every place is named** (brief 39): icon *and* caption, at every window size. Below
  1280 px the bar becomes two rows rather than dropping a name.
- **It reads like a CAD tool** (brief 41): a line grid with its scale, the axes in the
  corner of the view, 3D / Top / Front / Side views, wheel zoom, small upper-case
  section labels, tabular numbers, hairline borders and tight corners.
- **Narrow windows keep the sheet free**: the parts list folds when a part's card
  opens; Connections (Schematic) and Program (Code) are panels opened from a button;
  Motion's flow spans the width.
- **Dark and light.** Every colour is a token defined twice (`:root` and
  `[data-theme=light]`); the agent's teal and the selection's blue keep their meaning.
- **Seven places**: Robot, Motion, **Controls** (new), Schematic, PCB, Code, Parts.
- **A part opens in two steps** (brief 36): a summary card (what it is, made or bought,
  three facts, how it moves) → "All details" (how it is made: process, material, fill,
  mass, files to export; the program on a board with its build state and the motions
  it runs; what it is wired to; numbers under a fold).
- **The joint sliders leave the default view**: "Pose" in the dock opens them. A part
  is still dragged on its joint.
- **Motion: a motion is a flow** (brief 38): what starts it → its steps → what repeats
  → what ends it. A step opens the code behind it; a motion says "In the firmware ·
  gait.h" or "Not in the firmware yet". Flow and Timeline are two views of one motion.
- **Controls** (brief 37): the keyboard and a gamepad are drawn with their links; a key
  or stick is linked to a motion or to one motor; "Test drive" plays it on the robot; a
  link shows the line it sends to the gait controller.
- The robot in the mock-up is a drawing that walks on the firmware's own gait formulas
  (`gait.h`, `kinematics.h` ported to the page); the app keeps its real 3D view.
- What it needs that the model does not have yet: input links (schema, commands, MCP
  tools), motions as flows with references into the code, a motion kind driven by a
  velocity command next to keyframes, firmware written from or linked to a motion, a
  light theme, gamepad input in the window.

### 5d. Several windows (brief 115) — what every feature must keep

Robot Studio opens as one window and stays one until the person takes something out of
it. What is built, and what has to stay true:

- **Dragged out, a thing becomes a window.** A place's tab dragged out of the top bar, or a
  source file dragged out of the Code place's file list, opens in a window of its own
  where it is let go — on any monitor. While it is dragged a small label follows the
  cursor and says when letting go will do it. Shift+click does the same without a drag.
  Agents: `open_window`, `close_window`, `list_windows`.
- **A window of its own has a bar, not the top bar:** what it shows, the project, the same
  pills (connection, health, agent), undo / redo, and "Back into the main window". One
  row at every width. It has no places: the main window keeps the map of the studio.
- **A place is in one window.** Taken out, its tab stays in the main bar — dimmed, with a
  window mark — and leads to its window (a click, or its number key, brings it forward).
  The main window leaves a place that is taken out (to Robot, else the first place still
  in it), and the last place cannot be taken out. Control mode goes with the Robot place.
- **A file's window is one more editor**, not the Code place: the Code place still shows
  that file (with a mark on its row), and both follow each other through the server.
- **The windows are one studio.** They share the selection, the board and sheet, the theme,
  the groups' eyes, the opened sub-assembly and the motion that plays — pick a servo in
  the Robot window and the Schematic window shows it. Each keeps its own place.
- **Going somewhere goes to where it lives.** "Open in Code", "Show" on a problem, a link
  to a place: asked from any window, the window that has that place shows it and comes
  forward. An agent's `set_ui_state` / `play_motion` reach the same window but bring
  nothing forward; `capture_view` of a place captures the window that shows it.
- **A piece of the robot is edited in a window of its own** (brief 175): a sub-assembly ("assembly:A3") or one part
  ("part:U1"), opened from its hierarchy or by an agent (`open_window`). Such a window is a piece of the Robot place and takes
  no place out of the main window; it shares the selection like every window, but which sub-assembly it is opened on inside
  its piece is its own. "Back into the main window" closes it and shows the thing in the robot: the sub-assembly opened, the
  part selected. A window whose thing is gone says so.
- **Closing puts it back; the layout is remembered.** A window of its own that is closed
  (or sent "Back into the main window") is the main window's again. Closing the main
  window closes all of them, and they come back with the app where they stood — also
  after the restarts of development (`windows.json` in the data folder). A window whose
  monitor is gone opens on a screen that is there.

For whoever adds a feature:

1. **Do not assume one window.** A component may be drawn in the main window or in a
   window of its own (`client.view`); the outline, the inspector and the dialogs float in
   both. Go to a place with `setWorkspace` / `openCode` from the store — never by setting
   `workspace` yourself: they route to the window that has it.
2. **State two windows must agree on goes through the server** (`UiState`, or the project).
   Store-only state is per window.
3. **A new thing that can be taken out** is a new kind of `WindowView` (`core/windows.ts`),
   its composition in `app/App.tsx`, and `tearOff(view, label, home)` spread on its
   element. The editor tabs the Code place is to get (the Code IDE brief) are taken out with the
   same `tearOff` and open the same `file:` view.
4. A new native capability of windows is a hook in `ServerHooks`, used through
   `WindowService` — the renderer has no IPC, and a browser tab must keep working.

### 5e. Background work (brief 154) — what every feature must keep

The window never waits for work, and the server's thread never does long work. Measure before and after: a change that
makes either stall is a defect (brief 28), and a stall is found by measuring, not by looking.

- **Budgets.** The window's thread does under ~8 ms of work per frame while something is dragged or hovered: a computation
  that grows with the design (connectivity, a ratsnest, checks, layouts) is cached by the identity of its inputs, made
  incremental or computed once per change of the stored project — never per pointer move. The server's thread never
  blocks for more than ~50 ms: computation goes to a worker thread (`WorkerHost` — the kernel, the EDA core, the physics,
  `ComputeApi` for pure functions), external tools run as child processes, and both are awaited.
- **Every long piece of work is a job** (`server/jobs/Jobs`): a key that names it (`pcb.fill:PCB1`, `pcb.edit:<session>`,
  `diagnostics`), a label the person reads, its progress (a share, or unknown) and what it is doing now. Starting a job of
  a key that runs **supersedes** it — the older one is aborted through its signal and its result is never stored — unless
  the work must not be torn halfway, which **queues** (`mode: 'queue'`: an edit being stored). Quick repeats are
  **debounced** (`debounceMs`): only the last runs. Work that the person may stop is `cancellable`.
- **No job is as large as the design.** Work that is done once for each of many things — a robot's wires laid, measured
  against the solids — is handed to a worker in portions of about a second (`server/wires/WireQueue`), each kept the
  moment it ends: a time limit is then for one portion, what is done survives whatever becomes of the rest, progress is
  real ("53 of 287"), whoever waits for one thing by name goes ahead of the queue, and a question is answered from what
  is there so far. A worker takes one request at a time and times it from when it starts on it (`threads/WorkerHost`):
  a request that runs too long fails alone. Try such work on a robot of thousands of parts before calling it done — as
  one job the hexapod's 39 wires took two seconds, and 387 long ones never finished.
- **Results are checked against their source.** A job works on a snapshot; what it stores is guarded by the revision or
  the physical source it started from (as fills, copper edits and checks are), so a superseded or stale answer is dropped
  and never shown as current.
- **Interactive previews coalesce:** one request in flight, the newest position waiting, older positions dropped
  (`NativeRouteClient`); a check of a preview is debounced in the window and superseded on the server.
- **What does not change is not worked out again.** Diagnostics keeps an analyzer's answer while its inputs
  (`Analyzer.depends`) are the same objects; native baselines (KiCad's DRC of the board before an edit) are kept per
  physical source and started while the person still drags; geometry of a pour is indexed once per polygon object.
- **The window shows it.** Jobs are broadcast to every window at most ten times a second; `BackgroundWork` shows the
  newest with its progress in the bar at the foot of the PCB and Code places and in the corner of the window elsewhere, a
  job that ends within 300 ms never shows, and a click lists every job with its time and a stop button where it may stop.
  Agents: `list_background_jobs`, `cancel_background_job`.
- **Drawings re-render only when what they draw changes:** a large SVG or 3D view is memoized, takes stable handlers
  (`ui/stable` `useStable`) and stable empty values (`NO_FINDINGS`, `NOTHING_CHANGED`), so a pointer moving over it updates
  a readout, not the drawing.

**The 3D view** (brief 175) — what keeps the Robot place fluid, and has to stay true:

- **A part is drawn once; a pose is written.** What draws a part is memoized and takes only what the part is and how it
  looks; where it stands is the pose layer's (`features/robot/pose/PoseLayer`), which tells whatever draws the part
  (`mount(id, put)`) the matrix it stands at — the part's own object, or its place among the copies of a batch. Whatever moves
  parts without storing — a joint dragged, a slider, a motion playing, the physics drive, the gizmo — goes through the layer
  (`showPoses`, `showMove`) and asks for a frame: no component is drawn again for it. Never pass a part's position as a prop
  of something that re-renders per pointer move, and never re-parent parts to move them.
- **Parts that are alike are one draw.** The parts of a view that are one module with one look are a batch
  (`features/robot/batch`): one instanced draw for each kind of material of the shape and one for its edges, whatever their
  number (`three/instances.ts`), so the draw calls follow the number of different shapes, not of parts. A part is drawn by
  itself (`PartObject`) only while it has to be: it shows its mounting points, or faces are being picked. So: a new way a
  part can look is a material in `three/display.ts` — it makes batches by itself — never a mesh per part; the part of a hit
  is asked of `partOfHit` (a copy has no object of its own: `userData.part` is only on a part drawn by itself, and a hit on
  a batch carries the copy's number); a hidden part is a copy in a batch that is not drawn, so the pointer still finds it;
  and anything new that is drawn once for every part (a marker, a label) is one more instanced draw, or it brings back a
  draw call a part.
- **The project keeps its objects.** What arrives from the server is told with the objects the window already has wherever
  nothing changed (`core/share.ts`), on the server too. So memoize on the piece that matters (`project.parts`, `project.mates`),
  not on `project`; a part that did not change is the same object, and a list nothing changed in is the same list.
- **A list draws the rows that changed.** The rows of the outline are memoized and ask the store themselves whether they are
  selected; handlers given to rows are stable. A state update in an effect that runs on every selection is asked only when
  something really changes.
- **Wires follow, as one mesh a bunch**: `RobotWires` alone re-renders for a pose, and a wire that lies as it did is not written again.
- **A pose costs what moved.** Where the parts stand in a pose is worked out from the pose before (`posedParts` on a
  `Kinematics` kept for the robot): only what the joints that changed carry, and every other part keeps the very object it
  had. Whoever follows a pose goes by those objects — the pose layer tells only the parts whose pose is another object,
  a wire is carried or routed again only when a part it is tied to is (`WireCarrier`), a tube that got the same list of
  points is not built — so never hand on a pose as fresh objects for parts that did not move, and never look a part up by
  going through the project's list (`partsById`). The wires' meshes keep a box for every tube: their bounds are those
  boxes put together (never `computeBoundingSphere`, which goes through every vertex), only the stretches that were written
  are sent (`addUpdateRange`, bounded by `sent`), and a ray is tried stretch by stretch (`rayHits`). A drag that follows the
  pointer by itself switches the view's own look under the pointer off for as long as it lasts (`setEvents`), or every
  pointer move is a ray through the whole robot. An answer of the server that comes in pieces replaces the wires it brings
  and leaves every other as it is shown (`heldAfter`): a wire is never dropped onto its route while its new shape is on the way.
- **The server's part.** Laying wires and testing them against the solids are jobs for the compute threads, a portion of wires at a time (`ComputeApi.layWires`,
  `clashWires`, `server/wires/WireQueue`; the shapes lie in shared memory, so a job copies none of them); the standing analysis runs in the physics
  thread. A command copies the project with `clonePlain`, not `structuredClone`.
- **Measured budgets** on the hexapod (480 parts, a sandbox with production React): a pointer move while a joint is dragged
  under 3 ms, a click on a part under 10 ms, a frame of the 3D view about a hundred draw calls and under 2 ms of the page's
  thread (106 draws with edges; 4,366 parts: 290 draws, 1.1 ms); a pose that changes — one joint, or a motion playing —
  a step under 1 ms and a frame that costs what any frame costs (4,366 parts, 387 wires: a step of 1–3 ms, the page's share
  of the frame 1.1 ms; a pointer move of a body drag 1.1 ms). A change that takes them back is a
  defect: count the draw calls of a view after changing what it draws (`docs/verification/robot-instancing-v1/`), and time
  a pose with old and new in one page (`docs/verification/robot-pose-v1/`).

### 5a. General

- Dark, dense, professional CAD/EDA look. Design tokens live in
  `src/renderer/src/styles/tokens.css`; use the variables, never hard-code colours.
- One accent colour for selection/primary actions, a second one reserved for
  agent/MCP activity so the owner can always see what an agent did.
- Every workspace has: a clear empty state that says what to do next, keyboard shortcuts
  for the frequent actions, and visible feedback for agent-driven changes.
- No modal dialogs for routine work. No layout jumps. No horizontal scrolling.
- **Undo and Redo belong to a place** (brief 191). Every change a window makes goes through the store's `dispatch`, which names the
  place in front (or the editor of its own); Ctrl+Z / Ctrl+Y step that place's history. A new place, or a new kind of window of
  its own, gets a history by being a place or an editor view (`core/history.ts`); a new kind of command an agent sends belongs to
  a place by `scopeOfCommand`. Never send a change to the server without its place.
- **Selecting a thing opens nothing** (brief 129). No card, panel or popover appears because
  something was clicked, and nothing that appears may move or resize the work behind it. A
  selection adds at most a few tools to the dock; what is known about the thing is shown when
  it is asked for — the dock's "Details", its right-click menu, a double-click — in a panel
  with tabs that lies over the edge of the view, visual rather than a list of fields. A new
  place does not get a card of its own because the others had one.
- **One way to move around, in every view** (brief 122): the wheel zooms; the wheel pressed and
  dragged pans — every flat sheet (schematic, System Overview, PCB) and every 3D view — wherever it
  is pressed, and never clicks or drags what is under it; the left button picks and drags. A flat
  view gets this from `ui/useSheetView`, a 3D view from `three/viewMouse` (`VIEW_MOUSE` on its
  controls): a new view uses them rather than handling the buttons itself.
- **The schematic's right-click adds** (brief 166). The empty sheet's menu opens with what can be added at that point —
  a resistor, a capacitor, an inductor, a catalogue component, a module, a note — and a part added so lands there (or as near
  as it can without covering a symbol or touching a pin); the view does not move for something already in view. A free pin's
  menu joins it to GND, a supply or a net by its name (`Connect to ▸`): that is how a power port or a net label is placed
  here. The navigator, the page tabs, the System overview and the list pages have menus of their own, Add first. A menu item
  that would make a menu long opens a submenu (`ui/ContextMenu` `submenu`).
- **KiCad's ERC is seen where it is** (brief 166, S2). Check (the dock, ⋮, the empty sheet's menu) opens a panel over the
  right of the sheet, where Details lies — one of the two at a time; the check runs as a background job on every page
  together, its violations are listed by rule, errors first, and marked at their pins on their pages while the schematic is
  as it was checked. A new kind of violation needs a word in `ERC_RULES`, not code in the window. How strict the check is
  belongs to the robot (the panel's settings, brief 166, S3): a new rule KiCad adds is a word in `ERC_DEFAULT_SEVERITIES`.
- **A part of KiCad's becomes the project's own** (brief 166, S3d). A symbol of KiCad's libraries, or of a schematic opened from
  KiCad, is made into a module of the project with its footprint: the project opens without KiCad, and nothing goes back to KiCad's
  files. What the studio cannot draw — a custom pad, a slot, a unit placed apart — is refused or said in words, never drawn as
  something else; a connection is never lost (an opened schematic's nets equal KiCad's, pin for pin).
- **A component is its pins by number** (brief 166, S3e). A component defined here joins each pin to the footprint's pad of
  its number; a pad without a pin cannot exist in the model and is left off the board — the window and the tools say so, and
  that a pin keeps it. A change to a component is one step for every part of it, and a pin it loses leaves its net, said
  before it is saved. Only a board component drawn as a box edits so: a module, a board or a motor is update_module's.
- **A part in several boxes is one part** (brief 166, S3g, brief 179). Its sub-components are a drawing: one part, one footprint, one
  reference, its boxes kept on its page inside one bundle that says so. Which pin is in which box is the module's or the project's
  symbol edit, never a copy of the part; where each box stands is the part's, from its first box, so what moves the part moves them all.
  Whatever reads a symbol's pins, strokes or bounds reads the whole part — `layout.units` is only for what draws or drags one box.
- **A design block is placed, never linked** (brief 166, S3f). Placing a block copies it into the project: its parts are the project's
  own, with designators of this project, and a change to the kept block reaches no project it was placed in. What it needs travels
  with it — the modules a project may lack, its supplies by name — and what it leaves out or cannot join is said, never guessed.
- **A symbol edit changes a drawing, never a module** (brief 166, S3c). Where a box's pins stand is kept per module in the
  project and applied by its lookup; the module, its pins' order and numbers (what KiCad numbers them by) and every
  connection stay as they are. Standard symbols keep their own drawing and turn instead — a connector too.
- **A bus draws, it never connects** (brief 166, S3b). A bus is a page's group of nets drawn as one line; a member's pins
  reach it through entries with its name instead of wires to each other, and KiCad gets a label of the name at each entry, so
  every piece stays one net. A net is on one bus of a page; a supply never is. A wire can take 45° corners (Shift+Space while
  drawing): the slant is drawn again between its bends, never dragged across itself.
- **A directive on the sheet is a rule of the board** (brief 166, S3). A differential pair or a length set from a wire is the
  board's routing rules — the record the PCB's router, tuning and checks read — never a second copy on the sheet; the sheet
  writes it on the wire, where it covers no symbol, label or other tag.
- **Right-click opens the context menu of what is under the pointer** (brief 123,
  `ui/ContextMenu`). What need not be at hand — rarer actions, settings — goes there instead of
  into a toolbar or a panel; the toolbar keeps what is used all the time. Whatever is added from now
  on puts its secondary actions in the context menu of the thing they act on.
- **Two choices are one button; more are a menu that explains** (brief 135). A setting with two values
  is one icon that a click switches, showing the value in effect. One with more opens a menu under its
  icon (`ui/ContextMenu`: an item's `detail` is a line under its name, `on` marks the one in effect),
  where every choice says in words what it does.
- **Tabs are the app's tabs** (brief 140, `ui/Tabs`): a name beside each icon, a blue line under the one in
  effect — as the top bar's places and the Details panel's tabs. A tab of another kind than the rest stands at
  the end of the row (`end`). A new row of tabs uses `Tabs`; it does not draw its own.
- **A switch that is on stands raised** (brief 142): the selected segment of a segmented control (`.seg`), a
  tool or icon button that is on, a chosen chip or card — `--switch-on-bg` (white in the light theme), the
  medium shadow `--switch-on-shadow`, its text and icon in `--accent`. Not a pale blue fill: that was the old
  look. A new switch takes these tokens; a tab keeps its line, a row of a list keeps its selection colour.
- **The rows of a form keep one grid** (brief 140): every step a label, then its control, 16 px under the one
  before; inputs and lists 34 px high; fields that stand side by side share the 10 px gap of the columns above
  them, so their edges meet one line. A dialog with a list of kinds on its left keeps one size while its kinds
  and tabs change: its fields scroll, the frame does not move under the pointer.
- **Regions are rebuilt when asked** (brief 158). An edit of copper never waits for KiCad to refill the pours unless the board
  is set to "Auto rebuild": the last fill stays drawn, lighter and hatched, and a bar at the top of the board says the regions
  are out of date, with "Rebuild regions" (B) and the Auto rebuild switch. Anything that changes copper or regions leaves them
  out of date this way; a new path that must be filled around before it is stored only does so on an auto board.
- **A rule violation is seen where it is** (brief 158). KiCad's check is a panel (Check, or the count in the status bar) and a
  layer of the board: the violating copper in `--pcb-violation` (Altium's green) — never in a layer's colour, which would hide
  it on that layer — a mark where the items come closest, and the rule beside the picked one. A new kind of violating item is a
  case in `core/pcbDrcCopper.ts`, which agents read too.
- **One layer is current, and the panel on the right is that layer's** (briefs 162, 163). The layer list and the status strip mark
  one layer; a click makes it current, a double-click opens its Properties, a right-click its menu, its eye shows or hides it.
  The layer panel shows what that layer alone has and does — never a setting of another layer beside it. Single layer mode
  shows the current layer as it is and greys everything else: whatever is drawn on the board belongs to a layer and is muted
  with `layers/layerView` when that layer is not the one shown. A new setting
  of a layer goes into that layer's own body in `features/board/layers` (or `outline/`), not into a panel that lists layers.
- **The board's outline is a layer, edited where it lies** (brief 161). Its corners, the + of its sides and its cutouts are
  handles while its layer is current and its panel open; a change to the cut never moves anything on the board — when the box
  moves, everything moves with it, the view too.
- **A region is picked where it lies, and the board's right-click adds** (brief 159). A click on a region's area where nothing
  else is picks it (again: the next region under it), the region under the pointer is outlined with its name, a double-click
  opens its properties, its right-click its own menu. The right-click of the board — and under a region's own items — adds at
  that point what a PCB has and a schematic need not: a pour, a keepout, a via, a mounting hole, text, a mask opening, a route,
  a measurement. A new thing a person adds on the board is one more item there, not a new toolbar button.
- **A scoped rule tightens, and KiCad judges it** (brief 159). A rule with a scope — nets, two net classes, layers, an area —
  asks more than the board's own rules, never less: the window's quick checks know the board's rules alone, so a looser rule
  would be refused by them before KiCad saw it. Every rule written for KiCad is built from checked pieces: one KiCad cannot
  read silently drops the whole file. A new kind of scope is a case in `core/pcbScopedRules.ts` and in
  `server/kicad/scopedRules.ts`, proved by a native test.
- **A selection is arranged as one step** (brief 159). Shift or Ctrl+click and a box drawn with Shift select components;
  dragging one of them moves all; the right-click of a selection aligns and distributes. Whatever acts on several components
  is one command (`pcb.place.many`, `pcb.align`), guarded by where each was, and a locked one refuses it by name.
- **The PCB navigator is a tree** (brief 156, `features/board/navigator`): each tab is groups — nets by what they carry or by
  their net class, components by kind or by side, layers as Copper, Silkscreen & mask and View objects — a group a head with
  its node, name, a line of what it holds and its count, folding open onto its rows on one line in the group's colour. A new
  list in the navigator is a grouping in `navTreeModel` drawn with `NavTreeGroup`; it does not draw a flat list of its own.
- **The stack is edited row by row** (brief 156, Board setup → Layer stack): from the top silkscreen to the bottom one, each
  row a band in its colour and as thick as it is; a click shows that layer's own settings on the right; + under a copper layer
  adds one, − takes an inner one out; Single-sided / Two layers / Multilayer and "Add 2 inner layers" change the whole. The
  board keeps its total thickness wherever it can.
- **The silkscreen and the solder mask are layers of the PCB** (brief 155): four rows under the copper in the Layers list
  and the status strip, each shown or hidden by its eye; a click makes it the layer drawn on. What is on them is drawn,
  picked, dragged, edited and locked as Altium does it, in the Silkscreen & mask panel and on the canvas; on a mask
  layer a graphic is an opening. A new kind of thing printed on a board or opened in its mask is a kind in
  `core/pcbGraphics.ts`, written by `server/kicad/boardGraphics.ts` — never drawn only in the window.
- **On the schematic, touching is connected** (brief 136). A pin that comes to rest on a pin, or on a wire, when its
  symbol is let go joins that net — the pins that will join are ringed while the symbol is dragged — and a wire or a
  label clicked while a connection is drawn from a pin takes that pin. So nothing may *look* connected that is not: a
  symbol that is only being added is put where none of its pins touches anything. Only a pin that is on no net yet
  joins by touch — two nets are never merged that way.
- **A two-terminal symbol turns** (brief 138): R turns the selected resistor, capacitor or inductor a quarter turn
  (Shift+R the other way), its right-click menu has the same. It turns where it stands; lying, it is written above
  and below itself. A connector turns too (brief 166, S3c); boxes of modules and devices keep upright.
- **A sheet is edited as in Altium** (brief 150). The left button on the empty sheet draws a box that selects — left to
  right what is wholly inside, right to left whatever it touches; Shift or Ctrl adds —, Shift / Ctrl+click toggles a
  symbol, and dragging one selected symbol moves the whole selection as one step, the wires drawn by hand between them
  with it. The right button pans (a right-click that does not move still opens the menu); the wheel pressed pans
  everywhere (brief 122). Keys: R turn, X mirror (left for right — its writing stays readable), Ctrl+C / Ctrl+V (at the
  pointer, onto any board's sheet) / Ctrl+D, Ctrl+A, Delete. A pin's right-click menu starts a connection from it and
  flags it "not connected" (an ×). Nothing a sheet shows may be other than it is: a pin resting on a pin or a wire it is
  not connected to is marked on the sheet with a ringed "!", as are the electrical checks of its parts and nets, and the
  dock counts them. A new editing action is a member of `useSheetEditing` and a command — never a branch in
  `app/shortcuts.ts` beyond naming its key.
- **A unit's box on the schematic is narrow** (brief 141): as wide as its longest pin name on each side, 220 with a
  picture, never more than `WIDE_BOX` (240). A pin is named with the label printed beside it on the board; what it is
  for goes into the module's description. Nothing is added to the side of a box or under it that would widen it.
- **A sheet shows every pin, and nothing arranges it** (brief 143): a schematic opens with all pins shown ("All
  pins" lit in its dock); "Connected pins" is the person's choice. The window has no Tidy or auto-arrange button.
- **The keys of the 3D view are SolidWorks'** (brief 144; `features/robot/keys/keymap.ts`). Where SolidWorks has a
  default key for something the 3D view does, that key does it: Ctrl+Z / Ctrl+Y, Ctrl+C / Ctrl+V, Del, Ctrl+1 … 7 the
  standard views and Ctrl+8 Normal To, Space the view orientation, Ctrl held or Ctrl+Space the View Selector (briefs 190, 192), F, Z / Shift+Z, the arrows (15°, Shift 90°, Ctrl
  moves), Tab / Shift+Tab hide and show under the pointer, S the shortcut bar, Shift+F10 the menu. A key is read by its
  Latin letter, or by where it is when the layout has none (a Persian layout). A new key of the 3D view is a row of that
  table — never a branch in `app/shortcuts.ts` — so it is also in the list `?` opens; one that SolidWorks has carries
  `sw`. Robot has them all, Motion all but those that build (A, the gizmo, P), control mode only those of the camera.
- UI text in English, short, sentence case.

---

## 6. Status

Kept current by whoever changes the code. Update it in the same change as the code.

<!-- STATUS:BEGIN -->
_Last updated: 2026-11-19 (brief 203: the Build place's Make step redesigned — what to do next with its one button over the path of the step, a picture of every part (Buy too), a part a row with its route as icons and one Export menu, its specification on a click, the machine and its slicing as one card with drawings of the machines, and the Workshop dialog with pictures, picture cards to add a machine, a head with marks over its three tabs and icons on its fields; before it, poses timed with the wires as the server lays them — on the robot of 4,366 parts one joint a step of 0.7 ms, a motion playing 1.3 — and a wire keeping the shape it had until its new one comes, instead of dropping onto its route after every pose; before it, brief 201: a made part's Details has a Build tab in place of Material — the workshop's machine it is made on, whether it fits, its print settings, and a printed part sliced by PrusaSlicer and copied or sent to the printer from there — and the hierarchy with its Edit buttons is a tab, Hierarchy, in place of Placement and of a sub-assembly's Organise; before it, add-ons (brief 200): what is one maker's alone leaves the app — a standard for add-ons (a manifest that pins every file and declares as data what it brings, plain JavaScript run through a small host contract), offered beside the app or from an address, installed with one click or on an agent's request after the person's yes; reaching a Bambu Lab printer is the first of them, with the slots of its AMS; and the bed plate on a printer said once, sliced for by OrcaSlicer and no other (brief 185, its fifth step); before it, the same day, the server's wire laying on a robot of hundreds of long wires — a queue of wires laid a portion of about a second at a time on up to four compute threads, each kept when its portion ends, a wire asked for by name first, the window given the wires laid so far and asking again for the rest, a worker's time limit running from when it starts on a request and a request that runs too long failing alone; on a robot of 4,366 parts and 387 wires, where every question about the wires used to fail after 120 s, a window holds every wire a minute after a restart and one wire's check answers in half a second; before it, brief 199: the trace of a motion — a fading streak of light behind the tip of every limb it moves, in its lane's colour, on by default; before it, briefs 197 and 198: Motion's flow and time line are one sequencer — what starts the motion and what ends it as gates, a lane for each part of the robot that acts, the actions of its code as blocks on their lanes so what happens at once stands together, glowing and filling as the motion plays through them, the poses under them, one time cursor —, a flow step's `lane` and `joints`, the sample's walks as two tripod lanes; and in control mode the robot held with the mouse under physics by an elastic band that MuJoCo applies at the grabbed point, drawn as a glowing band that thins, sags and warms with its pull, with Stand up; before them, brief 196, step B: the electrical review — every rail's voltage followed from its supply, eight rules as
modules on one runner (supplies, levels, pull-ups, decoupling, ratings, currents, enable pins), `review_electrical` and the top of the
Check panel; before it, OrcaSlicer as a second slicer beside PrusaSlicer — found or installed from its pinned release, its profiles read from its own files, a printer's profiles naming their slicer and found by the studio in PrusaSlicer first and then in OrcaSlicer, a part sliced with its settings and a calibration's two numbers, the bed plate named — so a Bambu Lab printer is sliced with its maker's own profiles (brief 185, its fourth step); before it, the same day, Select similar on the PCB — from a track, via or component, all that share its net, width, layer, size, module or side; before it, a pose costs what moved, brief 175's open point: the forward kinematics on an index of what each joint carries, each pose worked out from the one before; the wires' mesh in bunches of 48 with a box for every tube — bounds from the boxes, only what moved sent, a ray tried stretch by stretch —; on a robot of 4,366 parts one joint moved a step of 1.9 ms where it was 45, a motion playing 2.5 ms where it was 51.6; before it, brief 196: the schematic's agent loop — a page written in one call with a preview and one Undo step,
parts placed by what they connect to, and how a page reads told by rules that are each a module (`SHEET_RULES`); before it, brief 195: the view cube at once on Ctrl — 90 ms, no fade —, a view chosen on it reached in 200 ms, the large cube smoked glass with crisp edges and haloed labels; brief 194: Electronics and Covers plain lists of their parts in the outline, Structure and Motion with their sub-assemblies; brief 193: every piece of hardware with the icon of its kind — servo, stepper, DC or brushless motor, battery, camera, power, radio, display, sensor, board, module — worked out from its module, changed from its right-click menu or by an agent; before them, PrusaLink found on the network, and a Bambu Lab printer as a link — found by the notice it sends, a file put onto its card by FTP over TLS, a print started through its own broker as a project file; tested against stand-ins, TLS included (brief 185, its third step); before it, the same day, brief 192: the view cube shown while Ctrl is held over the 3D view with nothing selected, and in a dropdown beside the projection switch with the standard views under it — no longer in the right-click menus; before it, the top bar: the places take a row of their own when the brand, the places and the pills do not fit side by side, measured — no longer below a fixed 1400 px, above which the pills could lie over Build and Project — and "Reconnecting…" stands in the health pill's place; before it, brief 191: Undo and Redo of each place apart — every change in the history of the place it was made in, undone there on top of what other places did since, refused when they changed the same thing; Ctrl+Z / Ctrl+Y everywhere; before it, brief 190: the view turned on a cube, as SolidWorks' View Selector — large and see-through around the robot on Ctrl+Space, small at the head of the view's right-click menu and of View orientation; 26 places to look from, a click looks from there, a drag turns the view, the cube following the camera live; before it, brief 189: a circuit board in the robot one component — one row under Electronics with its PCB sign, what it carries neither listed nor counted, a click on anything on it picking the board, a double-click opening its PCB, called out with its way to its PCB and its schematic, shown, hidden and left alone by Delete and Ctrl+A as one; before it, brief 188: a locked component's padlock a small amber glyph after its reference, the same size at any
zoom, with no disc; before it, a printer's maker profiles found by the studio from its name and its bed, and the printers of the local network looked for by themselves (brief 185, its second step); before it, the same day, brief 187: area select on the 2D PCB — a box that selects components, tracks and vias, Altium's directions, several tracks and vias deleted together; before it, brief 186: a part shown from elsewhere is plain — "See it in the robot" selects and frames it, an electrical part
selected in the robot is called out as on the PCB's 3D board, with its way to the schematic, the PCB, its code and its details, and "See it on the
PCB" rings its footprint as the schematic rings a symbol; before it, brief 185: any 3D printer is sliced for without a question — with its maker's profiles where they were chosen, else with a generic profile the studio makes from the machine's own bed, height, nozzle and firmware and PrusaSlicer's filament template for the material; before it, the same day, the parts of the 3D view drawn as instanced batches — the hexapod's frame 106 draw calls where it was 937, a robot of 4,366 parts 290 where it was 8,360, its frame 3.2 ms where it was 19.2 —; before it, brief 184: the PCB opens unlocked, a component's own lock as a switch in its right-click menu, a padlock on a locked component; before it, brief 183: a printed part's settings as numbers — the face on the bed, layers, walls, infill, supports —, sliced by PrusaSlicer, which the studio finds or installs and runs with the printer's own profiles, the part's settings and its calibration laid over them, in the Workshop's Slicer tab, the Make sheet and five MCP tools; the sliced file handed to the printer — a folder, PrusaLink, OctoPrint, Moonraker — after the person's yes; before it, the same day, brief 182: a part's details on the schematic without the robot's hierarchy, "See it on the PCB" — or "Add it
to the PCB", or for an actuator "See it in the robot" — their first action; before it, brief 181: a circuit board in the robot as the module its PCB makes — outline, thickness, drills, mounting points, its components seated on it — built again in the background once the PCB place is left or on Save, never per edit; the hexapod's hand-made carrier replaced by it; a run of holes cut in one boolean (a board in about a second); before it, the PCB's selection filter — which of seven kinds a click picks —, the next item of brief 156's plan; before it, brief 180: a Settings place behind a gear beside the theme — General, Robot, Schematic, PCB, Code and Build in the top bar's order, then under a line the Workshop, Agents, Programs and Libraries; the person's own settings for every project in settings.json of the data folder and a project's own over them in its package; every setting wired — snap steps, Physics at the start of control mode, the wheel's zoom direction in every view, the pins and wire corners a sheet opens with, a new board's units and regions, net names on the copper, the code editor's font, wrapping, minimap and parameter names, the build folder, opening on Home; agents get_settings and set_settings; before it, briefs 166, S3g, and 179: a chip of many pins drawn as sub-components — one part, one footprint, its pins in
several boxes kept in a dashed bundle with the part's name; split at a click (supplies apart, ports by name) and pin by pin, each box
dragged alone; KiCad's multi-unit symbols bring their units; agents set_schematic_units and move_schematic_unit — and a part's footprint
beside its 3D picture in its Details; before it, the same day, brief 178: a track over a component picked, slid and dragged like any other — the component's pick area drawn under the copper; before it, brief 174, its second step: the workshop — the person's printers, lasers, mills and lathes kept on this computer, every made part held to the machine its shop is made on, a printer calibrated per material by a gauge the kernel makes (estimated by the agent, then measured with a caliper) and what that tells the slicer, in a Workshop dialog, under each shop in Make and over MCP; before it, the same day, brief 177: the net under the pointer found through the module bodies that lie over tracks, and lit only on a copper layer or All; before it, brief 176: on the PCB the net under the pointer lit on every layer, every other net grey; before it, brief 175: the Robot place fluid — every part drawn once and only moved, a joint dragged for 0.7–2.3 ms a move where it was 24, a click for 6–7 where it was 47; the project told with the objects it had; wires and the standing analysis off the server's thread; the hierarchy of a part in its right-click menu and its Details, each level edited in a window of its own — a sub-assembly alone with its outline, a part alone with its details and its dimensions —; before it, brief 174: the Build place in the order a robot is built in — Buy, Make, Circuit boards, Assemble, Apps & tools —, the making told shop by shop with each part's route and the bench work after the machines, the design rules of each shop for agents (get_process_guide) and four checks that hold a part to them, every board through order / assemble / test / program with a bring-up checklist, assembly steps written by the agent (set_assembly_steps) over the order the sub-assemblies give, apps by where they run with buttons that build and deploy, the build folder in five numbered folders with every board and the apps; before it, the same day, brief 173: "See it on the schematic" in a PCB component's Details — its own page opened, the part framed and ringed by three waves; before it, brief 166, S3f: design blocks — symbols kept on this computer with the connections among them, their drawn
wires, their supplies by name and the modules a project may lack, saved from a selection's right-click and placed from Add → Design block
or the sheet's right-click in any project, with new designators; agents save_design_block, place_design_block and three more; before it, the same day, brief 172: the 3D callout closes when Details opens, has a ×, is not drawn while the Details panel is open, and its buttons no longer let the component go; before it, brief 166, S3e: a component defined from nothing — in the Schematic's Add dialog (New) and from the sheet's
right-click, its pins typed or pasted from a datasheet's table, a footprint of KiCad's searched, the symbol and footprint shown before
it is saved, what does not fit said — and changed whole by Edit component…, every part following; agents define_component and
search_kicad_footprints; before it, the same day, brief 171: a click on the 3D board outside a component lets the callout go; before it, brief 170, a second session: PCB Align of standard parts and a project's own modules, the rule check's severities set one at a time, DRC violations naming the board's tracks, vias and pads by id; before it, 2026-11-18, brief 166, S3d: KiCad's symbol libraries in the Schematic's Add dialog and over MCP — some 20,000 symbols
searched, a footprint chosen, the part the project's own —, a chip of several units one box, and a `.kicad_sch` or `.kicad_pro` opened as a
project — its pages, parts under KiCad's references, every connection kept —; a board's and a page's parts listed in linear time; before it,
brief 170: MCP for schematics and boards — every tool refuses an argument it does not take, the project's library listed, changed and emptied (list_project_modules, update_module, remove_module), mounting holes one at a time, passives on the main board by default, pours by net name with ids made, an agent's whole board session as a test ending with a clean DRC; before it, brief 169: a component selected in the 3D board called out — a line rising from it to a card with its name, what it is, a few facts, Code and Details —, a double-click on it opens its details; a layer, component or net picked again in the navigator is let go; "All" at the end of the layers shows every layer in its own colour; before it, brief 166, S3c: the symbol editor — a box's pins on its four sides in an order chosen, every
symbol of the module following, into KiCad as drawn —, connectors turned like resistors, and a route that came back on itself
left without a stub; before it, brief 168: components marked on their silkscreen — footprint texts, filled shapes and dots beside its outlines, written into KiCad kept upright as KiCad keeps them, drawn in 2D, 3D and the Details picture —, agents told how to mark a part; the sample's carrier footprints, terminal, resistor and test pads marked; each region's net written in its copper; the dark rim round vias gone and stitching kept off printed text; Flip to the other side; before it, brief 166, S3b: buses — a page's nets drawn as one line, each member through a 45° entry with
its name, into KiCad with its entries and group label, the ERC clean and the netlist the same —, and wires with 45° corners;
before it, brief 166, S3a: how strict KiCad's check is — each rule an error, a warning or ignored, and its pin
conflicts map, kept with the project and written into the KiCad project —, a differential pair and a length target set from a
wire and written on it, a piece of circuit repeated as channels with nets of their own; before it, brief 167: the current layer stands out — every other layer faded toward grey and still picked, on by default; single layer mode keeps them grey and out of reach; before it, brief 166, S2: KiCad's ERC in the window — every page checked together, violations listed by rule and
marked at their pins —, a page's frame and title block, lines, arrows and rectangles on a page, pages put in order, a bend
dragged by itself and a wire broken into one, a net's class set from its wire, all into the KiCad export too; before it, brief
166: the Schematic place checked against what a schematic needs from the basic to the
advanced, the list in `docs/schematic-feature-plan.md`, and its first step built — the right-click adds at the point (a
resistor, capacitor, inductor, catalogue part, module or note), a free pin joins GND, a supply or a net by name, a wire is
drawn through corners clicked on the sheet, a page carries notes (into KiCad too), symbols are aligned and distributed, a
standard part's value is changed in place, Ctrl+F finds a part or a net anywhere, pages and boards are deleted and renamed
from the menus of the navigator, the tabs, the System overview and the list pages, and the app's menus have submenus; before
it, brief 165: net names written on pads, vias and tracks once they can be read; the copper a rule-check violation names filled with white stripes and signed with a warning triangle, and the quick checks signed the same way; before it, brief 164: mounting holes picked and dragged on the board; a drill layer beside the outline in a group "Mechanical" — the drill map, the drill table and the mounting holes in its Properties, shown alone with the rest grey; before it, brief 163: single layer mode shows the current layer as it is and every other one grey — a mask shown alone with its pads' openings —; a layer's Properties on a double-click and its menu on a right-click, in the layer list and the status strip — Properties, show or hide, only this layer, show all —; the outline's eye; before it, briefs 160–162: the sample carrier rounded (R5, in 3D too) and given four test pads on its rails, each on its rail's own copper, labelled; a realistic display of the 3D board; the regions bar only in 2D; the board's outline a layer of its own, Edge.Cuts, edited on the board — corners dragged, added from a side's +, each rounded by its own radius from its right-click, a new outline or a cutout drawn corner by corner, the board's contents keeping their place on it — and over MCP (`set_pcb_outline`); one current layer, marked alone in the layer list and the status strip, its own panel on the right — a copper layer's place, weight, use and what lies on it, a silkscreen's ink, a mask's colour and openings, the drawing, the outline; KiCad's fill bridge no longer asks for a rectangular outline; before it, brief 159, the rest of the list given with brief 158: a pad's own solder mask and paste — test pads without paste, as KiCad's own —; the fabrication drawing — a drawing layer with dimensions and notes, the outline dimensioned and the board's notes written in one step, plotted to fabrication/drawing.pdf, on the H1 sample —; scoped rules — nets, two net classes, layers or an area, only tightening, compiled to KiCad custom rules and rule areas —; several components selected, dragged, aligned and distributed together; before it, the same day: a region picked by its area and outlined under the pointer, its own right-click menu; the board's right-click adds a pour, a keepout, a via, a mounting hole sized for a screw, text, a mask opening, a route, a measurement; a measure tool; the board's own shape — rounded corners, an outline of its own, cutouts — through KiCad, 2D, 3D and Board setup; before it, brief 158: regions rebuilt when asked — the last fill kept as copper, hatched as out of date, a bar with "Rebuild regions" and "Auto rebuild"; a pour's whole properties on a double-click, with pad connections none and through-hole-only and corner smoothing; KiCad's rule check as a panel and as marks on the violating copper; ODB++, IPC-2581, IPC-D-356, a drill map, assembly drawings and statistics in the fabrication package; before it, the project's files named apart (brief 157): an export is one `<name>.robotstudio` file, the project's file in its folder `project.rsproj`, and one Open project takes either — told apart by what the file holds —, unpacking a `.robotstudio` into a folder of its own; what was written under the old names still opens and is renamed by its next save; before it, 2026-11-17, the layer stack of a PCB (brief 156): 1, 2, 4, 6, 8 or 10 copper layers, a single-sided board with its copper on either side, each layer with its weight, use and display colour, each dielectric with its kind, material, εr and tan δ, each side its own mask colour and thickness and its own ink — edited row by row in Board setup, written into KiCad's stackup, plotted only where the stack has the layer, and set by agents over MCP; the PCB navigator as a tree of groups; the plan of what the PCB place still needs to reach Altium (`docs/pcb-altium-plan.md`); before it, the silkscreen and the solder mask as layers of the PCB (brief 155): lines, rectangles, circles, polygons and text on the top and bottom silkscreen and mask — a mask graphic an opening that leaves copper bare —, the mask's expansion, web and tented vias, written into the native KiCad board, plotted by KiCad and checked by its DRC, drawn and edited in the window, over MCP, in 2D and 3D; H1 carries its name, the battery's polarity and a bare ground probe pad; before it, background work (brief 154): a PCB edit no longer stops the window — the copper's connections with the pours worked out from a grid of their edges (0.9 s → 7 ms on H1), the board sheet drawn again only when what it draws changes, a copper edit's checks and a pour fill run as jobs that a newer one supersedes, diagnostics re-running only what an edit touched, the wires' distance fields in a worker thread, and the jobs shown with their progress at the foot of the window; before it, the PCB's details as the Details panel of the other places: a component, a track, a via and the board each with tabs of their own and pictures — the footprint with its pads in their nets' colours, the placement on a map of the board, the track among its net and its width against its rule, the via cut through the board, the outline and the stack (brief 153); before it, tracks edited where they lie, as in Altium: with Select a segment is dragged across itself by KiCad's Slide, a corner or a via by its Drag, the pointer turned to the track's angle; a double-click opens Properties, where a track's width and a via's size are set and checked like a routed path (brief 152); before it, 2026-11-16, teardrops and via stitching made by KiCad's own core — a board setting KiCad's teardrop generator applies at the fill, and a stitching job that places free vias on KiCad's fill, has them checked by its DRC and fills again; the hexapod's carrier is poured with ground on both sides, stitched and has teardrops (brief 151); before it, the schematic edited as in Altium (brief 150): a box that selects, several symbols moved together with the wires drawn between them, copy / paste / duplicate with the connections among the copies, mirror, no-connect flags, a net drawn with labels by choice, what a sheet shows that it is not marked on it with the checks of its parts, Show on the PCB, the right button panning; before it, the same day, the libraries looked through in the Add dialog — each opening onto its groups and parts —, a part's dimension drawing beside its 3D view, and the libraries listed, paged and searched over MCP (brief 149); before it, the same day, the standard library of fasteners — 1,607 screws, set screws, nuts, washers, retaining rings and pins made from 393 rows of their standards' tables, found by standard and size, and held against the standards' own text; before it, the same day, the standard library of rolling bearings — 2,460 bearings made from 1,418 rows, found by the designation printed on them — and libraries as packages: both built-in libraries are packages in one published format, and a package of a source is added with one click (brief 148); before it, 2026-11-15: floor tiles that slide under a robot driven in the realistic view, and an agent's teal flash no longer played again when a view is opened later; before it, the keys of the 3D view, SolidWorks' among them — standard views, turning, zoom, copy and paste, hiding under the pointer, a list of the keys; before it, a schematic shows all pins by default and has no Tidy button; before it, a switch that is on stands raised everywhere (brief 142) — a white surface, a medium shadow, the primary blue — and the board-component picker reads in order: the app's tabs for its families and the catalogue, kinds as picture cards in a surface-mount and a through-hole column, one grid for every row; before it, a unit's box on the schematic is narrow — pins named with their printed labels, a pin with no side counted once, agents told over MCP; before it, control mode shows the robot: its outline put away, its dock down to Controls and Physics; before it, symbols turn on the schematic — R lays a resistor, capacitor or inductor flat or turns it over — and a touch never merges two nets; before it, every made part says how it is made: its material, its stock and its route step by step, threads on holes — checked, on the drawing and in the build folder; before it, the standard library of board components — resistors, capacitors and inductors made from a choice, with KiCad's footprints, pictures and surface-mount lands on the board — and schematic pins that connect by touch; before them, how the robot is drawn: perspective or isometric, and four display styles — shaded with edges, shaded, wireframe, realistic — chosen in the bar over the 3D view; before it, Apps & tools: an agent adds what one robot needs as an extension — its files in the project's `extensions/` folder, an app with buttons in Build, run after the person's yes; before it, no card opens on a click anywhere: the Details panel in Robot, Motion and Schematic — asked for from the dock, the right-click menu, a double-click or D, shown with tabs and without moving the view, a connection included — and the PCB's Properties asked for and floating over the canvas; before it, the Schematic place exports from "⋮" → "Export…": a dialog of formats, then the destination folder; before it, the KiCad schematic export carries the sheet's drawing: drawn wires as KiCad wires and junctions, pictures as sheet images, hop-overs on, and the system sheets plotted to PDF in the fabrication package; before it, the Code place as a JetBrains-style IDE: tool windows, tabs, JetBrains' keys, clangd's whole protocol, the robot and the agent in the code, a serial monitor; before it, several windows: a place or a source file dragged out of the main window becomes a window of its own, remembered across restarts; before it, the schematic's wires are dragged by hand and stored, crossings hop, a board or module shows its picture on its symbol — pictures kept as files of the package — and the schematic's core audited; before it, the Project place shows what each file means, with the file itself in VS Code's editor; before it, the Schematic's list pages and the edit date of every sheet and device; before them, the Home page and the list of recent projects; before it, the Build place: what it takes to build the robot — make, order the board, buy, program — and the build folder; the project as a package with a standard layout, the sample opened from its package, the Project place; before them: manufacturing drawings with tolerances for made parts; the hexapod's top cover; wires as their own thing, with a length, standard sizes and physics — laid once and kept, drawn solid as one mesh; wiring diagnostics and settling; the hexapod's wiring; the outline by group and the Add dialog; the five standard groups and the Physics switch in Controls; before them the second redesign: two themes, the floating frame, the part card, the Controls place and motions as flows; before it, the night run: constraints, motions, the PCB on tscircuit, Monaco)._

### Built and verified

| Area | What works |
| --- | --- |
| Desktop shell | Electron window on Windows; `npm run dev` gives hot reload for the UI and auto-restart for the main process / server. The same UI also runs at `http://localhost:5173` in a browser. |
| Project core | One project, command-based edits, undo/redo, autosave, new / open / export. On disk it is a **package** — see the next two rows and section 6d. |
| Project package | **A project is a folder in a standard layout with one manifest — the project's file, `project.rsproj` — that names every file** (briefs 90, 91, 157; `docs/project-format.md`, `src/core/package`, `src/server/package`): `mechanical/` (assembly, mates, wires, one file per motion), `electrical/schematic/` (netlist, sheet), `electrical/pcb/` (the board), `code/<controller>/` (the real source files), `controls/`, `custom/` (one file per part designed here), `library/<category>/` (a copy of every standard part the robot uses) and `assets/models/` (imported STEP files — they now travel with the project); the schematic's wires drawn by hand are `electrical/schematic/wires.json`, and every picture of a part, a board or a group is a file of its own in `electrical/schematic/pictures/` (`part-U1.webp`; the JSON names it by `image`, the manifest lists it as `holds: "image"`, a reader puts it back as the data the project keeps — brief 114). The project in memory is still one document: the package is that document told in files, and reading it back gives the same project (asserted on a project with something in every corner, and on the whole hexapod). Autosave writes only the files that changed, each whole (temporary file, then rename), the manifest last; it removes the text files the project no longer has and never touches a file it did not list. **Export project** writes the package as one `<name>.robotstudio` file — a plain zip inside (the hexapod is 52 files, 72 KB); **Open project** is one way in for both (the dialog shows `.rsproj` and `.robotstudio` together): a folder's `project.rsproj` (or the folder), or a `.robotstudio` file, unpacked into a new folder of the projects folder and opened from there — told apart by what the file holds, not its name (brief 157). What was written before opens too: a folder whose manifest is still `project.robotstudio` (renamed `project.rsproj` by its next save; the recent list, its picture and the project opened last follow), a `.robotstudio.zip` export (a second choice of the dialog), and a single-file project from before packages (converted into a folder beside it; the old file is left). A package that cannot be read is refused whole — a missing file, a path that leaves the folder, a newer format — and is never overwritten by an empty project. A part of somebody else's library comes with the package and is used from it. Agents: `list_project_files`, `read_project_file`, `export_project`, `open_project`. |
| Project place | The seventh place (brief 93): on the left the project folder as it is saved — the standard folders, every file with its name and size, the library folded; **every folder has an icon of its own** (brief 110, `FolderIcon`): a folder in the colour of its side of the robot with that side's sign cut out of its front — a gear for Mechanical, play for Motions, a bolt for Electrical, connections for Schematic, a board for PCB, brackets for Code, a chip for a controller's folder, a gamepad for Controls, a wrench for Custom parts, a package for the Library and the category's own sign for each of its folders — drawn in SVG from the tokens, so both themes hold (the same icons head the folder tiles of the manifest's page); on the right the file that is picked, **as what it means** (brief 109, `features/project/views`): the manifest as the robot with its numbers and one tile per standard folder; the **assembly** as its parts by standard group, its sub-assemblies (a click opens one in Robot) and every kind of part with how many, made or bought; the **mates** as the joints of each sub-assembly with their travel and what drives them; the **wires** as a cut list and every wire from end to end; a **motion** as its time line, its flow steps with the code behind each, the joints it moves and the keys that play it; the **netlist** as supplies, ground and signals with their pins (by the kind of pin on them); the boards and drawing pages; the **board** as its copper with size, layers, tracks and what is still to route; the build targets; a **source file** as what its opening comment says it is for, what it does (its functions with the comment above each — a click shows the code at that line), its settings and types, what it brings in and what uses it (another file, a motion step, a control); the **controls** as cards — the keys on caps, what each does and what then happens, what it arrives by; the **connections** as the path a command takes — who sends it, how, to which board — with what each carries; a **part** (custom or standard) in 3D to turn, beside its sheet: how it is made (process, material, fill, tolerances, STL / STEP / drawing), where the robot has it, its specifications, mounting points and pins. **Source** shows any file in VS Code's editor (Monaco, now also with JSON): a controller's source file is edited there and saved as it is typed, with the compiler's messages; every other file is read only. Links in a view lead to the other files of the package; "Open in …" leads to the place that works on it; Open…, Export… and the folder are at the bottom. It is built from the manifest alone, so a file the standard gains appears by itself (as its source until it has a view). Looked at in an isolated web sandbox on the hexapod, both themes, wide and narrow. |
| Module catalog | 284 built-in modules with real dimensions and pinouts (servos have drilled tabs and a hollow spline, so screws and horns fit without clashing; boards and packs have a `seat` port to mount them by): 44 bearings (deep-groove, flanged, needle, cylindrical, tapered, thrust, linear, pillow block — since brief 148 the popular sizes of the standard library, made from its rows under the ids they always had; every other bearing is found by its designation), 17 motors (NEMA 14/17/23 steppers, RC servos, DC gear motors, BLDC), 6 controllers (Uno, Nano, ESP32, Pico, Pi 4, Pi Zero 2 W), 7 drivers, 8 sensors (incl. Pi Camera Module 3), power (incl. a 6 V servo UBEC and 2S / 3S packs), radio, display, 129 fasteners (117 of them the popular sizes of the standard library — screws, set screws, nuts, lock nuts, washers, retaining rings and pins, made from its tables; the 29 screws, nuts and washers that were written by hand are among them under the ids they always had — and twelve M3 standoffs, which no standard's table holds: seven of them male–female, M3 × 10 … 40, a stud below, a tapped hole above), extrusions, rods, rails, pulleys, couplings, lead screws, wheels, 16 kinds of wire, 8 passives and connectors. |
| User library | JSON module files dropped into the library folder are loaded and hot-reloaded; agents can add to it with `define_module` (`scope: "library"`). |
| Hierarchy | Robot → nested **sub-assemblies** → parts. Create / group / rename / re-parent, move parts between them (also by drag and drop in the tree), move or rotate a whole sub-assembly rigidly, **deep-copy** one (parts, nested groups, firmware, and the mates and nets that lie inside it), dissolve or delete. *Open* a sub-assembly to drill in: everything else becomes a faint ghost, the camera frames it, a breadcrumb shows where you are. |
| Standard groups | Every part of every robot is in one of five groups (brief 48, `src/core/groups.ts`): **Structure**, **Motion**, **Electronics**, **Wires** (called "Wiring and piping" until brief 58; its id stays `wiring`), **Covers**. A part is in the group of its module — which comes from the module's category, or from `group` on the module — unless `set_part_group` (`part.group`) puts that one part elsewhere; so a robot is always fully grouped, also one made before groups existed. The outline **starts with the five groups** (brief 52), each with its icon, its colour, its count and an **eye** that shows it, makes it see-through (clicks pass through it), or hides it in every 3D view; a group opens onto its sub-assemblies and parts, parts dragged onto a group row join that group, and the part card names the group (and changes it, under "Numbers"). The view of the groups is window state the server holds (`UiState.groups`, not remembered across restarts): `show_group` sets it for an agent, `list_groups` gives the groups with the rule that decides each, and what is in one. **Agents are told** in the server's instructions that mechanical design is done in these groups and how to decide. A wire whose kind does not say how tightly it bends (`specs.min_bend_radius_mm`) is reported (`group.flex`). The hexapod: 367 structure, 54 motion, 11 electronics, 23 wires, 2 covers (its top cover and the line inlaid in it). |
| Wires | **A wire is a thing of its own** (briefs 54–58, `src/core/wires.ts`): a **kind**, a **route** and a **length**. Its kind is a module of the Wires group — the catalogue has single wire in nine standard sizes (28 … 12 AWG), pairs in five, a servo lead and an air tube, each with its thickness and the tightest bend it allows — and is changed for another size at any time (`set_wire`, or the select on its card) while its route stays. Its route (`src/core/routes.ts`) is where it starts, where it ends and where it is tied down on the way, each place on another part: a pin (where its plug sits), a port, or a point in that part's frame; the two ends are enough. Its length is its own: the length it was given, or what its route needs over the whole travel of the joints it crosses, plus a tenth. Wires are not organised like the structure: no sub-assembly holds one, the outline lists them plainly under **Wires**, a wire is inside an opened sub-assembly when a part it is tied to is, it is copied with a sub-assembly that holds the part it starts or ends on, and it goes when the part at either end goes. **How a wire lies is found by physics** (brief 56, `src/core/wirePhysics.ts`, `src/server/wires`): a chain of points 4 mm apart that keeps its length, bends no tighter than its kind allows, hangs under gravity, is held where it is tied and is pushed out of the solids (each solid a grid of distances, `src/core/distanceField.ts`). **It costs next to nothing** (brief 69): the server lays a wire once for what its shape depends on — the wire itself, where its ties are, the solids near it — and keeps it, so a robot that stands still computes nothing and its wires do not stir, a change elsewhere (a net, another leg) leaves a wire as it is, and the same pose always gives the same shape. The window asks only when the robot or the pose shown has been still for a quarter of a second; while a pose is changing — a joint being dragged, a motion playing, the physics drive — nothing is worked out and each wire is carried along by the parts it is tied to. **Wires are drawn solid, and all together** (brief 72, `src/renderer/src/three/tubes.ts`): every wire a six-sided tube as thick as it really is, lit like the parts and highlighted like them when selected, changed by the agent or in the way of something — but all wires that are shown one way are drawn together — a mesh for every 48 of them, so one draw for the hexapod's wires — and when they move the same buffers are written again, only the wires that moved; a new mesh is made only when a wire of its bunch comes, goes or changes its length. A click on a wire in the 3D view selects it. The card of a wire says its kind (to choose), its length (to set, or "Auto"), what its route needs and what it has to spare, its ends, its ties and its tightest corner. Agents: `add_wire`, `route_wire`, `set_wire`, `list_wires`, and a paragraph in the server's instructions. The reference hexapod is wired: 18 servo leads (212–397 mm; a tibia lead has some 85 mm to spare for the three joints it crosses) and 5 power leads, drawn at 80 % of the thickness they first had (brief 58). |
| Wiring diagnostics | **A wire cannot run through a solid, and the studio says where it does** (brief 55, `src/core/wireClash.ts`, `src/server/wires`). Every wire is tested **as it lies** against the solids of the robot — the kernel's own meshes of the parts, where they stand: each stretch whose centre line is inside a solid is found with the part, how far along the wire it starts, its length, how deep it goes, the place in world coordinates and the shortest move that would clear it there; and a wire that cannot reach says by how many millimetres it is **too short** (`short_mm`). **The two ends are connections**: the overlap an end has with the part it joins (a plug on its pins, a lead coming out of a servo) is listed as a fact and never as a clash; the same part met again farther along is one. To a pose the wires are *taken*, not dropped: laid as the robot is built, then the joints go there in stages and each wire follows from how it lay. It runs after every change (`wire.through`, `wire.short`; the wire and the part turn red in the 3D view with a marker at the place) and an agent's change is answered with it in `design_feedback`; only the wires whose ties or nearby solids changed are laid again, the rest is answered from what is kept. The design rules add a corner laid tighter than the kind allows (`wire.bend`) and a wire given a length shorter than its own route (`wire.short`). Agents ask in full with **`check_wiring`** — one wire or all, standing or also at eight moments of a motion — and decide themselves what to do. **Settling** (brief 57): `settle_wires`, or "Move it clear" on the card, mends a roughly laid route: beside the middle of each stretch of the laid line that is in a solid it looks all round for the nearest free space and ties the wire down there, on that solid, again and again. The reference hexapod's wires are clear and reach, standing and at four moments of its walk (asserted). |
| Adding | One button under the outline, **Add** (A), opens the dialog "Add to the robot" (brief 53) with three kinds, each said in a line: **Part** — the catalogue (standard parts and the parts made for this robot) narrowed by standard group and kind, searched, with the picked part turning in 3D beside its description and numbers, a choice of the sub-assembly it goes into, and "Add to the robot" (or + / a double-click on a row); **Sub-assembly** — what one is, its name, what it sits inside, and whether the selected parts go into it; **New design** — what the Parts place makes, and the way there. Escape closes it from anywhere; while it is open no other key reaches the robot behind it. The list that took the outline's place and the catalogue card on the right are gone. Since brief 149 a library opens in the same dialog and the picked part has its dimension drawing: the row "Library browser". |
| Solid geometry (CAD kernel) | Custom parts are real **B-rep solids** built by Open CASCADE from a feature list (`src/core/solid.ts`): box, cylinder, extrude and revolve of rect / circle / polygon sketches (add, cut or intersect), sphere, hole, fillet, chamfer, shell, translate, rotate, imported STEP, and `body` (a sub-body built on its own, then combined). The kernel measures volume, centre of mass, bounds and the **inertia tensor** (mass = volume × material density × the print's `fill`) and produces the display mesh with feature edges. Seven of the eight parametric templates are expressed this way (real bend radius, drilled holes, chamfered shaft ends). **STEP import** turns a vendor model into a module; **STEP and STL export** write a part for CNC or 3D printing. In the Mechanical workspace the preview is the kernel's solid, live. |
| Faces and edges | The kernel tells what every face and edge of a solid is (`kernel.topology`): a flat face with its centre, outward normal and area; a cylindrical face with its axis, radius and whether it is a **hole or a shaft**; an edge with its length, and centre and radius when it is round. Agents read them with `get_faces` (in the part's own frame, or in world coordinates for a placed part) — also for catalog parts. In the 3D view **Pick faces** (P) lights up the face of a made part under the cursor; a click picks it, the inspector says what it is ("Hole Ø3.4 · 10 mm deep") and **Make it a mounting point** adds a port there, so other parts can be mounted on a real face or hole. |
| Buy / make | A module either is a standard part to **buy** or carries `manufacturing` (process: 3D print, CNC, laser cut, sheet metal; material; note) and is a custom part to **make**. The BOM is split accordingly and can be limited to one sub-assembly. |
| 3D Assembly | Z-up scene, select, move/rotate gizmo with snapping, numeric transform, port markers, port-to-port mating (children follow their parent), hide/lock, duplicate, fit view. |
| Schematic | Four robot-specific groups: Control boards, Actuators, Batteries and Modules, following reviewed v4/v5/v6 mockups. Physical boards own named drawing pages in a nested tree and bottom tabs, sharing one PCB and the global net graph. Actuators are direct device rows on one canvas; row clicks focus a motor without filtering by mechanical assembly. System Overview uses eight generated hardware-family illustrations and curved power/ground/signal bundles with exact-net inspection. Boards/groups support drag arrangement, shared drawing positions, Undo/Redo, reset and reopen through the same guarded UI/MCP command; concurrent other-node edits are preserved. Borderless colored-dot leader callouts reserve text/image/caption space, with one finite exterior annotation-column retry for tight arrangements. Physical parts, copper and net data remain unchanged. Typed icon/accent/portable-photo overrides for boards, electrical parts and groups have shared UI/MCP resolution, history and persistence. Purchased modules expose predefined pinouts and editable external connections/mounting, cross-listed without copying parts. Proper Add/Manage/Connect/rename/customize dialogs retain focus, isolate shortcuts, reject stale targets and preserve untouched concurrent edits. Conventional symbols, fixed anchors, named remote connections, readable opening scale, explicit Fit/100%/zoom and net-to-page navigation remain. Native KiCad exports the real page hierarchy with shared symbol geometry and exact pin identities. Fresh H1 has three carrier pages; saved legacy boards keep SCH1 until explicitly reorganised. Evidence: `docs/verification/2026-11-14-schematic-v6.md`. **List pages** (brief 106): a group's or a board's name in the navigator opens what it holds as rows — a board's sheets with a miniature of each sheet's real symbols and wires, the boards, or a group's devices by the robot's top-level sub-assemblies (one leg, the body) — each with when it was last edited, its id, a line of what it holds and a few counts (components, nets, nets to other sheets or boards; a device's pins, connected pins and what its signals go to, supply nets left out). A row opens its sheet, or the shared canvas focused on its device. **Edit dates are real**: after every command, a sheet whose drawing changed (its name, description, the symbols on it, their places, avatars, pins and nets) gets `editedAt`, and an electrical part whose own side changed gets `schematicEditedAt` (`src/core/schematicEdits.ts`); undo brings back the earlier dates with the content; they are saved in the package and given to agents by `list_schematic_sheets` and `get_schematic_structure`. `set_ui_state.schematicList` ("group" / "board") opens a list. Looked at in an isolated web sandbox in both themes, wide and narrow. **The details of a professional editor** (brief 114): a selected net's wires are in **edit state** — a handle at the middle of each segment, a mark at each bend — and a segment is **dragged across itself** on the grid while the segments beside it stretch; one that starts or ends on a pin keeps a stub there and turns, so the run stays on its pin and orthogonal. The net is then **drawn by hand**: its runs, pin to pin through bend points, are stored by net id (`Project.schematicWires`, `electrical/schematic/wires.json`), with Undo, and "Route automatically" in the dock gives it back to the router. A run follows a symbol moved later by turning a corner at the pin; a pin added to the net later is routed to it automatically; a run whose pin leaves the net goes; nets that are merged keep their drawing; `tidy_schematic` (agents only: the window has no Tidy, brief 143) routes the nets of the symbols it moves automatically again. **Crossings hop**: where a wire of one net crosses another's, the horizontal one jumps it with a small semicircle, so only a dot means a connection. **A unit shows its picture** (briefs 114, 121): a board or module with an image in its appearance is drawn with a header — the picture as a square avatar (50 × 50) at the top left of its box, beside it the unit's friendly title (its appearance `title`, else the part's name, up to two lines) and the exact module under it (one line, cut with an ellipsis), a hairline under them — and nothing under the box; its pins sit lower by the 40-unit band, and the box is at least 220 wide (Tidy and new places allow for it). Pointing at the avatar shows the picture large (a card the same size on screen at any zoom, with the title). A box without a picture keeps its name under it. **A programmed unit links to its code** (brief 124): a small "</> Code" link just above the top right of its box (with a picture or without) opens the Code place on its main file — the sketch's `.ino` or a `main.py`, else its first file, else the pin map the wiring generates (`codeEntry` in `core/sketch.ts`); its tooltip says how many source files it has; "Open its code" leads its right-click menu; `get_schematic_sheet` gives agents each such unit's `code` (the file it opens, how many files), and `set_ui_state code` opens it for the person. The sheet's drawing is worked out in the core (`core/schematicDrawing.ts`), so agents get it too: `get_schematic_sheet` returns `drawing` — every symbol's box and pin anchors, every net as wires (runs with their points, junctions, hops) or labels — and **`draw_schematic_wires`** draws a net by hand (or `null` for automatic); `set_schematic_appearance` takes a picture as `imageFile` (a PNG/JPEG/WebP on this computer) and a part's `title`, `get_schematic_sheet` gives each unit's title and detail, the appearance dialog has "Title on the sheet", and the server's instructions tell agents to give every purchased board and module a picture and how to draw a readable sheet. Looked at in an isolated web sandbox on the hexapod, both themes: a drag, Undo, Route automatically, hops and pictures. Evidence: `docs/verification/schematic-wires-v1/`. **KiCad gets the drawing** (2026-11-15, `src/server/kicad/sheetWires.ts`, `sheetPictures.ts`). A net the board page draws with wires is exported as KiCad wires along the same routes, cut at every joint, with junctions and one global label that keeps its name. Each picture goes into its symbol's band as a sheet image. KiCad shows hop-overs at the sheet's size, and the fabrication package prints the whole-system schematic (`system-schematic/robot.pdf`). On H1, KiCad 10.0.8 reads IMU_INT and the UART pair as wires and the pictures of both computers and the IMU on SCH1. Its netlist is the same 108 nets, pin for pin, as the label-only export, and ERC, DRC with parity and the fabrication acceptance gates stay clean (`drawing-native.test.ts`, `native-h1.test.ts`, `h1-native-acceptance.test.ts`). Evidence: `docs/verification/schematic-kicad-export-v1/`. **Export is a menu item and a dialog** (brief 120). "⋮" at the right end of the place's bar holds "Export…" (the dock no longer has "Export KiCad"). It opens "Export schematic" in two steps. **Formats**: what to export (the whole robot, or one board with all its sheets) and any of KiCad schematic, PDF, SVG pictures, Netlist and Parts list (CSV), each with what it is for and its extension; the formats KiCad draws are off, with a note, when KiCad 9+ is not found. **Destination**: the folder ("Choose folder…" opens the desktop's dialog), and what will be written there. Then progress, and the files written, with "Show in folder". Each export makes a new folder named after the robot (and the board) inside the destination, never one that is already there. KiCad draws the PDF and SVG (with hop-overs), the netlist and the parts list from the exported schematic. Agents: `export_schematic` (formats, folder, boardId), polled with `get_kicad_job`. Looked at in an isolated web sandbox, both themes, wide and narrow; H1 exported in all five formats there and in `drawing-native.test.ts`. |
| Schematic: touching connects | **A pin that rests on a pin or a wire is connected** (brief 136; `src/core/schematicConnect.ts`). A symbol dragged so that one of its pins comes to rest on another symbol's pin, or anywhere on a wire — its end, a corner, the middle of a run — joins that net when it is let go: the move and the connection are one command (`schematic.move`) and one Undo step. While it is dragged the pins that will join are ringed and the hint says "Let go to connect R2.1 to ESP_TO_PI"; the wires of the other nets stay where the person sees them (they used to dodge the moving symbol), and only the dragged symbol's own wires follow it. **A connection drawn from a pin** (click the pin) is finished on another pin, as before, or now on a **wire or a net's label**: the pin joins that net. A net the symbol is already on is left alone, and **two nets are never merged by a touch**: only a pin that is on no net yet joins the pin or wire it rests on, and a free pin is taken into the net of a wired pin laid on it (turning a wired resistor across a bus merged UART TX and RX in the sandbox before this rule). A symbol that is **added** (the Add dialog, `add_part`, a duplicate) is put in the next free place where none of its pins touches a pin or a wire, so a new part never looks connected by accident — the owner's picture was a resistor added with its pin on a hand-drawn wire. Agents connect with `connect_pins` as before. Tried with a real mouse in an isolated web sandbox on the hexapod: R2 dragged along the ESP_TO_PI wire joined it with a junction dot; its other pin, clicked and then the PI_TO_ESP wire, joined that. |
| Schematic: turning a symbol | **A two-terminal symbol turns in quarter turns** (brief 138; `turnedGraphic` in `src/core/symbols.ts`, `symbolLayout(def, only, picture, turn)`). A resistor, capacitor or inductor stands upright (pin 1 at the top) or is turned clockwise: 90° lays it flat with pin 1 on the right, 270° with pin 1 on the left, 180° turns it over — so a series part lies between the two pins it joins, and a polarised capacitor's + goes where it belongs. The turn is part of where the symbol stands (`part.schematic.rotation`, kept when the symbol is moved, tidied or copied; a file that says anything else is read as upright); the symbol turns where it stands and its pins stay on the grid. Lying, it is written about its middle: the designator above, the value, what it is and its small picture below — its two pins leave between the two, and wires keep clear of the writing. **In the window**: R turns the selected symbols (Shift+R the other way); "Turn a quarter" is in the symbol's right-click menu; a pin that comes to rest on a pin or a wire by the turn joins it, as on a drop. **Agents**: `update_part` takes `schematic.rotation` (0, 90, 180, 270) and is told when a symbol cannot turn; `get_schematic_sheet` gives the turned pins. **KiCad** gets the symbol as it is drawn: the exported pins are where the sheet has them, its netlist is the project's nets and ERC has no error on a sheet of four turned and upright parts (`turned-native.test.ts`, KiCad 10.0.8). Looked at in an isolated web sandbox on the hexapod in both themes: a resistor laid flat in series, a tantalum turned, R pressed with a real key. |
| Schematic: editing | **A sheet is edited as in Altium** (brief 150; `src/core/commands/schematicCopy.ts`, `schematic.shift`, `schematic.noConnect`, `schematic.labels` in `commands/nets.ts`, `sheetFindings` and `groupTouches` in `core/schematicConnect.ts`, `features/wiring/{useBoxSelect,useSheetEditing,sheetClipboard,SheetMarks}`). **Selecting several**: the left button on the empty sheet draws a box — left to right it takes the symbols wholly inside, right to left (dashed, green) whatever it touches; Shift or Ctrl adds to the selection; Shift / Ctrl+click toggles one symbol; Ctrl+A selects the sheet. The left button used to pan there: the right button pans now (a right-click that does not move still opens the menu, and none opens at the end of a pan), the wheel pressed as everywhere. **Moving several**: dragging one selected symbol drags every selected symbol of the sheet; they keep where they stand to each other, a pin of the group that comes to rest on a pin or a wire outside it joins it, what the group holds between itself is left alone, and runs drawn by hand between two of them move along (shown so while dragging) — one command (`schematic.shift`), one Undo step; a click on one of them without moving picks it alone. **Copy, paste, duplicate**: Ctrl+C keeps the selected symbols (this window's clipboard), Ctrl+V pastes them with their top-left at the pointer on the sheet that is open — another page or another board's too —, Ctrl+D puts copies beside the originals where they cover and touch nothing (`schematic.copy`). The copies get new designators, stand to each other as the originals, keep their turn, mirror, no-connect flags, picture and title; the connections among the copied parts are copied as new nets (a named net as NAME_2) with their drawn wires; a pin on a supply or ground stays on that supply; a connection to a part that was not copied is left out. In 3D the copies stand beside the originals, as Ctrl+D puts them there. **Mirror**: X (and the menu) flips a box, a connector or a two-terminal symbol left for right after its turn (`part.schematic.mirror`): a box's pins change sides and its header stays readable, a connector's pins face right, a flat resistor swaps its ends; a motor's or a battery's drawing cannot be mirrored. KiCad gets it as drawn. **No-connect flags**: a pin's right-click menu marks it "not connected" (`part.schematic.noConnect`), drawn as an ×; a connected pin cannot be flagged, connecting a flagged pin takes its flag away; the checks no longer ask for a flagged supply or ground pin, and the KiCad export writes it as a no-connect, so KiCad's ERC accepts it (`mirrored-native.test.ts`: ERC finds the open supply pins without flags and nothing with them, KiCad 10.0.8). **Labels by choice**: a net's menu "Draw as labels" draws a net that could be wires with its name at each pin (`Project.schematicLabels`, in `electrical/schematic/wires.json`); its drawn wires are kept for when it is wires again, the KiCad export follows the drawing. **What the sheet shows that it is not**: a pin resting on a pin or a wire of a net it is not on (it looks joined and is not), and a flagged pin that is on a net, are found from the drawing (`sheetFindings`) and marked on the sheet with a ringed "!" — so are the electrical checks of the sheet's parts (at a symbol's corner) and nets (once, at the net's first pin); the dock says "N problems" and goes from one to the next. **The menus**: a pin's (Connect from here, Mark as not connected), a symbol's gains Mirror, Copy, Duplicate (each naming how many symbols it takes) and Show on the PCB (the part selected on its board in the PCB place), a net's gains Draw as labels / as wires, the sheet's gains Paste here and Select all. **Agents**: `update_part` `schematic.mirror`, `move_schematic_symbols`, `copy_schematic_parts`, `mark_no_connect`, `draw_schematic_net_as_labels`; `get_schematic_sheet` gives each symbol's rotation, mirror and flags, a net drawn with labels by choice, and the page's `findings`; a paragraph in the server's instructions. Tested: the core (mirror layouts, group moves with carried wires, group touches, flags and the checks, labels through a merge and a removal, copies with their nets, supplies, wires, places and pages, the findings, the package round trip), the menus, the marks, the MCP tools end to end, KiCad's ERC and pin places. Tried in an isolated web sandbox on the hexapod, dark and light: a box around U1 and S2, both dragged with IMU_INT's bends carried, copy and paste at the pointer (supplies joined, IMU_INT_2 drawn), X on a servo driver and Undo, a pin's menu and its ×, a pin laid on a free pin marked, a right-drag pan, a net drawn as labels. |
| Schematic: narrow boxes | **A unit's box is narrow** (brief 141; `layoutOf` and `wideBox` in `src/core/schematic.ts`). A board or module is a box as wide as its longest pin name on the left plus its longest on the right; a pin with no side was counted on both sides, which doubled the box — it is now counted on the side it is drawn on. The catalogue's pins are named with the labels printed on their boards ("EN", "VBAT+", "OE", "V+", "3Vo", "SD2", "IO17", "ANT", "RF", "Shield"): what the brackets said is in each module's description or assembly notes. So the hexapod's regulator and logic power terminal went from 500 to 220 wide, its servo drivers from 620, its ESP32 and antenna from 340 — every box of the catalogue is 220 or less, and a test holds it within `WIDE_BOX` (240). A programmed unit's "Code" link stands just above the top right of its box, on its designator's line, so its title keeps the whole header. **Agents are told**: a paragraph of the server's instructions (why a box grows, short pin names, explanations in the description), the pin `name` of `define_module`, and its answer, which says when a module would be wider than 240 and which pin names make it so. The sample's Control & vision page places the Pi a fixed gap right of the ESP32's box, and its other pages were arranged again. Looked at in an isolated web sandbox on the hexapod, both themes. |
| Schematic: adding and documenting | **The right-click adds, and a page carries notes** (brief 166; `docs/schematic-feature-plan.md`; `core/schematicNotes.ts`, `core/commands/{schematicNotes,schematicAlign,partSwap}.ts`, `server/kicad/sheetNotes.ts`, `features/wiring/{sheetMenu,navigatorMenu,SheetNotes,SchematicFind,SchematicNoteDialog,SchematicNetDialog,SchematicRenameDialog,SchematicValueDialog}`). **The list**: the Schematic place was measured area by area — placing, connecting, editing, documentation, structure, navigation, checks, output — against Altium Designer and KiCad's Eeschema, each built, partly built or missing, in three steps; the first was built the same day. **Adding where pointed**: the empty sheet's right-click opens with Add a resistor / capacitor / inductor here, a component from the catalogue, a module here and Write a note here; the Add dialog opens on that family and page, and the part lands at the point (`part.add` `schematic`: there, or the nearest grid place around it where it covers no symbol and none of its pins touches anything, `schematicSlotNear`); a page shown empty keeps its view when its first part comes, and a selected part is only brought into view when it is not in view. **Connecting**: a click on a pin starts a wire, clicks on the empty sheet fix its corners (Backspace takes one back), a pin ends it — stored as drawn (`net.connect` `via`); a free pin's menu has Connect to ▸ GND and the supplies (ground first) and A net by its name… (a dialog of the nets, searched, supplies then signals) — in this model that is a power port and a net label, the sheet draws the symbol or the label; a wired pin's menu has Disconnect from *net*; a wire's menu Rename… and Delete connection. **Notes**: text on a page with or without a frame (`SchematicSheet.notes`, `schematic.note.set` / `.remove`), written from the right-click at its point, dragged on the grid, edited by a double-click, framed or deleted from its menu, removed with Delete, part of Fit view, kept in the package with its page and stamped as an edit of it; exported into the KiCad schematic as text (and a rectangle round a framed one) on the page that holds its parts — KiCad 10.0.8 reads it, finds no ERC error and keeps the notes when it saves the file (`notes-native.test.ts`). **Arranging**: Align ▸ for two symbols or more (edges, centres in a column or a row; distribute across or down for three), one step, snapped to the grid, runs drawn between two symbols that moved alike move along (`schematic.align`). **Change value…** on a standard resistor, capacitor or inductor opens the picker on the part as it is; Change gives the part another module in place — same id, connections, sheet, board and 3D places — refused when a pin on a net or a mounting point in use would be lost, the kinds differ, or the part is programmed (`part.swap`). **Delete** is in a symbol's menu. **Find** (Ctrl+F, or Find… in the menus): every electrical part and net of the robot by designator, name, value or net name; Enter opens its page or device group and frames it. **The menus of the place**: the navigator's groups (Add …, Show the list, Picture), a board (Open, Show its pages, Add a page, a component, a module, Rename, Picture, Export, Remove the board — not the first), a page (Open, Add a component, a module, New page, Rename, Delete the page — not the first; its parts go to the first page), a device (Show, Details, Manage, Picture and title, Show in 3D, Delete); a page tab (the same, with Close and Close the others); the System overview (Add a board, an actuator, a battery, a module; Connect pins; Find); a row of a list page as the thing it opens. The window had no way to delete a page or remove a board before. **The app's menu** (`ui/ContextMenu`) gained submenus: an item with `items` opens beside it, on the left when there is no room on the right, with the arrow keys. **Agents**: `add_part` `schematic`, `connect_pins` `via`, `set_schematic_note`, `remove_schematic_note`, `align_schematic_symbols`, `swap_part_module`; `get_schematic_sheet` gives a page's notes; a paragraph in the server's instructions. Tested: the commands (placing near a point, corners, notes and their package round trip, align, swap and its refusals), the menus, the KiCad export, the MCP tools; KiCad natively. Tried in an isolated web sandbox (dark and light) on an empty project and on the hexapod with clicks sent by the Browser pane: resistors, a capacitor and an inductor added where right-clicked, a wire with two corners, a free pin joined to VBAT, Find to R1, R2 changed to 4k7 0805, Align, a page added and deleted from the navigator, a note written, dragged and deleted, the System overview's menu. |
| Schematic: checking and pages | **KiCad's ERC on the sheet, and a page drawn as a printed schematic** (brief 166, step S2; `core/{schematicErc,schematicFrame,schematicShapes}.ts`, `core/commands/schematicPage.ts`, `server/kicad/{ErcService,sheetNotes}.ts`, `mcp/ercTools.ts`, `features/wiring/{SchematicErcPanel,SheetFrame,SheetShapes,SchematicFrameDialog,wireEdit,useWireDrag,navigatorMenu}`). **ERC**: Check — in the sheet's dock, ⋮ and the empty sheet's right-click — opens a panel over the right of the sheet; Run the check is a background job (`sch.erc`) that writes the whole robot's schematic for KiCad, runs `kicad-cli sch erc` and reads its report back with each item's pin in the project's own ids; the result is kept on the server for the project, sent to every window and read by agents. The panel says when it was run, how long it took and KiCad's version, counts errors and warnings, says when the schematic changed since, and lists the violations by rule in words (Pin not connected, Power not driven, Pins in conflict …), errors first; a click opens the page of its first part, selects its parts and frames them. While the schematic is as it was checked, each violation is marked at its pins on their page (else at its parts) beside the sheet's own marks, and counted in the dock's problems. On the hexapod KiCad finds nothing (0.7 s); a line sensor added with its supply open gave four errors at its VCC and GND (`erc-native.test.ts`: two outputs on one net and open supplies named pin by pin, flags taking them away). **Frame and title block**: a page's frame of a paper size (A4 … A0, landscape or upright) — the paper's edge, the border with its zones (1, 2, 3 … across, A, B, C … down) and the title block at the bottom right: the robot and the page, the board, page n of m, revision, company and who drew it, the date the page was last edited, the paper. Frame and title block… (the empty sheet's right-click) places it round what the page draws on the smallest paper that holds it, or on the paper chosen; the title block's company, revision and drawn-by are the project's, the same on every page (`Project.titleBlock`, `electrical/schematic/title.json`). The frame takes no clicks; Fit view includes it. In the KiCad export every page's title block says the same. **Lines, arrows, rectangles**: Draw from here ▸ on the empty sheet's right-click, then a click where it ends; dragged, dashed or solid, an arrow turned into a line and back, deleted (Del, or its menu); exported to KiCad as polylines and rectangles. KiCad 10.0.8 keeps the notes, the shapes and the title block when it saves the file (`notes-native.test.ts`). **Pages in order**: Move up / Move down on a page's right-click in the navigator and its tab; the first page stays first. **Wires**: a selected net's bends are handles, dragged anywhere — the bends beside follow along their shared segments, a pin holds a bend next to it at its height —, and Shift+drag on a segment breaks it into a bend where it is taken. **Net class**: a wire's right-click has Net class ▸ — the page's board's classes with the net's own marked, and "the board's own rules" — set through the same guarded record as Board setup (brief 127); a board without classes says where they are made. **Agents**: `run_schematic_erc`, `get_schematic_erc`, `set_schematic_frame`, `set_schematic_shape`, `remove_schematic_shapes`, `move_schematic_sheet`; a page's frame and shapes are in `get_schematic_sheet`'s sheet; a paragraph in the server's instructions (run the check before a schematic is called done). Tested: the frame's geometry and placement, the commands and their refusals, the package round trip, the ERC's key and groups, the marks, bends and breaks, the menus, the MCP tools, and KiCad natively. Tried in an isolated web sandbox on the hexapod (dark) with the Browser pane's clicks: the check run, a violation clicked and its marks, a frame and title block saved and fitted, a rectangle drawn round a part, IMU_INT's bend dragged, the Net class submenu. |
| Schematic: rules and channels | **How strict the check is, what a wire must keep on the board, a circuit repeated** (brief 166, step S3a; `core/{schematicErcSettings,schematicDirectives}.ts`, `core/commands/{schematicErc,schematicCopy}.ts`, `server/kicad/schematicProject.ts`, `mcp/{ercTools,schematicTools}.ts`, `features/wiring/{SchematicErcSettings,SheetDirectives,SchematicLengthDialog,SchematicRepeatDialog}`). **Rule check settings**: the rule check panel's settings button opens a dialog of two tabs — **Rules**: each of KiCad's 43 rules (pins, wires and labels, names, buses, parts and units, libraries) in words with Error / Warning / Ignore, a dot where it is not KiCad's default; **Pin conflicts**: KiCad's map of twelve pin kinds, the lower half, a click cycling a cell fine → warning → error and its mirror with it, changed cells outlined. KiCad's defaults are those every template and demo of KiCad 10.0.8 writes. Kept with the project as what differs (`Project.ercSettings`, `electrical/schematic/erc.json`, one Undo step, `schematic.erc.settings`), written into the KiCad project the check, the export and the fabrication package run on (`erc.rule_severities`, `erc.pin_map`), and part of the check's key, so a result is out of date when they change. KiCad follows them (`erc-native.test.ts`: a rule set to ignore and an output pair allowed vanish from its report, and come back on reset). **Directives**: a wire's right-click has **Differential pair ▸** — the other half of the net's name first (USB_DP with USB_DN, CLK+ with CLK−, TXP with TXN), then a net joining the same parts (a UART's two lines), then by name; a bare last P or N is a half only when the other half is there ("ESP" is not) — and **Length target…** (a dialog: length and tolerance, a paired net's being its pair's). They are the board's routing rules (`Pcb.routing`, briefs 111, 127), stored with the guard of what they were, as Board setup stores them — the pair's width the net's class track width or the board's signal width, its gaps the clearance. A tag on the wire says them ("USB + · 50 ±1 mm", "pair −" when the pair has no common name), placed beside one of the net's wires where it covers no symbol, pin label, wire name or other tag. **Repeat as channels…** on a selection: N more copies (1–31) across or down, each its own nets numbered on (PWM_2, PWM_3 …) with their drawn wires, supplies shared, a connection to a symbol not repeated left out, the copies standing further on in 3D too — one step (`schematic.repeat`). **Agents**: `set_schematic_erc_settings`, `get_schematic_erc_settings` (every rule with its severity, its default and what it means; the map), `get_schematic_erc` says what differs; directives through `set_pcb_configuration` routing, and `get_schematic_sheet` gives each net's (pair, half, partner, length); `repeat_schematic_parts`; a paragraph in the server's instructions. Tested: the settings and their refusals, the package round trip, the key, KiCad natively; names read as halves, partners ranked, pairs, lengths and their removal; repeats with their nets, supplies and places; the menus; the MCP tools. Tried in an isolated web sandbox on the hexapod (dark) with clicks sent from the page: the UART pair made from ESP_TO_PI's menu (after a fix: "ESP" had been read as a positive half), taken apart and made again, an 80 ± 2 mm length, both tags placed clear of U2's labels, the settings dialog with an output pair turned to a warning, saved and read back over MCP, KiCad's check clean with it, R1 repeated twice on the servo page with its +3V3 shared. |
| Schematic: buses and 45° wires | **A bus gathers nets on a page; a wire can slant** (brief 166, step S3b; `core/schematicBuses.ts`, `schematicRouting.ts` and `schematicWires.ts` (45° runs), `core/commands/schematicPage.ts`, `server/kicad/{sheetBuses,sheetWires,schematic}.ts`, `features/wiring/{SheetBuses,SchematicBusDialog,SchematicSheet,WireEditor}`). **Buses**: Draw from here ▸ A bus on the empty sheet's right-click, then a click for each corner — each stretch across or down, square to the one before —, Backspace takes one back, Enter ends it and opens the bus dialog: its name (a common start of its members' names offered, DATA from DATA0 …) and its members, a checklist of the page's nets — not supplies, not nets on another bus of the page, not names KiCad cannot hold in a bus — and the label KiCad will get, NAME{A B}. A bus is page data (`SchematicSheet.buses`, saved with the page): a name, its members by net id, its line. On the page each member is drawn from each of its pins to its own entry on the bus — routed round the symbols as any wire is, the nearest free place along the line, never another member's —, the 45° entry, and its name beside it; its pins are not wired to each other there. The bus is a thick line in the wire's colour with its name in italics; its right-click has Members and name…, Draw its line again, Delete the bus (its nets are drawn as wires again). A member whose net goes leaves the bus, and the bus goes with its last; nets merged keep their place; the page is stamped as edited. The page's thumbnail draws it too. **KiCad**: every stretch a `bus`, every entry a `bus_entry`, a global label of the net's name at each entry — what joins a member's pieces in KiCad as on the sheet — and a group bus label NAME{A B C} on the line; the EDA core has no object for the first two, so they are written into the page as KiCad writes them. A member with pins on other pages keeps its labels and gets no entry (said in the export's warnings). KiCad 10.0.8 reads H1 with its UART pair on a bus: the bus, four entries, the label, an ERC with nothing to report, and its own netlist joining the same pins (`bus-native.test.ts`). **45° wires**: while a wire is drawn from a pin, Shift+Space switches square and 45° corners (the hint says which; kept for the next wire); a 45° run goes straight, then slants the rest of the way at 45°, and into the last pin slants first so it arrives straight; with no corner clicked, straight out, the slant, straight in. Stored as the run's `diagonal`; its slants are drawn again between its bends when they move; the editor gives a slanted segment no drag handle. The sheet's geometry (whether a point is on a wire, junctions, trunks) holds for slanted runs; hops are drawn between straight wires only. KiCad reads a 45° run as wires joining its pins, with a clean ERC (`diagonal-native.test.ts`). **Agents**: `set_schematic_bus` (name, members by name or id, line), `remove_schematic_buses`; `get_schematic_sheet` gives the page's buses and says of each member `drawnAs: bus` with its entries and wires; `diagonal` on `draw_schematic_wires` and `connect_pins`; a sentence in the server's instructions. Tested: entries, members drawn to the bus, refusals, the package round trip, pruning; 45° paths, stored runs, slanted segments kept whole; KiCad natively for both. Tried in an isolated web sandbox on the hexapod with the Browser pane's clicks: a bus drawn between the computers from the menu, its line ended with Enter, UART chosen with both lines, drawn with its four entries and names; its right-click; a wire from U1.D4 to U2.GPIO23 drawn with 45° corners after Shift+Space, read back over MCP. |
| Schematic: symbols | **A box drawn as a datasheet draws it; a connector turned** (brief 166, step S3c; `core/schematicSymbolEdits.ts`, `core/schematic.ts` (the layout of a box on four sides), `core/commands/schematicSymbol.ts`, `core/project.ts` (`makeLookup`), `features/wiring/{SchematicSymbolDialog,SymbolBox}`). **The symbol editor**: Edit symbol… on the right-click of a unit drawn as a box opens the pins grouped by side — Left, Top, Right, Bottom with their counts —, each with ↑ ↓ and its side to choose, beside the box drawn as it will be. Saved, every symbol of that module follows ("All 3 symbols of it follow (U1, U4, U7)"); "The module's own" takes the edit away. It is kept per module in the project (`Project.symbolEdits`, `electrical/schematic/symbols.json`, one Undo step, `schematic.symbol.set`): every pin once with its side, the order each side reads. The project's lookup gives the module with its pins on their sides and the order (`ModuleDef.schematicPinOrder`) — the same object for the same edit, so its layout is kept —; the module, its pins' order (what KiCad numbers them by) and every connection stay. A module may now say top or bottom for a pin itself. **Four sides**: pins on top and at the bottom stand a grid step apart, centred, on the grid; their names run down the box from under its header (top) and up from its bottom edge, read upward as KiCad writes them; the box grows to hold them, and its designator and name under it step clear of them. KiCad gets the pins where the sheet has them: H1's vision computer with 3V3 and 5V on top and GND at the bottom has a clean ERC and every net holding its pin (`symbol-native.test.ts`). **Connectors** turn in quarter turns like a resistor (R, the menu, `update_part` `schematic.rotation`): a pin header's column of pins lies as a row, its numbers beside its leads; in the same native test a turned 1×3 header wired to the controller and ground is clean. **A fix found on the way**: a route the router took past its turn and back (up two steps from a pin, down one, then across) was drawn with the overshoot as a dangling stub — the path's points were simplified but not its segments —; KiCad reported it as a wire end open. The segments are now made from the simplified path. **Agents**: `set_schematic_symbol` (every pin with its side, in order; null for the module's own) and a sentence in the server's instructions. Tested: the layout on four sides (grid, order, room), the command and its refusals, the package round trip, the lookup's same object; KiCad natively. Tried in an isolated web sandbox on the hexapod: the editor opened from U2's right-click, 3V3 and 5V put on top and GND at the bottom, the preview, saved; the sheet's pins and rotated names read back from the page. |
| Schematic: KiCad's libraries and schematics | **A part of KiCad's libraries, and a schematic drawn in KiCad, opened here** (brief 166, step S3d; `core/kicadSexpr.ts`, `core/kicadLibrary.ts`, `core/kicadSchematic.ts`, `core/commands/kicadPart.ts`, `server/kicad/{KicadLibraries,KicadSchematicImport}.ts`, `mcp/kicadLibraryTools.ts`, `features/library/KicadPartPicker.tsx`). **KiCad's libraries** are read where KiCad installs them, beside kicad-cli (`share/kicad/symbols`, `footprints`), indexed once in the background (223 libraries, about a second); nothing is copied but what an added part needs. **From KiCad** — a tab of the Schematic's Add → Board component, and "Add a part from KiCad's libraries…" on the empty sheet's right-click: a search by words of the name, description and keywords (every word must match, the name first); a symbol picked shows its pins, units, description and datasheet; its footprint is chosen among its own and those its filters allow, likeliest first (by the filter KiCad lists first, then one named with as many pins, then the plainest — LM358 gets SOIC-8 first, not the Sipeed module a `*SIP*` filter also allows); the symbol as the sheet will draw it and the footprint to scale are shown before it is added. Added, the symbol becomes a module of the project (`kicad.<library>.<symbol>.<footprint>`; `part.addModule` defines it and adds the part as one Undo step, and reuses it when it is there): its pins with their numbers, names (KiCad's ~{RESET} written /RESET) and kinds (a power input named as a ground is ground; V− stays a supply), on the sides its drawing gives them, in that order; Device R, C, L — small and polarised (CP) too — drawn as the studio's own symbols with their values; the footprint's pads joined to the pins by number (a pad with no pin, a mounting tab, left out; a pin with no pad said); a block of the footprint's size in 3D. **Several units of one chip** are one box, each pin saying its unit ("- A", "OUT B"); a unit of supplies alone (V+, V−) says none. **A footprint** is read with surface-mount and plated pads — rectangles, rounded rectangles, circles, ovals, turned by quarter turns —, holes not plated, an exposed pad in pieces as one terminal, pads without a number (paste windows) left out and counted; a custom pad, another angle or a slotted or offset drill is refused with the reason. **Opening a schematic drawn in KiCad**: Open project takes a `.kicad_sch` or `.kicad_pro` (a third choice of its dialog), and so does `open_project`. KiCad says what is connected — `kicad-cli sch export netlist`, its hierarchy, units and power symbols resolved —; the sheet files, walked from the root (a sheet's file relative to the sheet that draws it), say how each symbol is drawn (the schematic's own copy of it) and where it stands; footprints come from the project's own `fp-lib-table` (`${KIPRJMOD}`, and `$(KIPRJMOD)` as older projects write it) or KiCad's. The result is a new project of one board: a page for each page of the hierarchy (one sheet file drawn twice is two pages), each component a part under its KiCad reference at its place (moved to the nearest place where none of its pins touches another), a two-pin standard symbol KiCad turned lying the same way, pins KiCad flags not connected flagged; every net with its label's name (the page's path added where two pages use the same name), nets KiCad leaves unnamed named here; in 3D the parts in rows on the ground. The wires are not taken over: the studio draws each net again. Parts without pins (mounting holes, logos, fiducials) are left out, and they and every footprint not found or not drawable come back as warnings. The reading and building run in the compute worker (brief 154); the server's thread runs kicad-cli, reads the files and finds sub-sheets and footprints by a light scan. **On the way**: a board's and a page's list of parts looked every part up again — quadratic, and cubic in a loop —; they are linear now (`core/boards.ts`, `core/schematicSheets.ts`), for every page view. **Agents**: `search_kicad_symbols`, `get_kicad_symbol`, `add_kicad_symbol`, `open_project` on a `.kicad_sch` / `.kicad_pro`, and a paragraph in the server's instructions. **Tested**: KiCad's own LM358 (three units, SOIC-8, its filters), Device:R, an ATmega328P in TQFP-32, a QFN's turned pads and what is refused; the search, the footprint ranking, adding twice reusing the module; KiCad's complex_hierarchy demo opened — its three pages, references, standard symbols, a turned capacitor, flags, footprints — with every net equal to KiCad's, pin for pin, and the same connections back through the studio's own KiCad export (`kicadOpen-native.test.ts`). Every one of KiCad 10.0.8's 16 demos that has a schematic opens (15 to 1,489 parts, up to 73 pages; the largest in 4.4 s — 50 s before the part lists were made linear). Tried in an isolated web sandbox: From KiCad searched, LM358 picked with its SOIC-8, previewed and added on the sheet; complex_hierarchy opened over MCP and its pages looked at. |
| Schematic: a component from nothing | **A component no library holds, defined in the window** (brief 166, step S3e; `core/componentSpec.ts`, `core/commands/kicadPart.ts` (`component.define`), `server/kicad/components.ts`, `mcp/componentTools.ts`, `features/library/ComponentEditor.tsx`, `features/wiring/SchematicComponentDialog.tsx`). Add → Board component → **New**, and "Define a new component here…" on the empty sheet's right-click: its name, designator letters (U, J, Q …), kind and what it is; its **pins** by number with their names, kinds (input, output, in / out, power in / out, ground, passive) and sides — added row by row, moved up and down, or **a datasheet's pin table pasted** (tabs, commas or spaces; headings skipped; a kind not given worked out from the name — GND a ground, VCC or 3V3 a supply, else in / out; sides as a DIP is drawn, the first half left); its **footprint** searched in KiCad's libraries by words ("SOIC 3.9x4.9", "PinHeader 1x06 2.54 Vertical"; one with as many pads first), or none yet. Before anything is saved the symbol is drawn as the sheet will draw it, beside the footprint to scale, and what does not fit is said: a pin with no pad of its number (not soldered to anything), a pad with no pin (left off the board — the model holds a pad only for a pin — "give it a pin to keep it"). It becomes a module of the project, `component.<name>`, drawn as a box (`schematicPinOrder` the order written), its pins' ids their numbers, a block of the footprint's size in 3D, and a part of it is placed where right-clicked — one Undo step. **Edit component…** on its right-click (only for the project's own board components drawn as a box; others keep Edit symbol…) opens it again as drawn — a symbol edit's sides included, put away on saving —, offering its footprint whole again; saved, every part of it follows, a pin it lost is taken off its net (said first), and what the module said beyond it — its pins' functions and voltages, its picture, its 3D body when the footprint is kept — stays. **Agents**: `search_kicad_footprints`, `define_component` (kinds and sides worked out when left out; `moduleId` to change one; `place` to add a part), and a paragraph in the server's instructions. Tested: pasted lists, the module and its pads, refusals, reading back and editing, the command with its symbol edit and lost pins (core); KiCad's footprints read, two parts wired line for line with a clean ERC and KiCad's netlist the same, an edit's warnings (natively). Tried in an isolated web sandbox on the hexapod, light and dark: a sensor defined from the right-click with a pasted list and a header footprint, placed; edited (a pin removed, one added) from its right-click; `define_component` over MCP with KiCad's SOT-23-5. |
| Schematic: sub-components | **A chip of many pins drawn in several boxes, one part in one bundle** (brief 166, step S3g, brief 179; `core/schematicUnits.ts`, `core/schematic.ts` (`unitsLayout`), `core/schematicSymbolEdits.ts` (`units`), `core/commands/schematicSymbol.ts`, `features/wiring/{SymbolBox,SchematicUnitsDialog}.tsx`, `features/details/PartHero.tsx`). **The model**: a module may name its sub-components (`units`, 2 to 32) and say which each pin is in (`unit`, the first when absent); a project's symbol edit may split any box its own way (`units: { names, of }`, fewer than two names draws one box) without changing the module; a part keeps where each of its boxes stands from its first (`schematic.units`), in a row until moved. **Drawing**: each sub-component is a box of its own pins — the first with the part's picture and code link — called as KiCad and Altium call them (U2A, or U1 · PA for a named one); all inside a **bundle**, a dashed frame on a faint ground with the part's reference and name and "one part · 4 sub-components · one footprint"; the layout around them holds every pin and stroke where it stands, so wiring, touch-connecting, findings, buses, Find, copies and the KiCad export read the part whole. **In the window**: Sub-components… on a box's right-click — Split at a click (Supplies apart; By name: ports, banks), the sub-components as chips to rename, add or take away, the pins by sub-component with boxes to tick and move, the part drawn as it will be; a box is dragged alone (its first moves the part, the others stay), the bundle's name drags them all; box select takes the bundle. **KiCad**: KiCad's own multi-unit symbols (an op-amp's A, B and supplies) come with their units; the export writes a split part as one KiCad symbol whose boxes stand where the sheet draws them — one component, one footprint, its pins numbered as before — and KiCad 10.0.8 reads LM358 in its three units and a microcontroller split by ports with a clean ERC and the same nets (`units-native.test.ts`). **The footprint in Details** (brief 179): a square button on a part's 3D picture shows its footprint as the PCB draws it, to scale, with its name and pad count, and back — in every place's Details, for a part with a footprint. **Agents**: `set_schematic_units` (sub-components with their pins, a split "power" or "prefix", [] for one box, null for the module's own), `move_schematic_unit`, each part's units and bundle in `get_schematic_sheet`, and a sentence in the server's instructions. Tested: suggested splits, the layout in a row and placed, the commands, a copy keeping its places, refusals (core); the tools (server); KiCad natively. Tried in an isolated web sandbox: KiCad's STM32F411 split by ports into PA, PB, Other and Power and LM358 in its units, each drawn in its bundle; U2C dragged alone and stored; LM358's Details switched to its SOIC-8 footprint. |
| Schematic: design blocks | **A piece of circuit kept and placed again, here or in another project** (brief 166, step S3f; `core/designBlocks.ts`, `core/commands/designBlock.ts`, `server/blocks/DesignBlocks.ts`, `mcp/designBlockTools.ts`, `features/wiring/{DesignBlockPicker,SchematicBlockSaveDialog}.tsx`). **Saving**: Save as design block… on a symbol's right-click (the selection when it is in it) — a name and what it is for, the block drawn as it will be placed, what it holds ("3 parts · 5 connections · joins +5V, +3V3, GND") and which connections also reach symbols not saved (it keeps them only among its own). A block holds its symbols where they stand to each other, from the top-left of what it draws (symbols and the bends of its drawn wires); the connections among them with their names (an automatic N$… name is not kept) and drawn wires; each supply its pins are on, by name; each part's turn, mirror, no-connect flags, picture and title; and a copy of every module of its parts a project may lack — the source project's own and the person's library's (the catalogue's and the standard libraries' resolve everywhere). It is kept on this computer, one JSON file each in the data folder's `blocks/` (format 1), written whole; a name already kept is kept beside it (-2) unless it is replaced; a file that is not a block is named, never deleted. **Placing**: Add → **Design block** (a seventh kind) and "Place a design block here…" on the empty sheet's right-click — the blocks kept, searched, each with what it holds, where it came from and when; the one chosen drawn; Delete… after a second click. Placed (one Undo step), its parts get designators of this project and stand as saved, its top-left where right-clicked, else right of what the page draws — its symbols and its hand-drawn bends — so nothing rests on what is there; its connections and drawn wires come with it, a name taken named anew (LIGHT_2); a supply pin joins this project's net of that name, made when it has two pins or more, else said (unjoined); a carried module the project already has the same is used, a different one of the same id is kept apart under an id of its own (said: renamed), a part whose module nobody has refuses the whole. In 3D the parts stand in a row beside the robot. **Agents**: `list_design_blocks`, `get_design_block`, `save_design_block`, `place_design_block`, `remove_design_block`, and a sentence in the server's instructions. Tested: a block's capture (supplies, left-out connections, turns, drawn wires, carried modules) and its file round trip; placing into another project (new designators, nets, a bend as far from its symbols as it was, rotation), again where there is a ground, a different module of the same id, a missing module, refusals (core); the hexapod's two computers and IMU kept and placed in a new project — the same pin pairs joined, placed twice with nothing resting on a wire of the other (the test caught that a block's drawn lane left of its symbols fell on the first one's pins, found in the sandbox) — saving beside and over, an unreadable file, removing (server). Tried in an isolated web sandbox, light and dark: the block saved from the hexapod's right-click, placed into a new project from the right-click, and over MCP. |
| Schematic: the agent's loop | **An agent writes a page in one call, sees how it reads, and mends it** (brief 196; `docs/schematic-agent-plan.md`, step A; `core/commands/schematicWrite.ts`, `core/schematicNear.ts`, `core/sheetReview/`, `mcp/schematicWriteTools.ts`). **A page in one call**: `write_schematic_page` — parts to take out, new parts by module (catalogue, library, a standard choice, the project's own) with a key of the agent's own so their pins are named in the same call ("PULLUP.1"), the project's parts by designator (put on the page or moved), connections, no-connect flags; an actuator or a battery goes to its device view. One command (`schematic.write`) made of the commands a person's edits are — one Undo step in the Schematic's history —; `preview` works it out on a copy and stores nothing. The answer: the designators the keys got, what was added, moved, removed, connected and placed, and the page's review. **Placed by its connections**: a part given no place goes, once everything is connected, by what it joins on its page — a two-terminal part between two signals lies between their pins, turned along the way from one to the other, each pin toward its own; one that hangs on one signal stands out from that pin six grid steps, its connected end toward it; a part on supplies alone stands upright by the rail pin of the chip that shares most of its nets (the one of more pins), its rail on top, as decoupling is drawn — or of the part named by `near`; supplies and ground never pull; chips are placed before what hangs on them. Then the nearest free grid place where it covers no symbol, none of its pins touches anything and it lies on no label. **How a page reads**: `review_schematic_sheet`, and every write — findings of nine rules, each a module of `core/sheetReview/rules` behind `SheetRule`, listed in `SHEET_RULES`: a pin resting on what it is not joined to, symbols over each other, symbols closer than a grid step, a label on a label or on another symbol, a wire across a symbol, a detour, a run of many bends, a net of many crossings, a symbol past the frame — each with its severity, a sentence, where and what it names, errors first; and the page's numbers (symbols, nets as wires and as labels, crossings, bends, wire length), to compare arrangements. A rule that fails is reported, the others run. The server's instructions tell agents to work in that loop. Nothing was added to the window. Tested: the write (keys, placement, refusals that change nothing), placement (between, hanging, decoupling by `near` and by the chip, never by another capacitor), the rules and a failing one, the tools end to end (preview stores nothing, one Undo). Tried in a sandbox through MCP: an ESP32 and an MPU-6050 on I²C with two pull-ups and two decoupling capacitors, written in one call with no place for the passives — first with both capacitors by one chip and a label on a label, which the review and a picture showed and the placement was mended for; then no finding. |
| Schematic: the electrical review | **What the design means electrically, worked out by the software for the agent to decide on** (brief 196, step B of `docs/schematic-agent-plan.md`; `core/electricalReview/`, `core/rules.ts`, `mcp/electricalReviewTools.ts`, `features/wiring/ElectricalReviewSection.tsx`). **The facts** (`electricalView`): every net is ground, a supply rail or a signal; a rail's voltage is what its supply outputs give (a battery's full charge as its peak), else what its name says ("+3V3" 3.3 V, said as such), its loads the supply inputs on it with the range their modules accept and the currents their data states; every part is a chip soldered bare (a part of KiCad's libraries or defined here), a bought board, a resistor, a capacitor, a motor, a battery …; a part's logic level is what its data states (a programmed board's logicVoltage), else the lowest supply it is given (said as assumed). **Eight rules**, each a module behind `ElectricalRule` in `ELECTRICAL_RULES`: supplies of different voltages on one rail; a supply input outside its range; a signal driven above an input's level (an I²C line's level is the rail its pull-ups pull to); a capacitor past its rated voltage or 80 % of it; an I²C line without a pull-up (a note when a bought module on it may carry its own); a bare chip's supply without a capacitor to ground; a bare chip's enable, reset or boot pin left open and not flagged; a rail whose loads' rated currents together pass its supply's limit (their stall currents: a note, the worst case). A finding that rests on data assumed rather than stated is a note. Both this and the page's review run on one runner (`core/rules.ts`: `Rule` with id, title, what, check; `runRules`), and every rule has a title for the window. **For agents**: `review_electrical` — the findings with their parts, pins and nets, and every rail with its voltage, peak, where it comes from and what gives it; a paragraph of the server's instructions tells them to run it with the ERC and decide on each finding. **For the person**: the top of the existing Check panel — "Design review · as you edit", the rails as chips, the findings by rule, a click showing the part on its page —, KiCad's check below; no new control. On the hexapod: no error or warning; notes that its I²C lines have no pull-up on the carrier (its PCA9685 boards and IMU breakout may carry their own) and that each 6 V servo rail's nine servos stall at 20.7 A together against a 10 A UBEC. Tested: every rule with a case that finds and one that does not, the voltage of a name, the rails, the tool end to end, the panel's section by render. Looked at in a sandbox on the hexapod in both themes. |
| Schematic: all pins, no Tidy | **A sheet opens with every pin shown** (brief 143; `SchematicSheet.tsx`): the dock's "All pins" is lit until the person chooses "Connected pins" (it was the other way round on a board's sheets; a device view already opened so). **"Tidy sheet" is gone** from the dock and from the sheet's right-click menu. The `schematic.arrange` command and the agents' `tidy_schematic` stay: the sample's generator arranges its two plain pages with it. Looked at in an isolated web sandbox on the hexapod. |
| Standard board components | **Resistors, capacitors and inductors are standards, not catalogue entries** (brief 134; `library/`, `src/core/library`, `features/library`). A part is one choice — family, package, value, and for a capacitor its rated voltage and dielectric — and its module is **made from its id** (`std.r.0603.10k.1pct`, `std.c.0603.100n.50v.x7r`, `std.c.tant-b.10u.16v`, `std.l.pwr-4x4.4u7`): every lookup resolves it (`makeLookup`), nothing lists thousands of parts, and a project's package carries a copy of the ones it uses. **What there is**: thick-film chip resistors 0402 … 2512 and metal-film axial ones (DIN 0204, 0207, 0309, 0414); capacitors — ceramic chip (MLCC) 0402 … 2220 in X7R / X5R / C0G, tantalum chips case A … X, aluminium cans surface-mount (Ø4 … Ø10) and radial (Ø4 … Ø18), ceramic discs, dipped tantalum beads; inductors — chip 0402 … 1812, shielded power 3 × 3 … 8 × 8, axial, drum: 61 packages. **Values** are IEC 60063 (E24 / E96 for resistors, E6 / E12 / E24 for the rest) in each technology's range, read as people write them ("4k7", "100n", "2u2"); one that is not standard is refused with the nearest two named. **Exact where it can be**: each package's land pattern, courtyard and silkscreen are KiCad's own, converted (section 2b); chip resistors and axial resistors carry the power and working voltage of the general-purpose class of their size, capacitors the voltages and tolerances their kind is made in, each read from a datasheet named in `library/README.md`; a polarised capacitor has pin 1 as + and says how its body shows it. **Each part has** its schematic symbol (resistor, capacitor, polarised capacitor, and the new inductor of four bumps) with its value and what it is under it ("Tantalum · 16 V · case B"), a **picture** drawn from its package — a chip with its marking code, an axial resistor with its colour bands worked out from its value, a tantalum block with its + bar, a can with its black mark — shown small beside its symbol on the sheet and large when pointed at, a 3D body from the same dimensions, and its footprint. **In the window** (laid out by brief 140, mock-up `docs/component-picker-mockup.html`): Schematic → Add → Board component opens on a row of the app's tabs — Resistors, Capacitors, Inductors and, at its end, From the catalogue (the old list). Under a family's tab: the kinds as picture cards in two columns, Surface-mount and Through-hole, named without the family word ("Tantalum chip"), with how many sizes and whether polarised, and a line of what the chosen kind is; the packages; the value and its ratings on four columns that meet the cards' middle line; and the chosen part — its name over three equal tiles, as it looks, as its symbol and as its footprint to scale. What was chosen in a family is kept while another family is looked at. Board and sheet stand side by side under a line, and the dialog keeps one size while its kinds and tabs change (its fields scroll). **Agents**: `list_standard_components` (families, packages with footprints and ratings, values, voltages, polarity), `standard_component` (the module id for a choice, optionally placed; it says what would be valid), a hint in `search_catalog`, and a paragraph in the server's instructions telling them to use these instead of defining their own. |
| Standard bearings | **A bearing is found by the code printed on it** (brief 148; `library/mechanical/bearings`, `src/core/library/bearings.ts`). The library holds rolling bearings as tables — a row is a bearing: its designation, the boundary dimensions of its standard, and what a maker's catalogue lists for it (basic dynamic and static load ratings, limiting speed with grease, mass) — and makes the part from the row: **2,460 bearings from 1,418 rows in 166 kB**, built in about 15 ms the first time one is asked for. **What there is**: deep-groove ball 60, 62, 63, 64, thin 67 / 68 / 69 and narrow 160, bores 10–200 mm, open and — where the catalogue lists a sealed version — Z, ZZ, RS, 2RS; miniature 68x … 63x and the MR series from 1 mm bore, with the wider shielded bearing where the table has one; flanged F and MF (the flange of the shielded bearing its own); angular contact 70 / 72 / 73 at 30° and 40°; double-row 52 / 53 (= 32 / 33); self-aligning 12, 22, 13, 23; cylindrical roller NU / NJ / NUP / N in 10, 2, 22, 3, 23 (which designs a size is made in, as the table says); tapered 302 … 332; drawn-cup needle HK / BK; needle NA49, RNA49, NK, NKI; thrust ball 511 … 514; needle thrust AXK with AS washers; linear bushings LM, LM-L, LME and flanged LMF, LMK; spherical plain GE; rod ends SI / SA (an eye with its threaded shank, a `thread` port); crossed-roller rings RB — the bearing of robot joints. **Its id is its designation** (`bearing.ball.6204zz`, `bearing.ball.6204-2rs`, `bearing.cylindrical.nu205`, `bearing.needle.hk0810`, `bearing.rod-end.sa10e`): the 43 bearings the catalogue listed by hand are the same ids, now made by the library, so saved projects and the hexapod (F693ZZ) were not touched. **Found as people write it**: `bearingByDesignation` takes "6204 ZZ", "6204-2Z", "6204-2RS1", "6204DDU", "61804-2Z" (the ISO name of 6804), "618/5", "3204" (= 5204), "NU 204 ECP", "30204 J2/Q" — makers' spellings of shields and seals are the same closure, and what a maker adds after the designation (clearance, cage, grease) is not another size; a digit is (62045 is nothing), and so is the letter of a contact angle (7204AC is not the 7204A). **Found by the room there is**: `findBearings` by bore, largest outside diameter and width, type, least dynamic load rating, closure. **Exact where it can be**: every row of an ISO 15 series is held to the plan itself — outside diameter by its diameter series, width by its dimension series (578 rows; the plan is a fixture transcribed from the standard, section 2b); tapered, thrust and needle sizes agree between two makers' tables wherever both list one; a part's description says which catalogue its ratings are quoted from and that another maker's may differ. A bearing is drawn as its rings and what is seen between them — shields grey, seals black, a cage brass — inside its true envelope, with ports `bore`, `outer`, `face_a`, `face_b` (`flange` on a flanged one). **In the window**: Add → Part searches the catalogue and the library as one (`searchCatalog`): typing a designation brings the bearing it names first, then the others that start so ("620"), a size ("20x47x14") every bearing of that size; the list draws 250 rows and says how many more there are; the group and kind counts are of all of them. **Agents**: `find_bearing` (a designation, or a place: bore_mm, max_outer_mm, max_width_mm, type, min_dynamic_load_N, closure; `place` adds it), `list_standard_bearings` (the series with what each carries, bores, designs, closures, where its rows were read), `search_catalog` finds them too, and a paragraph in the server's instructions. A project's package carries a copy of every library bearing it uses, like any standard part. Tested: every bearing through the module gate under an id of its own and inside its envelope, the old ids with their sizes, the ISO 15 plan, designations as written, what a table says about shields and seals, fitting a place, the search, the MCP tools. Looked at in an isolated web sandbox on the hexapod, both themes: a search by designation with the part turning in 3D, a rod end, a library part added over MCP and found by the interference analysis like any solid. |
| Standard fasteners | **A screw, a nut, a washer, a circlip or a pin is found by its standard and its size** (roadmap item 20, after brief 148; `library/mechanical/fasteners`, `src/core/library/{fastenerData,fasteners}.ts`). The library holds fasteners as tables — a row is a size: per thread, shaft, bore or pin diameter the dimensions its standard gives — with, for a screw or a pin, the nominal lengths of the standard; a part is made from a row and a length: **1,607 fasteners from 393 rows in 46 kB**, built in a few milliseconds the first time one is asked for. **What there is**: socket head cap screws ISO 4762 (M1.6 … M24), button head ISO 7380-1 (M3 … M16), countersunk ISO 10642 (M3 … M20) and hex head screws ISO 4017; socket set screws with a flat, a cone and a cup point (ISO 4026 / 4027 / 4029); hex nuts ISO 4032 and thin nuts ISO 4035; nylon-insert lock nuts ISO 7040 and the thin ISO 10511; plain washers — normal ISO 7089, small ISO 7092, large ISO 7093-1; retaining rings for shafts and for bores, DIN 471 and DIN 472, 3 … 300 mm; hardened dowel pins ISO 8734 and parallel pins ISO 2338, Ø1 … Ø20. **Its id says what it is** (`fastener.screw.shcs-m3x10`, `fastener.screw.bhcs-m4x8`, `fastener.screw.fhcs-m4x10`, `fastener.screw.hex-m8x25`, `fastener.setscrew.cup-m4x6`, `fastener.nut.hex-m3`, `fastener.nut.lock-m5`, `fastener.washer.m3`, `fastener.washer.large-m5`, `fastener.ring.ext-20`, `fastener.ring.int-47`, `fastener.pin.dowel-6x30`): the 29 screws, nuts and washers the catalogue wrote by hand are the same ids, now made by the library with the envelope, the ports and the mass they had — a test holds each to the old tables — so saved projects and the hexapod were not touched (its package changed only in the copies of the eight fasteners it uses, which say more now). The catalogue shows 117 popular sizes; the M3 standoffs, which no standard's table holds, stay written by hand. **Found as people write it** (`fastenersNamed`): "ISO 4762 M4x16", "DIN 912 M4x16" (the DIN number a standard replaced), "M3x10 SHCS", "button head M4x8", "M5 nyloc", "DIN 471 20", "ISO 8734 6 m6 x 30"; a screw named without its length is every standard length of its size, a size with a length and no kind ("M3x10") that screw of every kind; a thread alone, a bearing's designation and a standard the library does not hold name nothing. **Found by need**: `findFasteners` by kind (a type, a standard, a word), thread, diameter and length. **What a part is**: a screw's origin at its seat — under the head, the top of a countersunk head, the socket end of a set screw — its thread along −Z at its nominal diameter, its port `shank`; a head inside the envelope its standard gives it, with the socket let into it; a lock nut's seat on its hexagon and its insert behind it; a retaining ring drawn in its groove (ports `bore` or `outer`, `face_a`, `face_b`), so that a shaft without the groove clashes with it — its specs give the groove to cut. A screw's specs give the key or spanner that turns it, the clearance hole of ISO 273, the tap drill, and how far it is threaded. **Exact where it can be** (section 2b): converted by script from two open transcriptions, bd_warehouse and the FreeCAD Fasteners Workbench, every cell both hold compared — and held against a third reading, the standards' own tables (the ISO samples' text by script, the scanned Indian adoptions by eye, for the rings two makers' catalogues), which corrected 81 cells and filled in 23: both transcriptions gave ISO 4762 M20 the lengths of M10 and set screws ranges no edition has, one listed ISO 10642 with the head of DIN 7991 and ISO 7093-1 with the holes of another grade. `CROSSCHECK.md` in the package lists every such cell. The tests hold the library to all 2,094 cells of the third reading, and to what its tables have to agree on among themselves: one spanner for a thread across five standards and two sources, a washer's hole against ISO 273, a countersunk head of 90°, a ring thinner than its groove and a groove as deep as its diameter says. **In the window**: Add → Part finds them with the catalogue — "ISO 4762 M4x16" brings that screw first, "DIN 471 20" the ring — with the part turning in 3D beside its numbers; Libraries… lists the package ("1,607 fasteners"). **Agents**: `find_fastener` (a designation — or kind, thread, diameter_mm, length_mm, min / max_length_mm; a screw without its length answers with the lengths there are; `place` adds the one that is named), `list_standard_fasteners` (the families with their sizes, nominal lengths and where each table was read), `search_catalog`, and a paragraph in the server's instructions: never define a fastener, the ports, the clearance hole and the tap drill, thread engagement, the groove of a ring, the fit of a dowel pin. A package can add families of the eleven types and threads the app's own does not have; a project's package carries a copy of every library fastener it uses. Tested: every part through the module gate inside its envelope, the old ids against the old tables, the third reading, the tables among themselves, designations as written and what is not one, the search, an added package and its refusals, the MCP tools. Looked at in an isolated web sandbox on the hexapod (dark theme, 1280 px): a search by standard and size with the part turning in 3D beside its numbers — a cap screw, a button, a countersunk and a hex head screw, a cone-point set screw, a lock nut, a large washer, a retaining ring, a dowel pin (pictures in `docs/verification/fasteners-v1/`) —, "M3x10" listing that screw of every kind, the Libraries dialog with the package; and over MCP as an agent would: a designation, the lengths of ISO 4762 M20 (30 … 200), the washers of a thread, and a retaining ring put on a plain rod, which the interference analysis reported at once. The hexapod, its fasteners now the library's, has no issue there. |
| Library packages | **A library is a package, and a package is added from an address with one click** (brief 148; `core/library/{packages,assemble,builtin,check}.ts`, `src/server/library`, `features/libraries`). A package is a folder with a manifest `library.json` — id, name, version, kind, licence, and its files with what each `holds`: tables of `bearings`, an `electrical-family`, `footprints`, or `modules` listed one by one; a source is the address of an `index.json` that lists packages (`library/README.md`). **The built-in libraries are such packages** — Board components (`robotstudio.passives`), Rolling bearings (`robotstudio.bearings`) and, since the same day, Fasteners (`robotstudio.fasteners`) — put together from their own manifests by the same code that reads a fetched one, so the `library/` folder can be published as it stands (a test holds the manifests, the index and what is built in together). The electrical families follow the packages in effect: a package adds kinds and packages to a family; what is already there under an id stays, and nothing of the app's own can be replaced. **In the window**: project menu → Libraries… (also from the Add dialog) lists the libraries in effect with what each holds ("2,460 bearings", "61 packages of board components") and where it came from; a person adds a **source** — the https address of an index, of its folder, or of a GitHub repository (read from raw.githubusercontent.com; plain http only for this computer) — and each package it offers has one button: **Add**, or **Update** when the source has a higher version; an added one has Remove. **What Add does**: the manifest and its files are fetched (no more than 8 MB a file and 32 MB a package, https after any redirect, paths that cannot leave the package's folder), put together and checked for form, put in effect and checked for *every part they make* through the module gate, and only then written to the data folder (`library/packages/<id>.json`, whole, then renamed) — a failure anywhere leaves everything as it was and says why. Its parts are then made on the server and in every window (the added packages travel with the greeting), found by the same search, and there again after a restart without the network. Taking a library out leaves the open project the parts it uses (it carries them itself, as its package does). **Agents**: `list_libraries` (what is in effect, what the sources offer; `refresh` reads them again) and `install_library` — only a package of a source the person added, and only after the person's yes in the window (a new kind of approval, "library"); an agent never gives an address. Tested on a private server with a source served from this computer: reading a source, adding, a restart, an update, removing with a part in use, parts listed one by one, every refusal (not https, not JSON, a path that leaves the folder, an unknown source, a series that is not one, a part that is not sound, an id of the app's own catalogue), and the agent's request with the person's no and yes. Tried in an isolated web sandbox: a source added by typing its address, a package added with one click and its bearings found in the Add dialog at once. |
| Library browser | **A library is looked through in the Add dialog, a part is seen as its drawing, and an agent lists, pages and searches the libraries** (brief 149; `core/library/{browse,partDrawing}.ts`, `mcp/libraryBrowseTools.ts`, `features/add/{LibraryBrowser,PartRow}`). **The libraries as outlines** (`browse`): every library in effect is its **groups** — bearings by kind (18: "Deep-groove ball bearings · ISO 15 · bore 10 … 200 mm · 773"), fasteners by the family of a standard (18: "Socket head cap screw · ISO 4762 · DIN 912 · M1.6 … M24 · 188"), board components by kind (12; their parts are made from a choice, so a group lists one typical value for each package and says so), and the parts a package lists one by one — each group with its standard, its sizes, how many parts it makes and where its table was read. `libraryParts` gives the parts of a group, or what a search finds inside one library, a page at a time; `libraryOfPart` says which library and group a part comes from. **The dimension drawing** (`partDrawing`) is derived from the simple shapes a part is drawn with and from what its table says, and stored nowhere: the view along its axis — a ring (a bearing, a washer, a retaining ring) cut along the axis and hatched, anything else seen from outside with its hidden edges dashed (the socket in a head, the thread in a nut) — and the view onto its end beside it, with centre lines, and its sizes under the letters of its standard: D, d, B (T, L) and Df on a bearing; dk, k, L and the thread on a screw; m and s on a nut; d1, d2 and h on a washer; d2 and s on a retaining ring; d and L on a pin; the overall sizes of a part no table describes (a standoff, a spacer). A size too short for its number moves a row down rather than write over its neighbour. It is marks of `core/drawing`, written by the same SVG writer as a manufacturing drawing. It exists for a part whose shapes all stand about one axis — every bearing and fastener of the libraries but the 44 rod ends — and not for a part built beside its axis or of turned pieces (a board, a motor, a chip), nor for a part designed here, which has its manufacturing drawing. **In the window**: the left column of Add → Part ends with **Libraries** — each library in effect with how many parts it makes — and a click opens one in the middle: what it is (version, parts, groups, where it came from), then its groups, each with its standard, sizes and count; a group folds open onto a line of what it is and its parts (one group at a time, its head staying at the top while its parts scroll, and brought back into view when another folds above it); the search then looks through that library ("M5x12" is that size in every family); until a part is picked the right side says what the library is and under which licence. "Manage…" leads to the Libraries dialog, whose new **Look through** on each library leads back here. **The picked part** — from a library or the catalogue — has a switch at the top right of its picture wherever a drawing can be made: **Drawing** shows its dimension drawing in the theme's ink (without its name, which stands right under it), **3D** turns it again; a standard board component has **Footprint** there (its land pattern to scale, as the board carries it) and its small picture beside its name. The choice stays while one part after another is picked, and the picture keeps its size. The part's standard and the library it comes from are among its tags; a fastener's row in a list names its standard. **Agents**: `list_libraries` (each library now with its part count and the ids of its groups), `get_library` (the groups with standards, sizes, counts and sources, and the way on), `list_library_parts` (a group, a query or both; `offset` / `limit`, `total` and `nextOffset`; each part with its id, name, kind, standard, the sizes that tell it apart and its mass), `get_module` (every detail of one part; it now says which library and group the part comes from and whether it has a dimension drawing), `get_dimension_drawing` (the sizes with letter, value, unit and meaning, and which views; `svg: true` gives the sheet), `search_catalog` with `library` and `offset`, and the paragraph on libraries in the server's instructions. Tested: every library as its groups with what each is and how many parts it makes, a board component once for each package, an added package and its going, the parts of a library page by page, by group and by a search with the named part first, the sizes written on a bearing and on each type of fastener, a ring cut and anything else seen from outside, every drawable bearing and fastener inside its sheet, what has no drawing, and the MCP tools end to end (a library opened, paged and searched, one part with its library and its drawing, the catalogue searched inside one library). Looked at in a hidden offscreen window on an isolated sandbox with the hexapod, both themes, 1280 × 800: a library opened, groups folded open and changed, parts picked, the switch there and back on a screw, a nut, a pin, a bearing and a chip resistor, a rod end without one, a search, and Look through from the Libraries dialog; the drawings of twenty parts were also rasterised from the tool's SVG and looked at. Pictures in `docs/verification/library-browser-v1/`. |
| Surface-mount on the board | **A pad without a hole is a land on its part's side** (brief 134; `drill: 0` in a footprint's pad, `corner` for a rounded rectangle, `silk` for the footprint's silkscreen). It is drawn so in 2D (rounded corners, no hole, shown with its layer, the silkscreen in its printed width) and 3D (copper on one side, no hole through the board); joined only by copper of its own layer in the open-connections count; skipped by the barrel and annular-ring check; written to KiCad as an `smd` pad on F / B copper, mask and paste with its `roundrect_rratio`, the footprint as `attr smd` with its silkscreen; given to the local rule check and Gerber writer as a land with its paste; and asked of the routers on its side (a request of through-hole pads is byte for byte what it was, so H1's reference copper still opens). A part on the bottom carries its lands there, mirrored. Looked at on the hexapod's board in an isolated web sandbox, 2D and 3D. |
| PCB | Board-scoped **2D Layout / 3D Board**, with Altium-style PCB navigation and contextual Properties (brief 100, mockup `docs/pcb-workspace-mockup-v3.html`). Search Nets, Components and Layers; inspect actual logical pins, physical pad numbers, copper and open connections; highlight a net, frame it or a component/copper item, clear the highlight, isolate the active copper layer and show pad numbers/net labels at readable zoom. Both themes use shared PCB tokens. Keys 2/3 change PCB view locally, Shift+S isolates a layer, F fits; editable fields/dialogs retain their keyboard. Properties keep guarded numeric placement and show actual footprint provenance, physical pads, module holes, assembly notes and model accuracy. Canonical `pcb.configure` defines rectangular dimensions, 2/4/6 copper layers, equal-gap FR4 thickness, mask, routing rules and NPTH; field-level guards preserve concurrent changes. Placement, settings and complete multilayer paths retain atomic Undo and stale-source/CAS guards. Local **Freerouting** handles autorouting; tscircuit supplies local checks/interchange; native **KiCad** supplies DRC/ERC/parity and fabrication, portable source and STEP/GLB jobs. The same physical pads, copper, holes and sourced/nominal/envelope model transforms serve UI and output; model limits remain explicit. Jobs retain cancellation and stale-download protection. `set_ui_state.pcbView` exposes `focusedNetId`, `singleLayer` and `showPadLabels`, with board-scoped validation and stale focus recovery. Actual native **KiCad 10.0.8 Push & Shove**, Walkaround and Highlight single-track routing now run in a pinned, hashed local C++ helper (brief 108), with full displaced-copper previews, width/posture, through-vias, Back/cancel, guarded UI/MCP sessions and one atomic checked Finish/Undo. Source/identity, existing connectivity and independent local/native DRC gates protect canonical copper; failed final checks recover the editable native draft. Reproducible build sources and GPL/dependency notices are in `native/pns` and `third_party/kicad-pns`. Actual native differential routing and single/pair length and P-minus-N skew tuning are integrated (briefs 111-113), with real paired vias, dynamic tuning settings/side, explicit saved pair identities and target rules, native measurements of rounded saved copper, safe recovery and atomic Undo. A compact route bar opens optional Route/Pairs/Tuning settings tabs. Saved component position locks freeze placement/rotation/side and unplace, with compact Lock/Unlock, lock indicators, MCP parity and stale-drag guards. Scoped pair clearance rules are shared by routing, board checks and portable/native fabrication outputs; foreign clearances remain enforced. Evidence: `docs/verification/2026-11-15-native-routing-v2.md`. Native KiCad polygon pours and typed layer keepouts are also delivered (briefs 117-119), with one optional Zones panel, guarded draw/edit/refill/locks, actual 2D/3D fill and shared connectivity/check/export geometry. Only current source-bound fill participates as copper; routing commits refill around new copper atomically. The generated/shipped H1 uses bottom GND, local top 3V3 and four mounting pour exclusions; its placements are free (brief 184). Evidence: `docs/verification/2026-11-15-pcb-zones.md`; remaining supported-core gaps: `docs/pcb-feature-coverage.md`. SMT footprint authoring, arbitrary outlines, blind/buried vias and impedance-qualified stacks are not implemented. Native routing evidence: `docs/verification/2026-11-15-native-pns.md`. Evidence: `docs/verification/2026-11-14-pcb-altium-ui.md`, plus the native-core verification. |
| Teardrops and via stitching | **Made by KiCad's own core** (brief 151; `core/pcbTeardrops.ts`, `core/pcbStitching.ts`, `core/commands/pcbFinishing.ts`, `server/zones` — the pcbnew bridge and the provider —, `mcp/pcbFinishingTools.ts`, `features/board/{BoardFinishingRows,BoardFinishingForm,BoardTeardrops,useBoardFinishing}`). **Teardrops** are a board setting (`pcb.teardrops`: on vias, on pads, preferred length and width as shares of the pad or via, their limits, curved sides — KiCad's `TEARDROP_PARAMETERS`, KiCad's defaults but curved); the bridge gives every plated pad and routed via of the private native board those parameters, and `kicad-cli pcb drc --refill-zones` runs KiCad's `TEARDROP_MANAGER` before it fills. KiCad judges "the pad and the track lie in a pour of their own net" on the pour's existing fill, so a board with teardrops is filled twice, as the board in KiCad's own window already is. The teardrop zones' fill comes back as copper by net and layer (`zoneFill.teardrops`), drawn solid under the tracks in 2D, as copper in 3D and counted in connectivity; the fabrication files plot KiCad's own board, teardrops included. A teardrop change makes the fill stale; the window refills at once. **Via stitching** (`pcb.stitching`: net, pitch, via, hole, margin, staggered or grid) is a native job like a fill: KiCad fills; the bridge intersects the net's fill on every layer the net is poured on with KiCad's `SHAPE_POLY_SET` and deflates it by the via's radius and the margin, places the grid there clear of every pad and via (the widest clearance and KiCad's hole-to-hole distance) as KiCad free vias; KiCad refills and runs its DRC; every via the DRC names is taken out (up to three rounds) and KiCad fills again. The vias are ordinary board vias with `stitch: <id>`; they and the new fill are stored together as one Undo step, only if the board did not change meanwhile; stitching again replaces them, and settings left out keep the saved ones. The mark is not copper and stays out of the fill's source. **Routing keeps them**: the autorouter's private board has a track-and-via keepout disk round each, and the vias are added back to the route it stores; a route commit (Push & Shove included) keeps a via's mark where it left the via in place, and a via a router moved becomes an ordinary via. **In the window**: the Zones panel has a strip under its regions — **Teardrops** with an on/off switch ("Vias and pads · 40 made by KiCad"), and each stitching ("Ground stitching · GND · 125 vias · 10 mm staggered") — and "+ Via stitching" beside "+ Copper pour" and "+ Keepout" (disabled with a tooltip until a net is poured on two layers). A click on a row shows its settings in the panel: for teardrops what KiCad does in a line, on vias / on pads / curved, and the sizes under a fold; for a stitching the net, the pattern, pitch, margin, via and hole in the board's units, what it ties in a line, and **Stitch** ("Stitch again", "Stitch with these settings") and remove; while KiCad works the panel says so, and then how many vias it kept and removed. **Agents**: `set_pcb_teardrops`, `stitch_pcb_vias` (a job: `get_pcb_zone_fill_job`, whose result says the vias kept and rejected), `remove_pcb_stitching`, `get_pcb_finishing`, and a paragraph in the server's instructions. **The reference hexapod** is poured with ground on both sides (the local 3V3 copper wins on top) and stitched — 125 vias at 10 mm staggered, 1.2 / 1.9 mm by the board's via rule, none rejected — with 40 KiCad teardrops on its signal and power joints and none on ground pads in ground pours; KiCad's DRC is clean; its stitching is kept in `pcbStitching.json` for the exact board it was made for, as its route and fill are. Tested: the settings and what they refuse, one-step stitching and its replacement, marks through a route, the source, the autorouter's keepouts, net removal (core); KiCad on the real H1 board — vias in both ground fills, teardrops, DRC clean, connectivity, one Undo (native); the shipped package. Looked at in a hidden offscreen window on an isolated sandbox, dark and light, 2D and 3D: the switch turned off and on (KiCad refilled, 0 then 40 teardrops), the stitching re-run at 8 mm from the window (179 vias) and at 12 mm grid over MCP (77). |
| Editing copper where it lies | Where a component lies over tracks (brief 178), the component is picked by an invisible copy of its courtyard drawn *under* the copper (`fp-hit` in `BoardSheet`), not by its drawn body over everything: a track, via or pad over a component takes the pointer — the slide cursor, a click, a slide or a drag — and the rest of its area picks and drags the component; tried with real clicks on a VBAT track under the servo driver. **A track is moved by dragging it, and its size is set in Properties** (brief 152; `features/board/{copperHandles,useCopperPress,BoardCopperFields}`, `core/commands/pcbCopper.ts`, `server/board/routePath.ts`). With Select the canvas says what dragging will do: over a segment the pointer is a double arrow across it with a bar along it, turned to the segment's angle (an SVG cursor in 5° steps, the nearest standard resize cursor behind it); a selected track shows small squares on its corners — where it meets exactly one other segment of its net on its layer, not on a pad or a via (KiCad commits most tracks as single segments, so most corners are such joints); over a corner or a via the pointer is the move cursor. A press that moves more than 3 px becomes KiCad's own edit of that copper through the native router of briefs 108 and 130: the body of a segment is **Slide** (it moves across itself, its neighbours are joined again at 45°, foreign copper is shoved as the board's routing behaviour says), a corner is free-angle **Drag**, a via **Drag**; the preview is KiCad's, with displaced copper lit and rule markers, and a line on the canvas says what is happening. Let go, the edit goes through the same final gate as the Drag and Slide tools (local and KiCad DRC, the refill of the pours) and is stored as one Undo step, or put back with its first reason said; Escape puts it back. A track on the other copper layer makes that layer active when it is pressed. KiCad's commit numbers the copper anew, so what now lies where it was let go is selected again. **A double-click** on a track, a via or a component opens Properties; the right-click menu of a track or a via now selects it too. There a track has **Width** and a via **Diameter** and **Drill**, in the board's units, with the net's limits under them; Apply sends the size through the gate of routed paths (`RoutePathService.updateCopper`, `pcb.copper.update`): the board with the new size is checked locally for what it adds, KiCad refills and runs its DRC where the board has pours or net classes, a width outside the net's class is refused, and it is stored as one Undo step (`pcb.copper.set`), or the reasons are listed under the field. The selection follows a track or a via whose size alone changed. Agents: `set_pcb_copper_size` (a width, or a diameter and drill, with the record read as `expected`; `preview` checks without storing), `begin_native_pcb_drag` as before, and a paragraph in the server's instructions. Tested: the size command and its gate (a preview, one Undo step, a width that would touch foreign copper refused, a stale record, the net rule, a via, wrong fields), the cursors, corners and handles of the sheet, the Properties form. Tried in a hidden offscreen window on an isolated sandbox with the hexapod, pointer events sent from the page: a segment slid 1.5 mm (KiCad's preview displaced 3 segments; stored after its check in 5–15 s; Undo and Redo as one step), a corner dragged, the routed via dragged, a width changed from Properties (0.4 → 0.3 mm, the track still selected) and a 3 mm width refused by the net class; the stitching kept its 125 vias and the fill stayed current. |
| PCB details | **What a double-click opens on the PCB is the Details panel, with tabs and pictures** (brief 153; `features/board/BoardContext.tsx`, `features/board/details/` — `boardDetailsModel` pure and tested, `pcbArt` and `copperArt` the pictures, `ComponentDetails`, `CopperDetails`, `BoardSummary` the tabs, `PlacementFields`). Asked for as before — a double-click, the toolbar's and the canvas tools' Properties, the right-click menu — it lies over the canvas (388 px) and moves nothing, with the head, the app's tabs, the blocks and number tiles of the other places' Details (brief 129). The tab that is open stays while the selection goes from one thing to the next that has it. **A component**: *Overview* — its footprint drawn as it lies on the board (body, silkscreen, mounting holes, every pad in the colour of its net, grey when not wired, pad 1 ringed) with its size, side and turn under it; tiles for pads (with a bar of how many are wired), open connections and holes; above it "See it on the schematic", naming its page and board, which opens that page with the part framed and ringed by three waves (brief 173; `revealOnSchematic` in the store, `wiring/SheetSpotlight`); its position lock as a card that a click switches; whether its footprint is sourced and how many 3D models it has, leading to Footprint; Focus, Schematic, Robot and Take off. *Placement* — the board as a small map, every placed part faint and this one lit, dashed lines to its X and Y with their values, a dial for its turn and its side; the fields and the lock under it. *Pads* — the pads as one strip in their nets' colours, the open ones ringed red, and every pad with its pin, its net (a click highlights the net on the board) and "open" where copper does not join it yet. *Footprint* — the folds of the old Properties (physical footprint, pads, holes, 3D models, assembly notes). **A track**: *Overview* — the track lit among the rest of its net, the pads and vias of the net, its ends marked, and what it runs from and to; tiles for width (within its rule or not), length and layer; its width as a gauge against the net's limits (the allowed stretch, the preferred width as a tick, this track as a marker); its net as a card leading to Net. *Size* — the gauge, the width field of brief 152, and the net's rules. *Net* — the net's colour and class, its copper (length, tracks, vias), its layers, what is still open, the pads it joins, and Highlight on the board. **A via**: its land and hole seen from above and its barrel cut through the board's layers, in copper, with the land, the drill, the ring and the board's thickness written on it; tiles for land, ring and layers; Size and Net as for a track. **The board** (nothing selected): *Overview* — its outline with its width and height dimensioned, its parts, copper and mounting holes; placed parts, copper and open connections as tiles; its layers as a card leading to Stackup; pours, keepouts, holes, teardrops, stitching. *Stackup* — the layers from mask to mask, each as thick as it is (the thin ones made visible), with its thickness. *Rules* — the via every new route places, cut through the board; the board's track widths and clearances; the net classes. The pictures are drawn in pixels at the panel's size, so their writing reads one to one, and take their colours from the tokens (the copper of a via is copper in both themes). Tested: the model (tabs kept between things, a net's copper, framing, a width on its scale, the stack's depths) and each kind's tabs and pictures. Looked at in a hidden offscreen window on an isolated sandbox with the hexapod, every tab, in both themes. |
| Silkscreen and solder mask | **The silkscreen and the mask are layers of the board, edited as in Altium** (brief 155; `core/pcbGraphics.ts`, `core/commands/pcbGraphics.ts`, `server/kicad/boardGraphics.ts`, `mcp/pcbGraphicTools.ts`, `features/board/graphics`, `three/BoardArtwork3D.tsx`). **The model**: `pcb.graphics` — lines (open polylines with a width), rectangles, circles, polygons (filled or an outline) and text (height, stroke, rotation; mirrored on the bottom, to read from below), each on `top-silk`, `bottom-silk`, `top-mask` or `bottom-mask`, with a stable id and a lock. On a mask layer a graphic is an **opening**: the mask is taken away there and the copper under it left bare (filled by default), as Altium's solder layer and KiCad's F.Mask hold it. `pcb.mask`: how far openings stand off pads, the narrowest web kept, whether vias are covered (absent = KiCad's defaults: 0, 0, covered). Everything must lie on the board; text holds what KiCad's stroke font prints (Latin, Greek, Cyrillic, signs). Commands `pcb.graphic.set` (guarded by what was read), `.move`, `.remove`, `.lock` and `pcb.mask.set`, one Undo step each; saved in `board.json`, checked again on load. They **do not touch the copper**: a marking or an opening leaves the pour's fill current. **Checks**: silkscreen text under 0.8 mm or strokes under 0.15 mm (`pcb.silk_small`, `pcb.silk_thin`, board houses' minima); KiCad's DRC judges the rest (silkscreen on an opening or a pad, an opening across two nets). **Native**: every native board (`nativeFootprintBundle`: fills, DRC, fabrication package, KiCad export, Freerouting's board) gets the graphics as `gr_line` / `gr_rect` / `gr_circle` / `gr_poly` / `gr_text` in the form KiCad 10 saves them (checked against a board pcbnew wrote), with a UUID made from the graphic's id so a DRC finding names it, and the mask settings in the setup. A board with graphics or its own mask settings is **plotted by KiCad** (the local Gerber writer has neither openings nor board text). **In the window**: the Layers list has Silkscreen & mask under the copper — Top / Bottom silkscreen ("Overlay"), Top / Bottom solder mask ("Solder"), each with its eye; a click opens the panel to draw on it —, the status strip the same four after a line; the toolbar's **Silkscreen** opens the panel and **Add** has Text, Line or shape and Mask opening (on the side in use). The **Silkscreen & mask panel**: the layer drawn on (a raised switch, brief 142) with what it means in a line, the tools Text, Line, Rectangle, Circle, Polygon, the text to place and its height, every graphic of the board (a click selects it), the form of the selected one (layer, text, height, rotation, stroke, filled / "Open the whole area", X and Y, width and height, radius), lock and delete, and the mask's colour as swatches — green, blue, red, black, purple, white, yellow; the board's stack-up colour, so Board setup shows the same; the silkscreen black on white, white on the rest; KiCad gets its own names for both ("White", "Black": it matches them as written, and the lower-case names written before were none of its colours), and the colour is kept out of the fill's and the route's identity, so a fill stays current — with the pads-and-vias settings under a fold. Drawing: text is one click, a rectangle or a circle two, a line or a polygon its corners and Enter (Backspace takes the last back), with a preview and a bar over the board; the grid is 0.1 mm. Select picks a graphic and drags it (one step); a double-click opens it in the panel; its right-click menu has Edit, Lock and Delete; Delete removes it. On the 2D sheet the ink is drawn in KiCad's colours (top yellow, bottom pink), an opening as a see-through region with a dashed edge (top purple, bottom cyan); hiding a silkscreen layer hides the footprints' own silkscreen too. In **3D** the camera's clipping planes follow its distance (framed once, they cut the back of the board off when it was zoomed out); each side has its ink and the bare copper of its openings (silver on copper, laminate where there is none), the ink kept off pads, holes, uncovered vias and openings. **Agents**: `get_pcb_graphics`, `set_pcb_graphic`, `move_pcb_graphics`, `remove_pcb_graphics`, `lock_pcb_graphic`, `set_pcb_mask`, `set_ui_state pcbView` (`hiddenGraphicLayers`, `graphicLayer`, `graphicsPanel`, `selectedGraphic`), and a paragraph in the server's instructions. **The reference hexapod** (`core/samples/hexapod/pcbMarkings.ts`): "HEXAPOD H1 · CONTROLLER CARRIER", "REV A · ROBOT STUDIO", "BATT 2S" with + and - under the battery header's pads, and on the bottom a 4 × 6 mm opening on the ground pour for a probe's ground clip, labelled GND — KiCad's DRC is clean (the opening bares only ground; asserted). Tested: the model and its refusals, the commands (guard, lock, move off the board refused, Undo), the fill source untouched, load and save, the checks, the MCP tools, the drawing model; KiCad 10.0.8 loads a board with every kind, keeps them through its own save, finds no fault and plots ink and openings into the Gerbers (a via's opening appears when vias are not covered). Tried in a hidden offscreen window on an isolated sandbox with pointer events sent from the page: text placed, dragged, edited in the panel and deleted; a mask rectangle drawn; dark and light; 2D and 3D from the top and the bottom. |
| Region picking | **A region is found and picked where it lies** (brief 159; `features/board/boardRegionPick.ts`, `BoardZonesArtwork`, `BoardView`). A click on a region's area — wherever no part, pad, track, via or graphic is under the pointer — picks it: a pour on the layer being worked on first (the higher priority first), then keepouts, then pours on other shown layers; clicking again on the one picked takes the next region under the point. The owner could not pick a region before: only its 8-pixel outline took a click, and a pour's outline often lies on the board's edge. The region under the pointer is outlined in the accent with its name, net and layer on a tag; the picked one is tinted, its corners and cutouts marked. A double-click on its area opens its properties (brief 158); its right-click its own menu: Properties, Edit outline, Add cutout, Rebuild regions, Lock, Delete — and the board's Add items. A click no longer opens the Zones panel (brief 129: selecting opens nothing). Tried in a sandbox with pointer events sent from the page on H1's ground pour. |
| Adding on the board | **The board's right-click adds what a PCB has** (brief 159; `features/board/boardMenu.tsx`, `dialogs/BoardAddDialogs.tsx`, `useBoardZones` `firstCorner`, `useBoardGraphics` `start(…, at)`). At the point right-clicked (pulled onto the board when it was off it): **Add copper pour here** and **Add keepout here** start drawing with their first corner there; **Add via here…** asks its net (those with a pin on the board; GND first) and its size (the net class's or the board's via, editable) — `pcb.via.add`, one Undo step, marked by the board's checks if too close; **Add mounting hole here…** asks its size by screw — ISO 273 medium clearance from the fastener library's thread table (M1.6 … M10: M3 → 3.4 mm, M4 → 4.5 mm) — or a diameter, and where; **Add text here**, **Add mask opening here**, **Route from here**, **Measure from here**. A mounting hole of the board is picked by a double-click or a right-click: Size and place…, Delete. Agents had these already (`add_pcb_via`, `set_pcb_configuration holes`, `set_pcb_zone`, `set_pcb_graphic`). Tried in a sandbox: a region's menu with the Add items, an M3 hole added, the regions out of date after it. |
| Board shape | **A board is not only a rectangle** (brief 159; `core/pcbOutline.ts`, `core/commands/pcbConfiguration.ts`, `core/boardCircuit.ts`, `features/board/dialogs/BoardShape.tsx`, `three/board3d.ts`). `pcb.outline` — absent the rectangle as before — rounds its corners (`corner`), or gives an outline of its own (`points`, inside the width × height box and touching all four sides, so every position measured from its top-left corner keeps its place; one shape that does not cross itself), and has **cutouts**: slots (a rectangle with its corner radius), round windows, outlines, inside the board. Set with the board's configuration — checked again when the size changes, refused when the outline would not fit — and saved; it joins the fill's identity only on a board that has it. It reaches circuit-json as the board's outline and `pcb_cutout`s, so KiCad cuts Edge.Cuts from it (the corners as short lines, round windows as circles), clips the pours to it and checks copper against its edges — copper across a cutout is a `copper_edge_clearance` finding (`outline-native.test.ts`, KiCad 10.0.8); a shaped board is plotted by KiCad. The 2D sheet and the 3D board draw it; Board setup's Board page has a **Shape** card: a picture to scale, the corner radius, and the cutouts as rows (Slot: X, Y, W, H, R; Round window: X, Y, Ø), with "+ Slot" and "+ Round window". Agents: `set_pcb_configuration outline`, `get_pcb_configuration` gives it. |
| Sample board coverage | **The carrier shows what the PCB place can do** (brief 160; `core/samples/hexapod/pcbTestPoints.ts`, `dims.ts`, `electronics.ts`, `parts.ts`, `pcbMarkings.ts`). Beside what it showed already — routed and Drag/Slide-edited copper, net classes, ground pours on both sides and local 3V3 copper, four mounting keepouts, teardrops, via stitching, locked placements, silkscreen and a mask opening, a mask colour, the fabrication drawing — its outline is rounded (R5: the battery lead and the servo leads pass its corners; the 3D carrier is rounded with it) and it has **four test pads**: VBAT and GND side by side beside the battery terminal, +5V beside its regulator, +3V3 — each laid on a track of its rail, or for ground in the top ground pour, so nothing was routed for them (the routing request was given them and the stored copper kept), labelled on the top silkscreen beside the reference their footprint prints. They are parts in 3D on the carrier's top face and on the Power input page. KiCad's DRC, ERC and parity are clean (the H1 acceptance gate). Left out, because nothing in its circuit needs one (brief 118): a scoped rule, a pad's own mask or paste, a cutout, a differential pair, more copper layers. |
| Realistic 3D board | **The 3D board drawn as a rendered picture** (brief 160; `features/board/three/{Pcb3D,BoardContents,boardSurfaceMaterials}`, `three/Studio.tsx`). "Realistic" among the 3D board's tools — one button that switches, raised while on (briefs 135, 142) — puts the board in the robot's realistic studio (soft light panels for its reflections, one key light with soft shadows, a floor that fades into the backdrop and takes them, both themes) with ambient occlusion over a board's distances (3 mm), a satin mask under a light clear coat, brighter tinned pads, and leaves out what is the review's (identification labels, corner marks, region outlines). The board's own silkscreen and openings stay. Window state (`pcbView.realistic`), set by agents with `set_ui_state`. The regions bar ("Regions up to date", Rebuild regions, Auto rebuild) is drawn over the 2D board only. |
| Board outline as a layer | **The cut the board house routes is a layer of its own** (brief 161; `core/pcbOutline.ts`, `core/pcbMove.ts`, `core/commands/pcbOutline.ts`, `features/board/outline/`). "Board outline" (Edge.Cuts) is its own group of the layer list and a button of the status strip; selected, its panel and handles on the board edit it: a corner dragged (snapped to 0.5 mm), a corner pulled out of a side's +, a corner rounded from its right-click (sharp, R1–R10, another radius in the panel) or deleted, every corner's place and radius in a list, one radius for all, "Rectangle" back, a new outline drawn corner by corner (Enter or a click on the first closes it), cutouts added (slot, round, drawn) and dragged by their diamond. Every change is one `pcb.outline.set`, guarded by the outline it was made from. **Each corner has its own radius** (`radii`, beside `points`; neighbours must fit the side between them), drawn as arcs through to KiCad. **The board's box is the box of the cut as routed**: an outline drawn anywhere — or a rounded corner at its edge — makes the board that box, and when the box no longer starts at the board's origin, everything on the board (parts, copper, holes, regions and their fill, silkscreen, mask, drawing, cutouts, rule areas) moves with the outline, so nothing moves on it, and the view moves too, so nothing moves on screen; an outline that would leave a mounting hole or a graphic off the board is refused. KiCad's fill bridge took only a rectangle of four lines (a rounded board could not be poured): it reads any outline now. Agents: `set_pcb_outline`, and a paragraph in the server's instructions. |
| MCP for boards | **An agent designs a schematic and a board through MCP alone** (brief 170; `server/mcp.ts` — strict arguments —, `mcp/projectLibraryTools.ts`, `mcp/pcbHoleTools.ts`, `server/agentBoard.e2e.test.ts`). **Every tool refuses an argument it does not take**, by its name (`Unrecognized key: "name"`), and its schema says so (`additionalProperties: false`): before, an unknown argument was dropped and the call half did what was asked. **The project's library**: `list_project_modules` (the project's modules and the user library's, each with pins, ports, made or bought, its footprint — pads, sourced, silkscreen items — and the parts that use it), `update_module` (fields replaced one by one, checked whole as `define_module` checks it, its parts following; the catalogue and standard libraries refused), `remove_module` (refused while a part uses it; one Undo step; a user-library module's file deleted). **Board membership**: `standard_component place` puts a passive on the main board unless told otherwise; `add_part` says that a part with pins needs `boardId` to be on a board's schematic. **PCB**: `set_pcb_mounting_hole` (add, move or resize one, for a screw by ISO 273 or of a diameter) and `remove_pcb_mounting_holes`; `set_pcb_zone` and `set_pcb_keepout` make the id of a new region (Z1, K1 …) and take a net by its name. `get_schematic_sheet` reads the main board when none is named. The server's instructions have a paragraph on designing a board from nothing to a clean check. **The test**: a blank project, a module of its own with footprint and silkscreen, listed and changed; a resistor and a capacitor by their choice; nets by name, a no-connect flag, a second page, a note; the board sized, parts on both sides, a pour by net name, holes for M3 screws added, moved and removed, a via, a test point, text; ERC and DRC (unconnected items found); routed by Freerouting, the pour rebuilt, and KiCad's DRC with no error and no warning; a value swapped, a part taken off, the module refused while used and removed after, and Undo. `npm run mcp:smoke -- --demo` passes again (a step slid a mated part, which brief 32 forbids). **A second session** (2026-11-19) went through the advanced tools and fixed what failed: `align_pcb_components` (and the window's Align) finds a standard part or a project's own module through the project (`pcb.align` was given the server's library alone and said "not placed on this board"); `set_schematic_erc_settings` takes only the rules to change; `run_pcb_drc` / `get_pcb_drc` give each violation `copper` — the ids of the board's tracks and vias and the pads (PART.PAD) it names, found as the window marks them (`core/pcbDrcCopper.ts`, moved from the renderer) —, so an agent removes or resizes the right one; `set_pcb_keepout` says that a prohibition left out is on, as in KiCad. |
| Component callout | **The selected component is called out in 3D** (brief 169; `features/board/three/calloutModel.ts` — what the card says, pure —, `ComponentCallout.tsx`, `callout.css`, `BoardComponents`). With one component selected — in 3D, or from the navigator — a thin line in the accent rises from its top (measured once its models are in; down from its underside on the bottom), with a dot where it starts, and at its end a card joined by a short tick: its reference, its name, a lock if it is locked, its module, its side, pads and nets, and two buttons — **Code** (a programmed one: its main file in the Code place, as the schematic's link) and **Details**. A double-click on a component in 3D opens its Details (the panel of brief 153) on the right; the second click of a double-click does not let it go. A component clicked again — in 3D or in the navigator's Components — is let go, and so is a net in Nets; a click on the 3D board that lands on no component (the board, the space round it) lets it go too, and its callout closes (brief 171), while a drag that turns the view does not. The callout is not drawn while the Details panel is open; Details or a double-click put it away for that component, and its × puts it away with the component still selected — selecting it again brings it back (brief 172); the card stops its own clicks, so a press on Code, Details or × never reaches the board behind it. The card is the page's (drei's `Html`), so its text is sharp at every zoom; the line is the scene's and is drawn over the models. |
| Flip | **A component to the other side of the board** (brief 168; `BoardView` `flip`, `boardMenu`, `BoardCanvasTools`). L, "Flip to the bottom side" / "Flip to the top side" in its right-click menu and the canvas tools' flip button put the selected component — or every component selected, as one step (`pcb.place.many`) — on the other side where it stands: its pads, courtyard, silkscreen and marks mirrored, its 3D body under the board. A locked one refuses it by name. Agents: `place_on_pcb side`, `move_pcb_components`. Copper routed to a flipped part is not moved: its pads change places, which the checks show at once. |
| The current layer | **One layer is selected, and its panel shows its own settings** (brief 162; `core/pcbView.ts` `currentLayer`, `features/board/layers/`, `BoardLayers`, the status strip). The layer list and the status strip mark the current layer alone; choosing the copper routed on or the layer drawn on makes it current, and an agent names it (`set_ui_state pcbView.currentLayer`). A click in the layer list opens its **layer panel** (it replaced the Silkscreen & mask panel): its swatch, name, KiCad layer and what it is, its eye; a **copper** layer its place, weight and use, the tracks (with their length), pads and vias on it, its pours and keepouts (a click picks one), Only this layer, Pour on it, Layer stack…; a **silkscreen** its ink, white, black, yellow or none, this side only; a **solder mask** its colour or none and thickness, this side only, and how the mask meets pads and vias (the board's, both sides) under a fold; each of them and the **drawing** the tools that draw on it and only its own graphics, with the form of the one selected; the **outline** its editor. A graphic picked on the board makes its layer current. The status strip selects without opening the panel; an open panel follows. **Brief 163**: a click on a layer — in the list or the strip — makes it current, a **double-click opens its Properties** (the layer panel), a **right-click its menu** (`layers/LayerMenu`: Properties, Show / Hide, Only this layer, Show all layers when one is hidden, Layer stack… for copper); every layer has an eye, the outline too (`pcbView.outlineHidden`), all shown by default. **Single layer mode** (Shift+S, the canvas tools, the panel's header, the menu) draws the current layer — copper, silkscreen, mask, drawing or outline — as it is and every other one grey and out of reach (`layers/layerView`, `.pcb-muted`); a mask shown alone draws where it is open over the grey copper: every pad of its side with its own expansion or the board's, unless covered, and the vias when they are not tented (`graphics/BoardMaskOpenings`). Agents: `set_ui_state pcbView` `currentLayer`, `singleLayer`, `outlineHidden`. **Brief 167**: whenever a layer is current, it is drawn as it is and every other one faded toward grey (`.pcb-faded`) and still picked — KiCad's high contrast, "Dim other layers" under View objects (`pcbView.dimOthers`, on by default); single layer mode is the stronger form. **Brief 169**: the layer picked out, clicked again — in the layer list or the strip —, is let go: no layer is picked out, dimming and single layer mode are off and its panel goes; **All**, the last button of the strip and the last row of the layer list, does the same and is marked while no layer is picked out. Its right-click menu never lets it go. |
| Drills | **What is drilled is a mechanical layer of its own** (brief 164; `features/board/holes/` — `drillModel` (every hole and the drill table, pure), `useBoardHoles`, `BoardHoles` —, `layers/DrillLayerBody`). "Drills" is the second row of the layer list's "Mechanical" group (after the outline) and a button of the status strip; its eye is the view's holes. Current, it draws the **drill map** over the board: plated holes (vias, pin holes) filled, holes that are not plated (mounting holes, a module's holes) as rings, each with its size at a readable zoom; alone (single layer), everything else grey. Its **Properties**: holes, plated and not, the smallest drill; the **drill table** — one row per size and plating, how many and what they are, as a drill report lists them; the board's **mounting holes**, each picked there or on the board, with its X, Y and diameter, Delete, and "Mounting hole…". **A mounting hole is picked and dragged on the board** (snapped to 0.5 mm, shown as it moves), Delete takes the picked one away; a double-click still opens its size, a right-click its menu; each change is one `pcb.configure` of the holes, guarded. A via moves with KiCad's Drag, a pin hole with its footprint. Agents: `set_pcb_configuration holes`, `set_ui_state pcbView.currentLayer` `drill`. |
| Component marking | **A footprint is marked on its silkscreen as a professional board is** (brief 168; `core/pcbFootprint.ts` — `silkMarks`, `uprightMark`, `silkMarkBox` —, `catalog/pcbModules/common.ts` — `boardOutline`, `headerBox`, `pinOne`, `padLabels` —, `server/kicad/footprintText.ts`, `features/board/SilkMarks.tsx`). Beside `silk` (outlines, 0.12 mm as KiCad's library draws them) a footprint has `silkMarks`: texts (0.8–5 mm, KiCad's stroke font's characters; left, centre or right of their point, turned), filled shapes (a pin-1 triangle, a polarity bar) and dots, in its own frame. They are written into every native footprint as KiCad's `fp_text user`, `fp_poly` and `fp_circle` on F or B.SilkS. KiCad keeps a footprint's text upright — its angle on the board within (-90°, 90°], and its file angle is the board's — and turns one that would read upside down half round about its anchor, so a left-aligned label ran over its own pad; `uprightMark` turns such a text first, its alignment swapped, so it covers the same place, and the 2D board, the 3D board and the Details picture draw it the same way (seen in KiCad's own SVG plot of an IMU at every turn on both sides). On a part on the bottom everything is mirrored and the texts read from below. The reference designator keeps clear of the marks: KiCad's place for it is the middle when the marks leave it free. **The catalogue's modules**: the ESP32 DevKitC carrier (its edge, both rows named as the DevKitC prints them, pin 1, its name, ANT and USB at their ends), the Pi Zero 2 W (its edge, the GPIO header boxed and numbered 1, 2, 39, 40, pin 1, its name, SD and CAM at its ends, HDMI, USB and PWR where they are along its edge), the PCA9685 (its edge, JP3 boxed and named, pin 1, its name), the MPU-6050 (its edge, both rows boxed and named inward, pin 1, its name), the D24V50F5 (its edge, the row named as Pololu prints it, pin 1, its name), the MKDS terminal and the MRS25 resistor (KiCad's own library marking for the same parts, the terminal's pin-1 triangle) and the test pads (KiCad's ring). Every line and text keeps 0.37 mm off copper. **The standard library** carries KiCad's whole marking — outlines, polarity, the hatched minus side of a radial can — and a test holds every package to it (only KiCad's own L_0402 is bare) and every polarised one to a marking that is not the same from its other end. **Agents**: `define_module` takes `footprint.silk` and `footprint.silkMarks`; the server's instructions say what a footprint puts on each layer and how a professional board marks a part (outline, pin 1, polarity, pin names, what it is, 0.2 mm off copper, 0.8 mm text, the middle free). Tested: the marks' rules, KiCad's DRC of every catalogue module at the four turns on both sides with no silkscreen finding (`silkMarks-native.test.ts`), the shipped H1 with no finding at all. Looked at in an isolated sandbox, 2D, 3D and the Details picture. |
| Region net names | **A region says its net, quietly** (brief 168; `core/pcbZoneLabels.ts` `poleOf`, `features/board/BoardZonesArtwork.tsx`). Each island of a pour on the layer being worked on writes its net once, at the point farthest from its edges — so never over the pads and tracks it clears — faint, spaced, in the layer's colour, 11 px on screen, and only when the name fits there at that zoom; the other layer's pours write nothing, so a pour on each side does not write its name twice. The point is found as Mapbox's polylabel finds it, cell by cell to 1 mm, once per fill (40 ms for every island of H1's pours) and kept per polygon. |
| Vias in a pour | **A via joins a pour of its net solidly** (brief 168): KiCad fills round a via of the pour's net without a clearance ring or thermal spokes (spokes are for pads); every one of H1's ground stitching vias has copper all round it in both ground fills, which a test holds (`pcbStitching.test.ts`). What read as a gap was the dark rim the 2D board drew round every via: it went. **Stitching keeps off printed text**: KiCad's bridge skips a grid point under any silkscreen text, the board's own or a component's, on either side — the vias no longer make a name illegible (H1: 108 vias, KiCad's check clean). |
| Net under the pointer | **The net under the pointer stands out** (brief 176; `features/board/netHover.tsx`). On the 2D board, with Select and while nothing is routed, drawn, measured or dragged, and while a copper layer is picked out or none is (All — never with the silkscreen, a mask, the drawing, the outline or the drills; brief 177), the pointer over a track, a via or a pad lights its net on every layer — found among everything under the pointer (`document.elementsFromPoint`, once a frame), so a track under a module's body lights too — — tracks a little brighter, its pads and vias ringed (`--pcb-net-hover`), its pours and teardrops as they are — and every other net's copper turns grey (`--pcb-net-dimmed`): tracks, pads, vias, pours, teardrops, airwires and the net names; leaving the copper puts it back. It is one style element that a small store outside React writes, so the memoized board drawing is not drawn again when the pointer moves (section 5e): a change of net cost about 34 ms to the next frame on H1 in a software-rendered offscreen window, nothing while the pointer stays on one net. Copper carries `data-net-id` (and `data-hover-net` where the pointer may light it). Looked at in a sandbox on H1's ground and +3V3, both themes, and with real mouse moves (`sendInputEvent`) on Top copper, Top silk and All. |
| Net names on the copper | **Zoomed in, each piece of copper says its net** (brief 165; `features/board/labels/` — `netLabelModel` (how large a name fits, whether it is read, pure), `BoardNetLabels`). Once a name would be at least 7 px on screen it is written — inside a pad, sized to the pad as it lies (with its number above when "Pad numbers & net names" is on), inside a via, along every straight piece of a track wide and long enough, kept upright (a vertical one reads bottom to top) — white with a dark rim, so it reads on gold, red, blue and the holes. What single layer mode greys, a hidden layer or a highlighted net's others are left out or faded. The labels beside each pad went. |
| Test points | **A probe point on a net, where it is wanted** (brief 159; `core/catalog/testPoints.ts`, `core/commands/pcbTestPoint.ts`, `dialogs/BoardAddDialogs.tsx`). Two parts of the catalogue's connectors, both lands of the board's own copper and KiCad's own footprints (provenance with the file's SHA-256): a **test pad** Ø1.5 mm (TestPoint_Pad_D1.5mm) and a **plated hole** Ø1.0 mm in a Ø2.0 mm pad (TestPoint_THTPad_D2.0mm_Drill1.0mm), with KiCad's Connector:TestPoint symbol (a ring on a lead). They are made with the board, so a module may now say so (`boardLand`) and the list of what to buy leaves them out. `pcb.testpoint.add` adds one on a net — added as a part TP…, connected, placed at a point on the top or the bottom — as one Undo step; the board's right-click has **Add test point here…** (net, pad or plated hole, X, Y, side); agents `add_pcb_test_point`. KiCad's fabrication takes them through ERC and DRC, and the IPC-D-356 netlist lists them for the bare-board test (`outputs-native.test.ts`). |
| Measure | **Two points of the board, measured** (brief 159; `features/board/{BoardMeasure,measureModel}`). M, the canvas tools' Measure or "Measure from here": a click on a point — a pad, a via or a mounting hole near it is caught at its centre — then a second; the line between them with its distance, Δx, Δy and angle written beside it, and the two legs along the axes; another click measures again, Esc ends. While measuring nothing is picked or dragged. |
| Pad mask and paste | **A pad has its own solder mask and paste** (brief 159; `core/pcbPadOverrides.ts`, `core/commands/pcbPads.ts`, `server/kicad/footprintText.ts`, `features/board/details/PadMaskPaste.tsx`). `pcb.padOverrides` — by part and physical pad number — gives the mask opening an expansion of its own (−0.5 … 1 mm) or covers the pad (tented), and the stencil a margin (−1 … 0.5 mm) or no paste; a field set to null goes back to the board's. `pcb.pad.set` sets some pads of one placed part or all of them (paste only on its surface-mount lands, never on a land whose footprint has none), one Undo step; copper and the fill are not touched; a removed part takes its pads' settings with it. A footprint may say a land has no paste (`paste: false`): the test pad, as KiCad's own footprint. Written into the native footprint — library copy and instance alike, so the library name changes with them — as KiCad's local `solder_mask_margin` / `solder_paste_margin` and its layers without Mask or Paste; the circuit-json opens no stencil over a pad without paste; a board with its own pads is plotted by KiCad. KiCad 10.0.8 flashes no paste for the test pad and a pad without paste, and no mask opening for a covered pad (`padMask-native.test.ts`). **In the window**: Details → Pads of a component has "Solder mask & paste" — every pad or one (a click on a pad's number) — with the board's / own expansion / covered and whole land / own margin / none, and a pad with its own shows it in words in the list. Agents: `set_pcb_pad_mask`; `get_pcb_graphics` lists the pads that have their own. Looked at in a sandbox, both themes. |
| Fabrication drawing | **A drawing for the board house** (brief 159; `core/pcbDrawing.ts`, the `drawing` layer and `dimension` kind of `core/pcbGraphics.ts`, `server/kicad/boardGraphics.ts`). The board graphics gained a fifth layer, **drawing** — KiCad's Dwgs.User, an Altium mechanical layer: what the maker reads, never made on the board, allowed to reach 80 mm past the board — and a kind that lives only there, **dimension**: two points measured, its line `offset` mm to their left, its value in the board's units. It is written as KiCad's aligned dimension, whose value and text KiCad works out again when it loads the board (KiCad reads both of the generated ones back as the board's width and height, `fabDrawing-native.test.ts`). **Dimension the board and write its notes** (`pcb.drawing.generate`, `draw_pcb_fabrication`) dimensions the outline's width and height and writes numbered notes of what the board says — size and shape, layers and thickness, dielectric, copper weights, mask and silkscreen per side, finest track and clearances, plated and non-plated holes with the smallest — and nothing it does not hold; made again on each call, it leaves a person's own graphics and the ones they locked. The fabrication package plots the drawing with the outline to `fabrication/drawing.pdf` and names it in its README. **In the window**: Silkscreen, mask & drawing → Drawing has Dimension (three clicks: two points, which catch board corners, pads and holes, then where its line stands) beside the other tools, and the one button that writes the drawing; the board's right-click has "Add dimension from here"; the drawing is drawn in its own grey, text as long as KiCad writes it, so notes line up. The H1 sample carries its drawing, written after its copper. Looked at in a sandbox. |
| Scoped rules | **A rule with a scope, as Altium scopes its rules** (brief 159; `core/pcbScopedRules.ts`, `core/commands/pcbRules.ts`, `server/kicad/scopedRules.ts`, `mcp/pcbRuleTools.ts`, `dialogs/ScopedRulesSettings.tsx`, `BoardRuleAreas.tsx`). `pcb.scopedRules`: each a name, a scope — **nets**, **two net classes** (copper of one against the other), **copper layers**, or an **area** of the board (a polygon, on some or all copper layers: Altium's room) — and a clearance, track widths (least, largest) or both; off keeps it without effect. A scoped rule only **tightens**: a clearance or least width under the board's own is refused, so the window's quick checks (which know the board's rules alone) never refuse what KiCad would allow; loosening stays the net classes' job. Written after the net classes' and the pairs' as KiCad custom rules (later rules win): `'NET' == A.NetName`, `A.hasNetclass('X') && B.hasNetclass('Y')`, one rule per layer with its `layer` clause, `A.intersectsArea('RS_RULE_<id>')`; an area is written into the native board as a named KiCad rule area that keeps nothing out. KiCad enforces them in its check, its pour filler (they join the fill's source, so pours refill) and the gate of every routed edit, which now runs KiCad's DRC wherever net classes or scoped rules are in effect (`hasNativeRules`). `scopedRules-native.test.ts`: an area rule round a pad finds the track near it, the same rule elsewhere nothing, a nets rule its net, and a file with every kind of scope is read whole. **In the window**: Board setup → Scoped rules — the rules as a list, the picked one with its name, scope (nets with a search, two classes, layers, an area as X/Y/width/height and its layers) and limits, each saved, turned off or deleted on its own as one step; the board draws an area rule as a dashed room with its name and what it asks. Agents: `get_pcb_scoped_rules`, `set_pcb_scoped_rule`, `remove_pcb_scoped_rules`. |
| Position locks | **The board opens unlocked; a component locks on its own and shows it** (brief 184; `boardMenu`, `BoardSheet` `PositionLock`, the app's menu `toggle`). The padlock among the canvas tools locks or unlocks every placed component (brief 125); open by default — the reference hexapod no longer locks its placements. A component's right-click menu has its own lock as a switch: "Lock position" with an open padlock and the switch off, or "Position locked" with a closed padlock and the switch on, each with a line of what it means; one guarded Undo step (`pcb.placement.lock`, agents `set_pcb_placement_lock`). A locked component shows a padlock right after its reference — a small amber glyph, about 10 px at any zoom, with no disc, only the thin dark edge of the reference text; inside the courtyard's top right corner when references are hidden (brief 188) — never faded with the layers. The app's menu gained the switch item (`MenuItem.toggle`, `menuitemcheckbox`). Tried with real right-clicks in a sandbox. |
| Selection filter | **What a click picks on the 2D board, as Altium's selection filter** (the plan of brief 156, P2; `features/board/PickFilter.tsx`, `pcbView.unpickable`). Filter, beside Measure, opens a panel of the seven kinds — components, tracks, vias, pads, regions, silkscreen / mask / drawing, mounting holes — each with what a click on it does, and All; the button stands raised with "6/7" while a kind is left out. A kind left out is drawn as before and a click goes through it to what lies under it: with Tracks off, a click on a track under a module picks the module; with Components off, the tracks over a module and the pour under it are what a click reaches. It is window state shared by the windows and set by agents (`set_ui_state pcbView.unpickable`), applied by the sheet's classes (`pickFilter.css`) and, for regions and holes, which are found by position, by the picking code. Tried with real clicks in a sandbox. |
| Undo per place | **Each place keeps its own Undo and Redo** (brief 191; `core/history.ts`, `ProjectStore` `dispatch` / `undo` / `redo`, the window's `historyScope`). A change is kept in the history of the place it was made in: the window sends its place with every change — the Robot place (and its control mode), Motion, Schematic, PCB, Code, Parts, Project, Build, or `edit:assembly:<id>` / `edit:part:<id>` for an editor of its own —; an agent's or a service's change goes to the place that works on it (`scopeOfCommand`: `pcb.*` to the PCB, `schematic.*`, `net.*`, `board.*` to the Schematic, `firmware.*` to Code …). Undo in a place takes back that place's last change: at once when nothing happened since, else as its structural difference — fields, things added or removed by id, an order — applied backwards on top of the project as it is now, so what other places did since stays; refused, naming the place that changed the same thing again ("Undo in Robot: what that change touched was changed again in Schematic since. Undo there first."). When the project was last changed (`updatedAt`) is no one's edit. Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z step the place in front — the 3D view, the schematic, the PCB, Code outside its editor, a window of its own —; a text field and the Code editor (Monaco, each file its own) undo their own text. The bar's buttons say whose ("Undo in PCB") and stand enabled only for what that place has. Agents: `undo` / `redo` take `scope`; left out, the latest change of any place. Tried with real keys in a sandbox: a part turned on the PCB stood through Ctrl+Z in the Schematic (whose Undo stood disabled), went back with Ctrl+Z in the PCB, came again with Ctrl+Y. |
| Select similar | **All that share one property, selected together** (the plan of brief 156, P2; `features/board/similar.ts`, `boardMenu`). The right-click menu of a track has Select similar ▸ the tracks of its net, of its net on its layer, of its width, on its layer; of a via, the vias of its net, of its size, and the tracks and vias of its net; of a component, the components of its module, on its side, locked or free — each with how many it takes, the ones that take none dimmed. What it takes is one selection, as an area's: tracks and vias drawn selected and deleted together (Delete), components moved, aligned and flipped together. Tried with real right-clicks in a sandbox: from a VBAT track, "Tracks of VBAT" took its four tracks. |
| Area select | **A box that selects, and moves nothing** (brief 187; `BoardView` `areaMode` / `endBox`, `boardBoxSelect.ts` `copperInBox`). **Area**, beside Select, puts the 2D board in area mode: the pointer is a cross, and a left drag only draws a dashed box (the wheel pressed still pans; the right button still opens the menu) — taken before anything under it, so no component, track or region is pressed. Drawn left to right it takes what lies wholly inside, right to left whatever it touches (green, dashed), as Altium and the schematic; Shift or Ctrl adds to what is selected; a click without a drag clears the selection. It takes components by their courtyards and the tracks (by their centre lines) and vias (by their lands) of the layer picked out — every shown copper layer on All, no copper while a silkscreen, a mask or a mechanical layer is picked out —, leaving out what the selection filter does. Select's Shift-drag box takes copper too now. Several tracks and vias are one selection: drawn selected, deleted together as one Undo step (Delete, the trash among the tools, or "Delete the N tracks and vias" in the right-click menu); one track alone is picked as a click picks it, with its Properties. Tried with real mouse drags in a sandbox: left to right round a servo driver took it, its four tracks and twenty stitching vias, the view unmoved; right to left across the long VBAT track took it. |
| Arranging components | **Several components selected, moved and aligned together** (brief 159; `core/pcbAlign.ts`, `core/commands/pcbArrange.ts`, `features/board/{boardBoxSelect,useFootprintDrag}.ts`). Shift or Ctrl+click adds a component to the selection or takes it out; Shift+drag on the board draws a box — left to right it takes the components wholly inside, right to left those it touches. Pressing one of several selected and dragging moves them all, as one step (`pcb.place.many`, guarded by where each was). The right-click of a selection aligns its courtyards' left, right, top or bottom edges, puts their centres in a column or a row, or distributes them across or down (three or more: the outermost stay) — `pcb.align`, one step. A locked component refuses the step and is named. Agents: `move_pcb_components`, `align_pcb_components`. Tried in a sandbox with events sent from the page: three selected, the menu, a refusal on H1's locked parts, a group drag of two and its one Undo, an align. |
| Regions rebuilt when asked | **A region is not filled again by itself** (brief 158; `core/pcbZones.ts` — `pouredPcbZoneFill`, `pcbRegionsRebuildAutomatically` —, `core/commands/pcbZones.ts` `pcb.regions.rebuild`, `server/zones/ZoneFillService.ts`, `server/board/routePath.ts`, `server/pns/PnsRoutingService.ts`, `server/kicad/boardDrc.ts`, `features/board/BoardRegionsBar`). **The setting**: `pcb.regionRebuild` — absent (the default, as in Altium) or `'auto'`. **Manual**: an edit of copper (a routed path, Push & Shove, a drag or slide, a width, the autorouter) is checked locally and, where the board has net classes or keepouts of copper, by KiCad's DRC of the board as it stands — its regions in place, not filled (`checkNativeRegions`; KiCad's word on connections left to the board's own connectivity) — and stored; the regions keep their last fill, which still counts as copper for connectivity and the ratsnest (`pouredPcbZoneFill`: only entries whose region still exists with its net and layer, and teardrops only while the board has them), drawn lighter and hatched in 2D, shown in 3D, until "Rebuild regions". The live diagnostics check the board the same way. **Auto**: as before — a path is filled around before it is stored and must keep every plane pad group joined — and any other change that leaves the regions out of date is rebuilt in the background once edits pause (400 ms, one board at a time, never twice for the same board after a failure). **In the window**: a bar at the top of the board, beside the canvas tools — "Regions up to date", or "Regions out of date" with **Rebuild regions** (B), or "Rebuilding regions" with KiCad's step, a bar and Stop — and the **Auto rebuild** switch; the Zones panel and the region panel say the same. **Measured** on H1 in a sandbox: a width changed in about 2.8 s manual (7.9 s the first time, while KiCad's check of the board before was being made), 9.1 s auto. **Agents**: `set_pcb_region_rebuild`, `get_pcb_zones` `rebuild`, and the instructions tell them to call `fill_pcb_zones` before trusting connectivity, checking or ordering. Tested: the command, the poured fill and what it leaves out, connectivity through a stale fill and none through a removed region (core); the manual path stored at once and the rebuild then showing the cut plane, the auto path refused for cutting it (KiCad). |
| Region properties | **A double-click on a region opens its properties** (brief 158; `features/board/details/{RegionDetails,regionArt,regionModel}`, `core/pcbZones.ts`, `server/zones/bridgeScript.ts`). A click on a region's outline selects it (and no longer opens the Zones panel — brief 129); a double-click opens its properties over the right of the board, without moving it. **A pour**: its name typed over, lock and close in the head; **Overview** — the region to scale with its copper (the last fill hatched while out of date), area and copper with how many islands, "Out of date" with Rebuild regions, net and layer, Edit outline, Add cutout, Delete; **Clearance** — a drawing of a pad in the pour and a foreign track beside it with the clearance, thermal gap and spoke width written on it, the pad connection as four cards with pictures — **Thermal relief**, **Solid**, **Relief on through-hole** (surface-mount lands solid; KiCad's THT_THERMAL) and **No connection** (KiCad's NONE) — and the distances; **Fill** — minimum width, priority (what it decides), islands (remove all, below an area, keep), corners (sharp, chamfered or rounded, KiCad's corner smoothing, with its size). **A keepout**: Overview and Keep out (tracks, vias, pads, pours as cards; its layers as chips). Edits are a draft — "Changes not stored yet", Apply as one guarded Undo step, Cancel; the regions go out of date. A keepout may now name all ten copper layers (it was held to six). Agents: the same fields in `set_pcb_zone`. Tested: the new settings and what they refuse, a saved pour unchanged, ten-layer keepouts (core); the pictures and tabs (render); KiCad's pcbnew accepts the connections and smoothing. |
| Rule check | **KiCad's design-rule check is a panel and a layer of the board** (brief 158; `core/pcbDrc.ts`, `server/board/DrcService.ts`, `server/mcp/drcTools.ts`, `features/board/drc`). **Run**: Check in the toolbar, or the count in the status bar, opens the Rule check panel; Run rule check is a background job (`pcb.drc:<board>`, stoppable) — regions with something to fill are rebuilt first and that fill stored, as KiCad's own check does; the result is kept per board on the server, sent to every window, and out of date once the board changes (its key: the board's copper, regions, parts, rules, silkscreen and mask). **The panel**: errors, warnings and "On the board" as three switches; when it was run, how long, whether regions were rebuilt; out of date in words; the violations grouped by rule in words (Clearance, Short circuit, Tracks crossing, Unconnected, Track dangling, Courtyards overlap …), errors first, each row what KiCad measured ("clearance 0.2 mm; actual 0.15 mm") and the items it names; while there is no current result, the board's own checks as "As you edit". A click frames the violation. **On the board**: every track, via and pad a violation names — found by its position, net and layer — glows in `--pcb-violation` (Altium's green; amber for a warning) and is hatched; an unconnected pair is joined by a broken red line; each violation has a mark where its items come closest (KiCad gives an item's anchor, such as a track's start); the picked one pulses and names its rule. **Agents**: `run_pcb_drc` (answers within about 45 s, else `get_pcb_drc`), `get_pcb_drc` (by severity and rule, every violation with its items in board mm, stale). Tested: the model (rules, items, layers, measures, groups, keys), the matching and placing of marks, the panel (render); tried on H1 in a sandbox with a track laid across two nets: 4 errors and a warning, each marked on the board, dark and light. **Brief 165**: the copper a violation names is also filled with white stripes inside its halo and carries a warning triangle — red for an error, amber for a warning —, the clickable mark where its items meet is that triangle, and so are the board's own quick checks (`drc/WarningSign`). |
| Fabrication outputs | **What a board house still asked for is in the package** (brief 158; `server/kicad/KicadService.ts` `manufacturingOutputs`). Beside the Gerbers, drills, BOM and positions, KiCad writes **ODB++** (`odb/robot-odb.zip`) and **IPC-2581** rev C (`ipc2581/robot.xml`) — the formats a house or an assembler takes instead of Gerbers —, the **IPC-D-356** netlist a bare board is tested by (`netlist/robot.d356`), the **drill map** (PDF) and **drill report** with the drill files, **assembly drawings** of each side (fab layers, courtyards, silkscreen, sketched pads; the bottom mirrored) and **every copper layer** as one PDF to review, and the board's **statistics** (`stats.json`); the README names them. Tested with KiCad 10.0.8 (`outputs-native.test.ts`: each file there and of its kind). Not sent to a house. |
| Layer stack | **A board's stack is defined layer by layer** (brief 156; `core/pcbStack.ts`, `core/pcbConfiguration.ts`, `core/commands/pcbConfiguration.ts`, `server/kicad/board.ts`, `features/board/dialogs/{StackupSettings,stackEdit,BoardStackPreview}`). **The model**: `pcb.stackup` keeps its four fields (count, total, copper per layer, mask colour) and may say more — `side` (the copper face of a single-sided board), `copper` (every layer: thickness, use signal / plane / mixed, display colour), `dielectrics` (every layer between two copper layers: thickness, core or prepreg, material, εr, tan δ), `masks` (top and bottom, each a colour and thickness or none) and `silkscreen` (each side's ink — white, black, yellow — or none). A board that says nothing more is worked out from the four fields exactly as before (even FR4 gaps, one mask colour), so its fills and routes stay current; given arrays set the total and the outer copper. Counts are 1, 2, 4, 6, 8 and 10; a single-sided board has one copper layer, mask and ink on the sides that have them, and no vias (`pcb.via.add` refuses them). A count that would leave copper on a removed layer is refused, as before. **Native**: the board's KiCad stackup is written row by row — each copper layer's thickness, each dielectric's kind, material, εr and tan δ, each side's mask colour and thickness, each side's silkscreen — and a single-sided board is a two-layer KiCad board with its empty side kept out of reach of both routers (a full-board keepout on that layer for Freerouting and the native router); fabrication plots only the copper, masks and silkscreen the stack has. KiCad 10.0.8 builds, checks and plots a ten-layer board with planes, an RO4350B prepreg and a red bottom mask under a black top, and a single-sided board with its copper on the bottom (`stack-native.test.ts`); KiCad's Push & Shove routes on inner layers of eight- and ten-layer boards (`PnsRoutingService-stack-native.test.ts`, the helper rebuilt without its 2/4/6 limit). **3D**: each side's mask in its own colour (or bare laminate and copper where there is none), the ink only where the stack has silkscreen, every copper layer at its own depth. **In the window**: Board setup → Layer stack is a summary (layers, total, dielectrics, each mask), the construction (Single-sided — with Copper on top / bottom —, Two layers, Multilayer) and "Add 2 inner layers" (up to 10), then the stack from the top silkscreen to the bottom one as rows — a band in the layer's colour, as thick as it is, its name and what it is, its thickness —, + under a copper layer to add one beneath it and − to take an inner one out, and on the right the settings of the row that is picked: a silkscreen's ink or none; a mask's colour as swatches or none, and its thickness; a copper layer's weight (½, 1, 2, 3 oz), thickness, use and the colour it is drawn in (the theme's, or one of nine); a dielectric's kind, material (FR4, RO4350B, polyimide fill in their constants), thickness, εr and tan δ. Adding a pair puts it in the middle, alternates prepreg and core from the outside in and shares the board's thickness evenly; taking a layer out joins the dielectrics around it; the total in Board dimensions scales the dielectrics. An odd count is shown while drafting and Apply is refused with the reason, as is a stack that would leave copper behind. The isometric board on the Board page draws each layer at its depth in its colour, with each mask, and makes room for ten labels. The layer list, the status strip, 2D, the Details panel's Stackup tab and 3D draw a layer in its own colour where one is given. **Agents**: `set_pcb_configuration stackup` takes all of it (`copperLayers` 1–10, `side`, `copper`, `dielectrics`, `masks`, `silkscreen`), `get_pcb_configuration` gives `stackup.stack` resolved, and a paragraph in the server's instructions says how to choose a stack (the fewest layers; planes next to signals; symmetrical; masks and ink per side; impedance not computed). A graphic on a side the stack makes no silkscreen or mask for is reported (`pcb.graphic_unmade`). Tested: the stack resolved, merged, refused, packaged and identical for a board without one (core); adding, removing, one side and two, scaling (editor); KiCad on ten layers and one side. Tried in an isolated sandbox: H1 given eight layers and a black / red mask over MCP — 2D, 3D, the layer tree and a KiCad refill of its pours; the editor driven by clicks in both themes. |
| PCB navigator | **The navigator's tabs are trees** (brief 156; `features/board/navigator`, `BoardNets`, `PartsTray`, `BoardLayers`). **Nets** — grouped by what they carry (Ground, Supplies, Signals, told by the kinds of their pins) or, when the board has net classes, by net class (with each class's width and clearance; the nets of none under "Board rules"); a group's head has a node in its colour, its name, its pads and open connections, its count; its nets hang from one line in the group's colour, each on a branch, with their pads and open connections as before. **Components** — by kind (controllers, drivers, sensors, power, connectors, passives …, each saying how many are not placed yet) or by side (top, bottom, not placed). **Layers** — Copper (the stack's layers in their colours, with their use where it is not signal, "8 layers · 1.60 mm · 2 planes"), Silkscreen & mask (each side's; one the stack does not make is dimmed and says "None"), View objects. A group folds with a click; a search opens every group. Looked at in both themes in an isolated sandbox. |
| Background work | **Long work runs in the background, a newer request stops the older, and the window shows it** (brief 154, section 5e; `server/jobs/Jobs.ts`, `core/jobs.ts`, `server/compute`, `shell/BackgroundWork.tsx`). **The scheduler**: a job has a key, a label, progress and what it is doing; a job of a key that runs supersedes it (aborted through its signal, its result dropped) or queues behind it; repeats are debounced; a job may be stoppable; it follows a signal it is given (a routing session's). **Jobs now**: a native copper edit's finish — "Checking the copper edit", step by step: KiCad finishes the path, fills the pours, clearances, KiCad's design-rule check, storing; a path's check (superseded by the next check of the board) and an edit to be stored (queued) through the route-path gate, with Properties' width and size; a pour fill or stitching (`pcb.fill:<board>`, stoppable; a fill asked for while another runs takes its place — the older ends "cancelled", "A newer fill of this board took its place"); the design checked after a change ("Checking the design", each analyzer in turn). **Less work**: the copper's connections with the pours ask a grid of the pours' edges, built once per polygon, and keep which islands of a fill touch — the same answers as the loops over every edge (a test holds them to it on the real H1 fill), 0.9 s → 7 ms for H1's ratsnest; validating a fill uses the same grid (whole fill ~30 ms); diagnostics keeps every analyzer's answer while its inputs are the same objects (`Analyzer.depends`: a PCB edit re-runs the rules and the board, not interference, wires, joint travel, physics or tolerances); KiCad's DRC of the board before an edit is kept per physical source and started when the drag or route begins; the wires' distance fields are made in a worker thread (`compute-worker`). **In the window**: the PCB sheet is memoized with stable handlers, so the pointer moving over it re-renders the coordinates, not the board. `BackgroundWork` shows the newest job — a ring, its label and what it is doing, a thin bar, "+N", a stop × where it may stop — in the bar at the foot of the PCB and Code places and in the corner of the others; nothing while idle, nothing for a job under 300 ms; a click lists every job with its time and progress. **Agents**: `list_background_jobs`, `cancel_background_job`; the greeting and a `jobs` message carry them, at most ten times a second. **Measured** on H1 (a slide of a track, 12 moves, then finish, after a first edit warmed the caches; the server profiled in a sandbox, the code before and after): during the finish the server's thread was busy 8.3 s and blocked 7.8 s, up to 3.8 s at once; now 1.4 s busy, 0.8 s blocked, the longest block 0.23 s; the finish 16 s → 7 s, most of it KiCad's own processes. In an offscreen window driven by pointer events: no stall over 40 ms while hovering or dragging, ~20–35 ms frames (software rendering), one ~55 ms frame when the stored edit arrives. Tested: the scheduler (supersede, debounce, queue, stop, a session's signal, failure), a fill superseding a fill, the geometry against the plain loops, diagnostics and the PCB services. Looked at in an isolated sandbox in both themes: the bar in PCB while a fill runs, its list, the corner chip in Robot. |
| Code place | **A JetBrains-style IDE** (brief 116, section 5b; `features/code`): the main toolbar (the controller, Build, Upload, Serial monitor, Search Everywhere, Keymap), nine tool windows on named stripes — **Project** (controllers and their files; new, delete), **Structure** (clangd's document symbols, nested; the one the caret is in marked), **Bookmarks** (F11), **Problems** (clangd's and the compiler's, this file or the controller), **Find** (Find in Files, Find Usages), **Build** (the guided Program flow and the compiler's output), **Serial** (arduino-cli's monitor: port chosen, never guessed — or the one the toolchain recognised; baud from `Serial.begin` in the code; line endings; it lets go of the port when an upload starts), **Robot** (what the open file touches: the board, the pins it names with what each is wired to, the motion steps that point into it, the controls and connections that reach the board) and **Agent** (what agents changed since you looked, with a diff; Show, Mark as seen, Undo when the file has not been edited since) — sizes and which are open remembered in the browser; editor **tabs** (one Monaco editor, each tab keeps its view; a lock on the generated pin map; a teal dot where an agent changed something; tabs and bookmarks remembered per project), **breadcrumbs**, an **inspection widget**, a **status line**. Popups: **Search Everywhere** (Double Shift; Files / Symbols / Actions — every action of the place and of Monaco with its key), **Recent Files** (Ctrl+E), **File Structure** (Ctrl+F12), **Find in Files** (Ctrl+Shift+F: case, words, regex, a controller or all, the line in context; Ctrl+Enter keeps it in Find), **Rename** (Shift+F6), the **Keymap**. **JetBrains' default Windows keymap** (IntelliJ IDEA 2026.3) for 60 actions, bound once for every editor of the window (also the Project place's). In the editor, from clangd: completion, Ctrl+B / Ctrl+Click, Ctrl+Alt+B, Ctrl+Shift+B, Ctrl+Q, Ctrl+P, Alt+F7, usage highlighting; Ctrl+Click on a declaration and Ctrl+Alt+F7 open a **usages popup** and Ctrl+Shift+I a **Quick Definition popup**, both of a fixed size beside the cursor as in IntelliJ (no full-width peek), a JetBrains-style right-click menu,, Alt+Enter quick fixes, Ctrl+Alt+L (clang-format), inlay hints (parameter names), **semantic colouring** in a JetBrains-like scheme from the tokens (`--syn-*`), folding, sticky scroll, live diagnostics. **The robot in the code**: hovering a `PIN_…` name says the pin, GPIO, what it is wired to and the net; a diamond in the gutter where a step of a motion's flow points (a click opens Motion); code vision above a function — the motions whose steps it does, the controls it handles; an upload mark beside `setup()`. **The agent in the code**: every line an agent changed in this session marked teal (yours blue), mapped through later edits. Agents: `set_ui_state.code` opens a file at a line with a tool window. Looked at in an isolated web sandbox on the hexapod in both themes (2026-11-15). **Languages and running** (brief 126): C/C++ and Python coloured as JetBrains does it before any server answers (functions, types, constants, builtins, `self`, decorators, docstrings); **Run** — a Python file runs on this computer with the interpreter chosen among the ones found (the `py` launcher, the PATH; remembered on this computer), in a copy of its controller's files with the generated `pins.py`, in the **Run** tool window (Alt+4) with its output, a line of input, Stop and Rerun; **Deploy** — a Raspberry Pi's files (with `pins.py`) are copied to `user@host:folder` with the system's `ssh` and `tar`, signing in with the person's SSH key, never a password, and saying what to do when the device does not answer or let it in. Agents: `list_python_interpreters`, `choose_python_interpreter`, `run_python` and `deploy_controller` (both wait for the person's yes), `stop_run`, `read_run_output`, `set_deploy_target`. |
| Firmware | Per-controller source files in **Monaco, the editor of VS Code** (C++ / Python, find, folding, multi-cursor), and a pin map (`pins.h` / `pins.py`) generated from the wiring. **Build and upload** through arduino-cli with a guided *Program flow* (toolchain → board package → compile → programmer → connection → upload): each step says what is missing and offers the one action that fixes it. Compiler errors are listed, link to the file and line, and are marked in the editor. Robot Studio can install arduino-cli itself (pinned release, SHA-256 verified) and board packages from an allow-list. Verified here with a real compile for `arduino:avr:nano`, and on 2026-11-14 for `esp32:esp32:esp32doit-devkit-v1` (esp32 core 3.3.12, installed through the app's own approval dialog): the hexapod's gait controller, Wi-Fi included, builds without a warning — 927 860 bytes (71 % of flash), about two minutes the first time. |
| Mechanical | Eight parametric templates (plate, L-bracket, NEMA 17 mount, disc/flange, shaft, spacer, spur gear, wheel), six materials with mass estimate, live preview, re-editable. |
| Diagnostics | After **every** change the server analyses the design and keeps one list of issues (`src/server/diagnostics`): the electrical rules, **real interference** — every pair of parts whose boxes overlap is intersected as solids in the kernel (catalog parts are turned into solids too), giving the shared volume in mm³ and where it is — and **joint travel**: each joint is moved through its range and the parts it carries are tested against the rest, which finds where a leg jams; the other joints stay where they stand, and when one of them is away from rest and moves one of the two parts that meet, the issue says so ("It depends on the pose: M6 moves with L2 coxa, which stands at 45°") and `check_joint_travel` lists it as `posed`. Each change is compared with the one before and logged (who did it, what appeared, what was resolved). **Agents are told**: the answer of any tool that changes the design carries `design_feedback`; `run_checks` gives the full list, `get_diagnostic_log` the history. In the window: the Checks tab (open issues / history), clashing parts drawn red with a marker at the spot. Results are cached per pair of shapes in a relative pose, so six identical legs cost one. |
| Mates are constraints | A part mounted on another is **held** there (`src/core/constraints.ts`): `update_part` and `transform_assembly` refuse to pull it off and say what to move instead. In the 3D view a selected part that hangs on a joint is **dragged by its body**: the point that was grabbed follows the cursor, but only around (or along) that joint's axis and within its limits — it cannot be pulled off. **Shift-drag moves the whole limb**: every joint between the grabbed part and the body turns so that the grabbed point follows the cursor (inverse kinematics, `src/core/ik.ts`) — drag a foot and the leg follows. The joint's ring turns one joint too; a group of parts fixed together has one gizmo for the whole group. The hint line says which applies. Position fields of a held part are read-only. |
| Joints | A mate becomes a joint (`set_joint`): revolute or prismatic about the mate's axis, with limits, a name and the part that drives it. `move_joints` poses the robot (the parts beyond a joint follow, through the tree of mates); `check_joint_travel` reports the collision-free range of each joint. In the window every joint has a slider in the project inspector: dragging shows the robot move at once (a local preview), letting go stores the pose; "Back to 0" returns to the built pose. |
| The window | The mouse is the same in every view (brief 122): the wheel zooms, the wheel pressed and dragged pans every flat sheet and every 3D view wherever it is pressed (claimed by `useSheetView` before anything on the sheet sees it; `VIEW_MOUSE` on the 3D controls), the left button picks. Right-click opens a context menu (`ui/ContextMenu`, brief 123): on a schematic sheet the menu of a unit (picture and title, manage, show in 3D), of a net (select and edit its wires, route automatically) or of the sheet (add, fit, actual size, all pins); checked in an isolated web sandbox on the hexapod. The second redesign (section 5b): a bar across the top with the seven places by name; the place fills the window; the outline, the card of what is selected and what the pills open float over it. **Dark and light** themes (the 3D scene, the schematic and Monaco follow; remembered across restarts; `set_ui_state` sets it). The status strip and the always-open inspector are gone: their content is in the project menu, the pills' panel and the Pose popover. |
| Details panel | **A click opens no card; details are asked for** (brief 129, `features/details`; Robot, Motion and Schematic — and the PCB's own Properties by the same rule, at the end of this row). Selecting a part, a wire or a sub-assembly only adds **Details** (and Delete) to the dock. Details — the dock's button, D, a double-click in the 3D view or on a part's row, or the right-click menu — opens a panel over the right of the view, from under the top bar to above the dock (to the bottom where the view is wide enough for both), 420 px wide. The view does not shift when it opens or closes (`ViewOffset` no longer knows the panel), it follows the selection, and it closes with it; Escape closes it before it clears the selection. **A part** has a head (its picture in its group's colour, its name typed over to rename it, where it is, its id) and tabs — only those that say something (`detailsModel.partTabs`): **Overview** — the part alone in 3D to turn (the kernel's solid, framed so its box fills the picture), its open problems, three tiles (mass with its share of the robot, size, how many — a click selects them all), "Made here · 3D print — PETG · 60 % fill · ISO 2768-c" or "Bought · Motors" leading to the next tab, its standard group in words, a board's program state, and how it moves: a joint as a dial (the arc it may turn through, zero, where it stands — following the slider live), its travel, what drives it and the slider; or what it is mounted on, as a button that selects that part. **Build** (a made part; it was Material until brief 201) — process and material as two cards (a picture and a line per process; the colour it is drawn in, plastic or metal, density), **Make it** (brief 201: the machine of the workshop its shop is made on with Workshop…, or the way to set one up; whether the part fits it as it is printed; its print settings in a line; for a printed part its slice — Slice / Slice again, time and filament, Copy to the printer's folder, Send, Send and print where the printer has a link —, the Make sheet's own plan, slice and hand-over), its route, the files, mass of one / how many / all, the fill as a bar, "How exact": the ISO 2768-1 class as four buttons with what it allows on the part's longest side, each fit with its limits, roughness, finish and revision, the maker's note, and the files as tiles (STL, STEP, DXF for a sheet part, Drawing). **Specs** (a bought part) — kind, maker, standard, catalogue id, the specifications with their units, mounting points. **Wiring** — the pins as one strip, each in the colour of its net, "10 of 37 wired", what it is wired to, every pin with its net. **Program** (a board) and **Hierarchy** (brief 201; Placement on a schematic sheet: the levels it sits in, each with its Edit — on the schematic its way down the sub-assemblies as buttons that open them —, sub-assembly and group to choose, position and rotation, mounting points and the form that mounts it). Brief 201 tried in an isolated sandbox with the real PrusaSlicer, dark and light, 1500 and 960 px wide: the femur frame sliced from its Build tab (1 h 1 min, 15.1 g) and copied to a test printer's folder, the Workshop dialog opened from it, the Hierarchy tab of a part, a board (five tabs that fit), a sub-assembly and a part's own window. A **wire** has its facts in place of the picture and no Placement. A **sub-assembly** has Overview (description, "Open this sub-assembly", parts / to buy / to make, its parts by standard group as one bar, mass) and Organise (belongs to, duplicate, dissolve, delete). **Several parts** have a summary (count, kinds, mass, the group bar, each part a click away). **The right-click menu** (`features/robot/menuItems`, briefs 123, 129) of a part or wire — in the 3D view or the outline: Details, Material & making or Specifications, Wiring, open its sub-assembly, hide / show, duplicate, delete; of a sub-assembly: Details, Open, Duplicate, Dissolve, Delete with its parts; of the view: Add…, Fit, View orientation, Pick faces, Keyboard shortcuts (brief 144). A right-click selects what it is on; one on nothing leaves the selection alone; the end of a right-drag (which moves the view) opens nothing. A face picked with Pick faces is told in a small card above the dock, where the card used to say it. **In the Schematic** the same panel lies over the right of the sheet (beside the stage, under the place's bar, above the sheet's dock): the dock gains Details while a unit or a connection is selected, the right-click menu of a unit has Details and Wiring and that of a net Details, a double-click on a unit or a wire asks too, and D. **A click on the sheet no longer moves it**: it used to re-centre and zoom on whatever was selected, and to leave room for the card; now only a part picked somewhere else (the navigator, another place, an agent) is brought into view. A part's Overview there leaves out how it moves and — in every place — says how far it is wired (the pin strip, "10 of 37 pins wired", leading to Wiring). **A connection** has details of its own (`NetDetails`): its name typed over to rename it, power / ground / signal by the pins on it, pins and parts counted, the parts it joins with their pins (a click shows the part on its sheet, a pin is taken off there), whether its wires are drawn by hand (with "Route automatically"), and Delete. In the System Overview a net picked in Connections adds Details to that view's tools, and a net picked in a bundle's callout opens it. **The PCB**: selecting a component or copper opens nothing; Properties are asked for from the toolbar, from a "Properties" button among the canvas tools, or from the canvas's new right-click menu (`boardMenu`: Properties, Focus, Rotate, Show on the schematic / the robot, Take off the board; the board's own when nothing is selected), and the panel lies over the canvas — the canvas keeps its size. Closing it from the toolbar or the tools keeps the selection. The old card (`Inspector`, `PartCard`, `NetInspector`, `AssemblyInspector`) and the store's `partDetails` are deleted. Looked at in an isolated web sandbox on the hexapod, both themes, 1600 and 1000 px wide — Robot, Motion, Schematic (a sheet and the System Overview) and PCB; pictures in `docs/verification/details-panel-v1/`. **On the schematic** (brief 182) a part's details leave out the robot's hierarchy (brief 175, which stays in the 3D places) and open their actions, under the three tiles, with **See it on the PCB** — the board, the side and where it lies; the PCB place opens on that board with the part selected — or **Add it to the PCB** where it is not placed yet: its footprint in the middle of its board, then the same; a part on no board — an actuator, a motor, a battery — has **See it in the robot**, its group and where it sits, the Robot place opened with it selected (`features/details/PcbCard.tsx`, tested by render). Looked at in an isolated web sandbox on the hexapod: U1's card opened the PCB with U1 selected, a new resistor's placed it at the board's middle and selected it, servo M1's ("Motion · Leg L1 › Coxa · on no board") opened the robot. |
| Shown from elsewhere | **A part shown from another place is selected, ringed or called out** (brief 186; `state/store.ts` `revealInRobot`, `revealOnPcb`, `revealOnSchematic`; `features/robot/{PartCallout,partCalloutModel}`, `three/Callout.tsx`, `ui/Spotlight.tsx`, `features/board/boardFocus.ts` `revealView`). **In the robot**: "See it in the robot" — the schematic's Details, the schematic's "Show in 3D", the PCB's Robot link — selects the part, frames it with some 60 mm round it (the camera keeps its direction), shows its group if hidden, leaves an opened sub-assembly that does not hold it and closes the Details panel. **The callout**: one part with pins selected in the Robot place (not a plate or a wire, not several parts, not in Motion or control mode, not while its details are open) is called out as a component on the 3D board is (brief 169): a line rises from the top of its own bounds, put where the pose layer has the part now (`PoseLayer.standsOf`), so it follows a joint dragged, a motion or the gizmo — with the parts drawn as instanced batches there is no object per part to follow —, and a card with its reference, its name, its module, its group, how many pins are wired and its board, and **Schematic** (its page, or its device view, ringed), **PCB** (where its footprint is placed), **Code** (a programmed part) and **Details**; its × and Details put it away for that part (brief 172). The card and its line are one component shared with the PCB's (`three/Callout`). **On the PCB**: "See it on the PCB" — the card, the schematic's "Show on the PCB", the robot's callout — opens the part's board with it selected and rings its footprint as the schematic rings a symbol (the ring moved to `ui/Spotlight`, sized in the drawing's units): three waves, then it fades; a footprint not wholly in view is brought to the middle at the zoom the view has, zoomed out only as far as it must. In 3D the selected component's callout shows it. **On the schematic**: an actuator, a battery or a module on no board now opens its device view (it opened the schematic where it was). Tested: what the robot's callout says and when, where the PCB's view goes, `standsOf` with a preview and the gizmo, the cards. Looked at in a sandbox on the hexapod with the parts drawn as instanced batches, from a hidden offscreen window: M1 from its schematic Details, U2's callout and its four buttons, U1's ring on the PCB from the robot, U2's ring on the schematic from the robot; ×, Details, a plate, two parts and Motion with events sent from the page. |
| 3D view modes | **How the robot is drawn is chosen beside its name** (brief 135, `src/core/robotView.ts`, `features/robot/{ViewModes,viewIcons,projection}`, `three/{display,Studio}`). The bar over the 3D view — in Robot and Motion; it is there now also for a robot without sub-assemblies — ends, behind a line, with two icons. **Projection**: a click switches **perspective** and **isometric** (parallel projection). The view has a camera of each kind; where a view stands is always told as a perspective camera would — a direction and a distance from what is looked at — and a parallel camera turns the distance into its zoom, so a switch leaves the picture where it was and as large (five switches in a row: the same picture), and Fit, the kept view between places and the gizmo work in both. A parallel camera stands 20 m back, so nothing is cut off or missed by a click. **Display**, a menu of four, each with its icon, name and a line of what it does: **Shaded with edges** (the default) — every part with its edge lines: a made part's from the kernel, a catalogue part's worked out from its simple shapes where the surface turns by more than 30° (they had none before); **Shaded** — without the lines; **Wireframe** — edges only, see-through, in a line colour of the theme (selected, agent and problem parts in their colours; ghosted and faded ones faint), the faces not drawn but still there to be clicked, the wires as faint flat tubes; **Realistic** — a studio of its own, the same light in both themes: soft light panels for the reflections, one key light with soft shadows fitted to the robot, glossier materials, a lit floor that fades into the backdrop and takes the shadows, ambient occlusion (three's GTAO pass, which here sees only what is solid: not ghosted parts, handles or markers), no grid and no origin arrows — except that while physics drives the robot in control mode, which keeps it in the middle, faint floor tiles slide under it so that a walk is seen to go somewhere (it seemed to tread in place). It is window state the server holds (`UiState.robotView`): shared by the windows, remembered across restarts (`state.json`), and control mode and Motion draw the robot the same way. Agents: `set_ui_state robotView { projection, display }` — also for their own `capture_view` — `get_ui_state` reads it, and the server's instructions say what each is for. The app's menu (`ui/ContextMenu`) gained a line of explanation under an item (`detail`) and a mark on the choice in effect (`on`). Tested: what a patch may say of it, the two cameras (what is looked at is drawn equally large in both; a view handed over and back stays put), and an agent choosing it over MCP (902 tests in 167 files on 2026-11-15: 895 pass, 7 are skipped, and `firmwareSafety.test.ts` fails as before). Looked at in an isolated web sandbox on the hexapod: each style in both themes, isometric, a part picked by a click in wireframe, in realistic and in isometric, a sub-assembly opened in realistic, the gizmo, a switch of style without a reload; pictures in `docs/verification/robot-view-modes-v1/`. |
| View cube | **The view is turned on a cube, as SolidWorks' View Selector turns it** (brief 190; `features/robot/cube`). A cube of the robot's sides — Front facing −Y, Top +Z, as the standard views have them — drawn as SVG from the 3D camera's turn, in a gentle perspective (the eye five half-widths away) or parallel when the view is isometric, and turned with the camera live: `CameraPoseSync` writes the camera's turn on a frame in which it moved, and only a cube that is shown listens. Each face is cut in nine — the middle is the face, the strips along its sides edges, the squares in its corners corners: 26 regions. Under the pointer one lights in the accent (a corner on its three faces) and the caption names it ("Top front edge", "Top front right corner · isometric"); the region the view looks from is tinted and named ("Looking from: Top"). A click eases the camera to look from there (a view op `look`, eased as the standard views are); a drag turns the view as the orbit does (`turn`, instant). The labels lie on their faces in perspective and fade as a face turns away; the edges behind are dashed; the faces are shaded by a light fixed to the robot. The large cube is smoked glass — frosted in the light theme — with crisp edges, labels with a halo and rims like a chamfer; a view chosen on it is reached in 200 ms (brief 195). **Large** (brief 192): while Ctrl is held over the 3D view with nothing selected — in Robot, Motion and control mode, 90 ms after it is pressed and with no fade (brief 195), so a Ctrl+key, Ctrl+click or Ctrl+wheel typed at once does not show it, and another key hides it — it stands see-through around the point the view looks at, 52 % of the view's height (180–360 px); a click on a region turns the view and the cube stays, until Ctrl is let go. Ctrl+Space, or "View selector" in View orientation, shows it until a view is chosen, Escape or a click beside it; a drag beside it turns the view and leaves it. **Small**: 170 px at the head of View orientation, a dropdown of the bar over the view beside the projection switch, with the standard views under it — the app's menu gained a `header`; a click chooses and closes it, a drag keeps it open. No right-click menu draws it (brief 192). Tested: the 26 regions and the nine tiles of each face, their names, which faces are shown from where, the front drawn as the Front view shows it with its label upright, the edges behind, every point inside its box, the region a view looks from, the key in the three places, the menus. Looked at in an isolated web sandbox on the hexapod, both themes, with events sent from the page: a face, an edge and a corner under the pointer, a click on Top giving the Top view (+Y up, +X right), a drag in the menu turning the view with the cube, the selector put away by its click; then (brief 192) Ctrl held and let go, a quick Ctrl+key showing nothing, a click while held, no cube with something selected, the dropdown in both themes. Then with real mouse and keys in an offscreen Electron window: Ctrl held, a click on a face while held, Ctrl let go and pressed again with the mouse still (it brought nothing, until the pointer was asked for what is under it), and after a live code update. |
| 3D view keys | **The 3D design has SolidWorks' keys** (brief 144; `features/robot/keys`). One table (`keymap.ts`) is what the window acts by and what the list of keys shows. **View**: Space opens *View orientation* — Front, Back, Left, Right, Top, Bottom, Isometric (Ctrl+1 … Ctrl+7) and Normal To (Ctrl+8: straight at the face picked with Pick faces, or with none the nearest of the six square views), each with a cube icon of the face it looks at; F fits; Z / Shift+Z zoom out / in by a quarter; the arrows turn the model 15° (Shift: 90°), Ctrl+arrows move it a tenth of the view. The camera eases there in a third of a second (at once with reduced motion); a key held down adds up from where the last press was going, and the mouse or Fit takes over at once. The standard views are SolidWorks' taken into the studio's Z-up world: Front looks from −Y with X to the right and Z up, Top from +Z with +Y up, Bottom with −Y up. **Edit**: Ctrl+Z, Ctrl+Y (and Ctrl+Shift+Z), Ctrl+C / Ctrl+V — the selected parts pasted beside the originals in one Undo step, keeping where they stand to each other, or a selected sub-assembly with everything inside (`part.duplicate` takes `ids`, `duplicate_part` takes `partIds`) —, Ctrl+D the same at once, Del, Ctrl+A every part shown, Ctrl+S says it is saved already. **Show and hide**: Tab hides the part under the pointer (pressed again, the next one behind it), Shift+Tab shows every hidden part under it — parts a click would reach. **Tools**: S the shortcut bar (the view's menu at the pointer), Shift+F10 or the menu key the menu of what is selected, D, A, W / G, E / R, P, and ? the list of keys: two columns, SolidWorks' keys marked SW, both themes. A letter or digit is read by what the key says in the layout in use when that is Latin, else by where it is, so the keys work with a Persian layout. Robot has every key; Motion all but those that build; control mode only those of the camera (a key linked to a control wins there). The view's right-click menu gained View orientation and Keyboard shortcuts. Tested: the keymap (one meaning per chord in each place, layouts), the view maths (standard views and their screen axes, turning, moving, Normal To), the menu, copying several parts (in the core and over MCP, undone in one step). Tried in an isolated web sandbox on the hexapod with key events sent from the page: every view, turning, zoom, pan, Fit during a move, the orientation menu, the shortcut bar, the list in both themes and in Motion, Tab twice and Shift+Tab, copy, paste and one Undo. |
| Making data | **Every made part says how it is made** (brief 137, `src/core/making.ts`, `core/drawing/thread.ts`). Beside its process, a made part carries its **material** (a real grade: the known ones now include Aluminium 5052 and 7075, Stainless steel 304, Brass, Titanium Grade 5, POM, Nylon PA12, ABS, ASA, Polycarbonate and Carbon-fibre plate, each with its density, so its mass follows), its **stock** (a sheet of a thickness, a rod, a tube, a bar, a block) and its **route**: the steps in the order they are done, each one of sixteen kinds the software knows — print, laser, mill, turn, saw, bend; drill, ream, bore, thread, countersink, counterbore; insert (something pressed, melted or glued in), deburr, finish, other — with a note, and with the holes or shafts it works on, found by what they are as a tolerance finds them (`FeatureRef`). The first step gives the part its shape and has to be the one its process says (a laser-cut part's route starts with "laser"). A hole can be **threaded**: `thread` on its feature ("M3", or a fine pitch "M8x1") with how far it runs; it is put on a feature modelled at the thread's nominal diameter (so its screw fits it without a clash), and a threaded feature takes no fit. **What a part leaves unsaid is reported** after every change, so that the agent that designs it completes it: no material (`make.no_material`), no route (`make.no_route`), no stock for a part cut from stock (`make.no_stock`), a thread no step cuts (`make.thread_step`), a laser-cut part that is not as thick as its sheet (`make.stock`, an error), and — on the real solid — a step that names a hole the part does not have (`make.unmatched`). **The drawing carries it**: the hole table says a thread with its tap drill ("4× M3 through · tap drill Ø2.5") and the step that works on a hole ("Ø8 H7 (+0.015 / 0) through · ream"); beside the notes, which now say the stock, a block HOW IT IS MADE lists the route, each step with the tags of its holes; `get_drawing` gives `stock`, `route` and each hole's `thread` and `made_by`. **The build folder carries it**: every made part is written with its drawing as PDF beside its solid, a laser-cut part with its DXF outline first (a circuit board keeps its STEP only); the Make sheet and README say each part's route line by line and its stock. In the window, the Details panel's Material tab has a block "How it is made": the stock, the numbered steps with their holes, or that the route is not said yet; a thread shows among the fits. An edit of a part's shape keeps its route and stock while its process stays the same. Agents: **`set_making`** (process, material, fill, note, stock, steps), `thread` and `thread_depth` in `set_tolerances`, and a paragraph in the server's instructions. The reference hexapod says it for its ten printed parts — how each is printed and on which face, the nuts pressed into the coxa bracket and the tibia, the two bearings pressed into the femur's seats (named by their holes) — and has no making issue (asserted). Tested: threads, the route's rules, the command, the checks, the hole table, the build plan, an agent going from "not said" to a complete part over MCP (930 tests in 172 files on 2026-11-15: 923 pass, 7 are skipped, `firmwareSafety.test.ts` fails as before). Tried in an isolated web sandbox as an agent would: a laser-cut plate with tapped holes and a reamed seat, taken through every check to none, its drawing and build files looked at; pictures in `docs/verification/making-v1/`. |
| Controls | **What the robot can be told to do** (`src/core/controls.ts`, briefs 37, 78–81). A control is more general than a motion: it plays a motion (while held, or once), moves one motor (a step per press), stops the robot — or is a **command a board handles by itself** (a lamp, a sound, an algorithm: the board, the words it is sent, and optionally the file and the piece of its code that handles them, checked to be there). A keyboard key, a gamepad button or a stick may give a control from the window; one without is given over a connection only. **Connections** are how commands reach the robot — Wi-Fi, Bluetooth, a cable, a server on the Internet, a radio link — each with the board that listens; a control may say which it arrives by. Agents: `set_control`, `list_controls`, `remove_control`, `set_connection`, `remove_connection`; a control goes when its motion, joint or board goes. In the window the controls and the connections are two groups of the **robot's outline**, under a line: they open with a click like the groups above them (brief 84; one row per control, with every key and stick that gives it), and **Add** makes a control or a connection by hand. **Control mode** — the Controls button of the Robot dock; Controls is no longer a place in the top bar — draws the keyboard and a gamepad with their links and lets the real keyboard and a real gamepad (Gamepad API) give them on the robot — as a preview: nothing is stored and no hardware moves. The reference hexapod has seven controls — forward, back, turn left, turn right, stop, and two that nudge one coxa — on W / S / A / D, Space, Z / X and the sticks, and two connections to its gait controller: Wi-Fi (a line of text on UDP port 4210) and the serial link from the vision computer. **Physics** (a switch in control mode, on by default — briefs 47, 78): the robot is put into MuJoCo as it is built, under gravity on the ground, and the servos chase what the keys ask for — it really walks, turns, slips or falls. **The view is the robot's** (brief 139): the outline is hidden in control mode and the dock holds only Controls (the way out), the Physics switch and, while it is on, Grab and Stand up (brief 198) — the line of what the drive is doing and the three numbers (travelled, leaning, servo load) are gone; a robot that falls over says so once, in a toast, with what to do. Nothing of it runs while the switch is off; while on, the server steps the engine (every 20 ms, in a worker thread once `sim-worker` is built) and sends frames, the window only draws them. It stops by itself when the design changes or the window stops asking. |
| Motion flows | A motion can be told as a flow (`set_motion_flow`, `src/core/flow.ts`): what starts it, its actions with the moments they are live, what ends it — each with the code that does it (a controller's file and a piece of its text, checked to be there). **Actions run on lanes** (brief 197): a step names its `lane` — what of the robot does it — and the `joints` it drives; actions on different lanes run at the same time, one lane runs one action at a time (an overlap is refused with both named), 64 steps on 12 lanes at most; a removed joint leaves the steps that named it. A rewritten piece of code is reported (`motion.flow_code`). The hexapod's four gait motions (walk forward / backward, turn left / right) carry a flow of two lanes, its two tripods, each carrying the body and swinging in turn, pointing into `gait.h` and `main.ino`. |
| Motion sequencer | **The motion over time, as the robot's software does it** (brief 197; `features/motion/sequencer`). Under the robot: the transport row (the motion, rename / repeat / new / delete, back to the start, a round Play, the time as large numbers, 1× ½× ¼×, Record pose or Edit this moment, Test) and the sequencer — on the left the start gate (what starts the motion and the keys and sticks linked to it), on the right the end gate (what ends it, or that it repeats), a lane for each part of the robot that acts (its name, how many actions and joints, its colour — six theme tokens, `--lane-1` … `--lane-6`), the actions as rounded blocks from where they start to where they end with their name, the file that does them and the curves of the joints they drive over their span, the poses as diamonds, the motion's end as a dashed line, and one time cursor with its time. Dashed links run from the start gate into each lane's first action and from its last into the end gate, and move while the motion plays; the actions the cursor is in glow and fill as it goes through them; the start's spark and the end's loop turn while it plays. A click on an action (or a gate) opens its code over the robot — its lane, its time, what it does, the lines as they stand now, Open in Code, Show its start —; a double-click shows its start; a press or a drag on the time goes there, drawn to poses and to where actions start and end within 7 px. A motion without a flow says what to ask the agent for. Flow and Timeline, and their switch, are gone: this is both. Looked at in a sandbox, light and dark, playing, the code card open. |
| Motion trace | **The path of every limb, drawn as it moves** (brief 199; `core/motionTrace.ts`, `features/motion/trace`). While a motion is shown in Motion — played, or a moment of it —, the tip of every limb it moves leaves a thin streak of light behind it that dies away toward its tail: the path that foot or hand takes in space. The tips are found from the robot: for each joint the motion moves that carries no other one it moves, the far end of what it carries (not a screw or a wire). Their paths are worked out once per motion (180 moments of a run, on the poses worked out from the one before) and read at every frame; a repeating motion's trail reaches back 92 % of a cycle, so each foot draws its whole loop, a motion that plays once draws all it has played. A ribbon facing the eye, 3 px on the screen at any zoom with a 13 px glow, white-hot inside the colour of the lane that drives its limb (the light theme keeps the colour), a dot of light at its head, drawn over everything. **Trace** in the Motion bar switches it; it is `robotView.trace` — on by default, shared by the windows, remembered, set by agents with `set_ui_state`. Tested: the tips and paths of the test arm, a path read between its samples and round a cycle, the ribbon. Looked at in a sandbox on the hexapod, dark and light, near and far: six trails, Tripod A blue and Tripod B amber, each foot its swing arc and its stance line. |
| Grabbing the robot | **Held with the mouse under physics, by an elastic band** (brief 198; `core/elastic.ts`, `server/sim/SimEngine.ts`, `features/controls/grab`). In control mode with Physics on, **Grab** (on by default) lets a press on any part take hold of the point under the pointer: the window tells the server the part, the point in the part's own frame and where the hand is (the engine's world: the view keeps the robot in the middle and slides the ground, so the hand's place is told in the world's, and a still hand stays put while the robot swings); the engine finds the part's body (its geom is named by the part), and every 2 ms applies at that point a damped spring towards the hand — it holds the robot's weight at 80 mm, never pulls with more than four of its weights — and, while held, a light drag on the robot as a whole. The robot is not "fallen" while held; let go, the band is gone and it falls. Orbiting stops while it is held; a drag beside the robot still turns the view. The band is drawn over everything: a glowing tube that thins as it stretches, sags while slack and goes from blue to amber (its weight) to red, a ring where it holds the robot, a breathing ring at the hand, and beside the hand how hard it pulls ("25 N · 100 % of its weight", with a bar). **Stand up** puts the robot on its feet again. Tested: the engine lifts a block by its top to under the hand, hangs one held by an edge tilted under it and lets it come to rest, drops it when let go, refuses a part it does not have; the band's look. Tried in a sandbox with events sent from the page: the hexapod lifted by its cover, hanging at 31°, the band pulling 25 N, its weight. |
| Motion place | The robot in 3D with its motions under it: pick a motion, **Play** it on the model's own joints (the body is held still), drag the time cursor over the keyframes, change the speed. To make or change one: **Edit this moment** puts the robot in the pose shown, the robot is posed by dragging its parts or with the sliders, and **Record pose** stores it at the time cursor. **Test** plays the motion through the real solids and says where parts collide. While a moment of a motion is shown nothing can be dragged and the sliders wait — the picture is not the robot's pose. Agents show a motion to the person with `play_motion`. |
| Motions | A **motion** is the robot's joints over time (`src/core/motion.ts`): keyframes at times, each saying where some joints stand; a joint moves evenly between the keyframes that mention it. `set_motion` writes a whole motion, `set_keyframe` one keyframe (without values it **records the pose the robot stands in**), `get_motion` reads it back or gives the pose at a time, `pose_from_motion` puts the robot there. The design rules report a keyframe outside a joint's travel (`motion.limit`), a joint asked to turn **faster than its servo can** (`motion.too_fast`, from the servo's speed in the catalog) and a repeating motion that does not end where it starts (`motion.loop_jump`). `check_motion` plays the motion **through the real solids** with all joints moving together and reports where parts collide. **Inverse kinematics** (`src/core/ik.ts`) finds the joint values that bring a point of a limb to a target, numerically, on any chain of joints. The reference hexapod carries **"Walk forward"**: one cycle of the firmware's tripod gait, every foot position solved on the model; no servo is asked for more than its speed and nothing touches while it walks. |
| Physics | The robot is written as a MuJoCo model and **stood up under gravity** (`simulate_stand`): does it stay up, how far it sinks and tips, and the torque every driven joint needs against the stall torque of its servo. Diagnostics runs it after each change and reports `physics.falls` and `physics.overload`. `export_mjcf` writes the model for other simulators. The reference hexapod stands with its femur servos at 11 % of stall. **A motion can be run in the engine** (`simulate_motion`): the servos follow the motion's keyframes and the answer says how far the body went, how much it turned and leaned, the peak servo load and whether it fell — the hexapod's walk moves it 492 mm in 4 s (five cycles of 2 × 50 mm), backward the same, a turn 116°, leaning under 1°, servos at 44 % at most (asserted in the sample's test). The same drive is what Controls shows live with Physics on. |
| Reference robot | **Hexapod H1** (section 6c) opens on a first run, and from the project menu (Open sample · Hexapod H1) or `open_sample` — as a copy of its package `samples/hexapod` (brief 92), read like any project; the menu lists whatever packages that folder holds: 457 parts (23 of them wires, 2 covers), 18 joints, wired — in the schematic and in 3D — with firmware, its carrier board routed and rule-clean, a walk as a motion, a cover over its electronics that no leg can reach, a schematic as an agent should draw one (brief 114): every board and module carries a picture — the ESP32-DevKitC-32UE, the Pi Zero 2 W, the IMU, both servo drivers, the 5 V regulator, the screw terminal, both UBECs, the flex antenna, and the carrier board drawn from its own placements (illustrations made for the project, no photograph or logo, `src/core/samples/hexapod/pictures/`) — and its "Control & vision" page is placed and wired by hand: the Pi beside the ESP32 with its UART pin level with the ESP32's, the IMU under it, IMU_INT down a lane on the left, ESP→Pi under the Pi so the UART pair crosses once (the hop); no interference, every joint free over its declared travel, design rules clean. |
| Covers | The reference hexapod wears a **top cover** (brief 83, `src/core/samples/hexapod/covers.ts`): a low canopy over the electronics — a 2 mm printed shell (PETG, printed roof-down, no supports) in the outline of a shield, narrow over the camera and widest beside the middle legs (218 × 132 mm), with a bevelled edge, a rim of 4 mm, hexagonal vents over the two computers and an orange line inlaid in a groove of the roof (a made part of its own). It stands on four M3 × 35 male–female standoffs whose studs go through the controller board into the board's own standoffs — they took the place of the four screws that held the board — and four screws hold it from above; its roof is 35 mm above the board, 210.6 mm above the ground. Both parts are in the **Covers** group, so that group's eye shows, fades or hides them. **It limits nothing** (brief 25): no interference, every joint free over its travel, the servo leads turn in under its rim and stay clear standing and walking, and a test puts all six legs at once into eighteen poses — femurs half and fully raised, hips at both ends and in the middle, lower legs folded each way — in which nothing may touch it. The camera looks out under its nose: the edge is 66° above the camera's axis, outside its field of view (worked out from the model's numbers, not tested). The catalogue gained male–female standoffs (M3 × 10 … 40) for it, and `create_solid_part` takes a `group`, a `color` and a manufacturing `note`, so an agent can make a cover as the sample does — the owner's open project got its cover that way, through MCP. |
| Manufacturing drawings | **A made part has a drawing a workshop can work from** (brief 86, first version; `src/core/drawing`, `src/server/solids/DrawingService.ts`). How exact a part has to be is data on its `manufacturing`: a **general tolerance** (an ISO 2768-1 class: f, m, c, v), **tolerances on single holes and shafts** — found by what they are (kind, diameter, and a point on the axis to mean one of several), never by an index, each an **ISO 286 class** ("H7", "g6": letters d–h, js, k, m, n, p in grades 5–13, worked out to limits by the standard's rules) or explicit limits, with roughness and a note — a general roughness (Ra), a finish in words and a revision. They survive an edit of the part (`module.define` keeps them). The drawing itself is derived, like a mesh, and stored nowhere: the kernel projects the views with hidden lines told apart (OCCT hidden-line removal) and measures every cylindrical face (how long, how far round, whether a hole is blind); the pure core lays out **one A3 sheet** at the largest standard scale that fits — the main view (looking along the axis most holes run along, else along the thinnest side), the plan and side views in **first-angle or third-angle** arrangement (a setting of the project, first-angle by default), a **section A–A** through the hole that matters most with its cut faces hatched, an isometric view, centre lines, the **overall dimensions**, every **hole and round boss tagged and tabled** (diameter, through or how deep, how many, its fit with the limits that follow, its place from a marked corner of its view), notes, and a **title block** (title, drawing number, revision, material, process, general tolerance, surface, mass, how many the robot has, project, scale, projection symbol, date). It is written as **SVG, PDF and DXF**; a sheet part's **flat outline** — the section half-way through its thickness, lines and arcs as such — as DXF for a laser, with a warning when the part is more than its outline. Agents: `set_tolerances`, `get_drawing` (the drawing as data: sizes with what the general class allows, holes with fits, limits and places, warnings), `export_drawing` (one part or every made part of the robot), `export_part` format "dxf", `tolerance` on `create_solid_part`, `projection` on `set_project_info`, and a paragraph in the server's instructions. Checks: a made part without a general tolerance (`drawing.no_tolerance`), and a tolerance that finds nothing on the solid (`drawing.unmatched`, on the real solid after every change). In the window: the part card's "How it is made" chooses the general class, lists the tolerances of its own and opens **Drawing** — the sheet in the ink and paper of the theme, the projection switch, and PDF / SVG / DXF to save. The reference hexapod's eleven made parts carry tolerances (ISO 2768-c for the prints; screw holes H12 / H13 as ISO 273 has them; bearing seats −0.05 / −0.15 for a press fit) and each has a sheet without a warning (asserted). |
| Analysis | Bill of materials with mass, split into buy and make. |
| Build: the five steps | **Everything it takes to build the robot, in the order it is done** (briefs 94–99, 174; `src/core/build`, `src/server/build`, `features/build`; the first mock-up was `docs/build-mockup.html`). The last place of the top bar. Read from the design, nothing typed in, as five steps: **1 Buy** — the bought parts by the five standard groups with maker, standard and where each goes, and the wire as a cut list (pieces, lengths, metres); printed from the window, or written as a PDF (A4, a box to tick on every line, page numbers) and a CSV with every designator. **2 Make** — the made parts by shop and material (row "Shops and process rules"). **3 Circuit boards** — every board through order, assemble, test, program (row "Circuit boards in Build"). **4 Assemble** — the written steps and the kits (row "Assembly steps"). **5 Apps & tools** — the apps made for the robot by where they run (row "Apps by platform"). On the left the steps on a rail, each with its state and a sentence (`stepStatus`), the open one unfolded onto what is in it; on the right its sheet. **The build folder**: `<robot>-build/` with `1-buy/`, `2-make/<shop>/` and `bench-work.txt`, `3-boards/<board>/` (`fabrication/` with the zip, `gerbers/` and `stackup.json`; `assembly/` with the parts list and positions; `test/bring-up.txt`; `program/<id>-<board>/` with the sketch in a folder named after it, its pin map, `compiled/` when it was compiled from its current code in this session, and `HOW-TO.txt`; the KiCad board) and `3-boards/bought-boards/` for controllers on no board, `4-assemble/assembly.txt`, `5-apps/<app>/`, a `README.txt` in the order of the steps and `build.json`. "Export all" or one step at a time; the window chooses the folder with the desktop's dialog (the app's exports folder until then). It never writes into a folder that holds files it did not write, and on a new export removes only what its manifest says it wrote — a folder written before the five steps is cleaned up under its new step. "Files" shows that folder as a tree, as planned and, once written, as written with sizes. Agents: `get_build_plan` (the five steps with everything in them), `export_build` (`steps`: buy, make, boards, assemble, apps; `folder`). The reference hexapod: 70 files in about 32 s in a sandbox with two example apps added — 2 for the list, 32 for the made parts, 29 for its board and both computers, the assembly guide, the apps. Looked at in an isolated web sandbox on the hexapod, both themes, 1280 and 1500 px wide. |
| The Make sheet | **What to do next, a part a row, the details on a click** (brief 203; `features/build/make/` — `makeProgress` (pure, tested), `MakeNext`, `ShopSection`, `PartRow`, `PartSpec`, `ExportMenu`, `BenchSection`, `ops`, `make.css` — and `features/build/workshop/{MachineBar,SliceBar,MachineArt}`). **Next step**: `makeProgress` reads the parts, what they leave unsaid, each shop's machine and its fits, the printed parts against the printer and its slicer, and when the make files were written, and says the path — Described, Machines, Sliced (when there are printed parts), Files — each done, now or to come; the first not done is now, with its action: show what is unsaid, open the workshop on adding the kind of machine a shop lacks (or on the machine a part is too large for, or its Slicer tab to install the slicer), slice the parts left, write the files; all done, it leads to the folder. **A shop**: a drawing of its machine (`MachineArt`), its name and what it works from, pieces and parts; the workshop card (`MachineBar` — picture, Made on, a chip for fits and one per material's calibration, a line per problem — and `SliceBar` — the slicer and profiles, a meter of how many are sliced, time and filament, Slice all); then the parts by material (a swatch, pieces, mass, "Every part: 0.2 mm layers") as rows. **A row** (`PartRow`): picture, name × count, designators and size, the route as icon chips with arrows (a circuit board's substrate: "Board house"), mass each, one mark, Export ▾, chevron; one row of a shop open at a time. **Opened** (`PartSpec`): How it is made (stock, each step with its icon, what it works on, the print's numbers, its note, the designer's words), Specification (material, size, mass each and for all, ISO 2768 class in words, threads, fits, designators), On the machine / printer (whether it fits, its slice with Slice / Slice again, Show the G-code, Send; Show in the robot, Its drawing — the drawing dialog). **Export ▾** (`ExportMenu`, the app's menu): STL, STEP, DXF, Drawing · PDF, each with what it is for and its extension, and G-code once sliced. **Slicing** is one shared state (`sliceParts`, `useSlicing`): Slice all from the card, the next step or a row shows "Slicing <part>…" everywhere. **Bench**: the tools as chips, then each kind of work with its icon and a line of what it is, a part a line with its picture, what it is done on and its tool. Old styles that nothing used any more were removed (`.bd-way`, `.bd-op`, `.bd-file`, `.bd-unsaid`, `.wk-bar`, `.wk-slice-bar` …). Looked at in an offscreen Electron window on the hexapod in a sandbox, light and dark, 1500 and 1180 px: no printer (the card asks to add one), a printer added over MCP (the two plates too large, the card says so), every printed part sliced by the real PrusaSlicer (8 of 10, the plates refused), a row opened, the Export menu, the bench. |
| Part pictures | **A small picture of every part in a list** (brief 203; `three/partPictures.ts`, `ui/PartThumb.tsx`, `three/solidMesh.ts` `solidOf`). The project's own picture of a part comes first — the image of a part's schematic avatar, or a board's for the board module it makes —, then a standard component's drawn picture (`standardPictureUrl`), else the part drawn in 3D: one offscreen WebGL renderer (one context for all), a room environment so metal does not read black, ACES tone mapping as the 3D views, the part from the front-right and a little above framed to its box, its edges, on a clear ground — the kernel's exact solid where the module has one (fetched once, the same cache as the 3D views), else its simple shapes. One picture a task, kept for the session by module and solid hash as a 128 px PNG; a tile shimmers while its picture is drawn, and shows the part's category icon where none can be. Used in Buy (34 px), Make (46 px) and the bench (30 px). |
| Shops and process rules | **The making is told by the machine a part comes off, and each machine has its rules** (brief 174; `core/shops.ts`, `core/processGuides.ts`, `core/processChecks.ts`, `core/build/make.ts`, `features/build/{MakeSheet,ShopRules}`). A made part's **shop** follows from its process and, for a machined part, the first step of its route: 3D printing, laser cutting, CNC milling, CNC turning, CNC machining (not said yet which), sheet metal, other, and the circuit-board substrate (ordered with its board). The Make sheet has a section per shop, its parts by material, each with its route step by step, its specification and its files (STL / STEP / DXF / PDF by shop) — as the row "The Make sheet" tells. **After the machines**: every step after the shaping one, across all parts, by kind of work — drilled, reamed, bored, tapped, countersunk, pressed in, bent, deburred, finished — with the tool it takes where the design says enough to name it ("M3 tap · tap drill Ø2.5", "reamer Ø8 H7", "drill Ø3.4") and the tools listed once; written to `2-make/bench-work.txt`. **What the parts leave unsaid** (the `make.*` and `drawing.*` issues) is a block at the top, each line leading to its part, and keeps the step amber. **The rules of each shop** (`processGuide`): 9 for 3D printing (no small threads in the plastic — a heat-set insert, a nut in a pocket or a screw through into a nut —, the face on the bed, overhangs to 45° and bridges to 10 mm, walls from 0.8 mm, holes print small, class c, the first layer, the bed's size, a material for the place), 7 for laser cutting (one outline and one thickness, a kerf of about 0.2 mm, no hole smaller than the sheet, screws into nuts, round inside corners, never a fit on the thickness, no PVC), 9 for milling (corner radius a third of the depth, pockets to four widths, walls, drill sizes, tapped threads to three diameters with room at the bottom, class m, setups, stock, edges), 7 for turning (round about one axis, four diameters unsupported, shoulders, seats, ring grooves, thread run-out, bar), 7 for sheet metal (one thickness, bend radius, holes away from bends, flanges, relief, threads in thin sheet, the flat pattern is the workshop's), each with its sources; the table of heat-set insert holes M2 … M8 (CNC Kitchen's; `insertHole`). Shown folded under each shop, and given to agents by **`get_process_guide`** (one shop, or all of them in a line each) and a section of the server's instructions. **Checks** (`processIssues`, run with the design rules, so an agent's change is answered with them): `make.print_thread` — a thread below M6 on a hole of a printed part that no insert step names, with the insert's hole; `make.fit_step` — a fit of grade 8 or finer on a printed, laser-cut or sheet-metal part that no ream / bore / drill / mill / turn step makes; `make.print_tolerance` — class f on a print; `make.laser_hole` — a named hole smaller than the sheet that no drill step makes. The reference hexapod has none of them (asserted). Tested: shops (a turned part from a milled one), bench lines and tools, each check and what clears it, the guides' form. |
| Circuit boards in Build | **Every board, in the order it happens: ordered, assembled, tested, programmed** (brief 174; `core/build/boards.ts`, `core/build/status.ts` `boardPhases`, `features/build/{BoardsSheet,ControllerCard}`). Step 3 lists every board of the robot (brief 14: the build wrote only the first before) as a card — name, id, size, layers, parts — with four phases on the app's tabs, each with its state: **Order** — size and layers (from the board's real stack), parts, open connections, places breaking the rules (the board's own issues), and the files for the board house: the zipped Gerbers and drill file, the layers one by one, the stack-up, the KiCad board; **Assemble** — what is soldered on, by how it is mounted (surface-mount when every pad is a land, through-hole, or a bought module on its headers) and side, with its designators, in the order it is soldered, and the parts list and positions; **Test** — a bring-up checklist worked out from the board (look it over; its supplies must not be joined to ground or each other; power it with the modules off and measure each rail at its test point; seat the modules and measure again; program its controllers) and its rails with the test points on each — a rail without one is said, and makes the phase amber; **Program** — each controller that sits on the board with how its program gets onto it and the guided Program flow (as before: built in, copied, or the maker's tool). Controllers that sit on no board of the robot are "Bought boards", only programmed. The step is ready when every board is ready to order and every controller is programmed or has its files; the test phase colours its own tab, not the step. Written per board into `3-boards/<board>/`, with `test/bring-up.txt`. The reference hexapod: one board, eight kinds of part soldered on (two through-hole, six modules), four test pads on GND, VBAT, +5V and +3V3, both computers on it (asserted). The checklist says what to measure, not what was measured: no board has been built. |
| Assembly steps | **How the robot goes together: the order the design gives, and the steps its designer writes** (brief 174; `core/build/assembly.ts`, `core/commands/assemblySteps.ts`, `features/build/AssembleSheet.tsx`, `mechanical/assembly-steps.json`). **The outline** is derived: every sub-assembly before the one it goes into (children first), sub-assemblies built alike — the same parts, the same children — told as one stage with how many there are in all (the hexapod's six legs, and the coxa, femur and tibia inside each), each stage with its kit (parts by standard group, then "held by": its fasteners), what it takes that was built before, its pieces and joints; the last stage joins everything; wires are laid last, by the cut list of step 1. **The steps** are project data (`Project.assemblySteps`): written whole by `assembly.steps.set` — a title that is an instruction, a text, the sub-assembly worked on, the parts fitted (a part in one step only; refused otherwise) and tools — one Undo step, null takes them away; a step forgets a part or a sub-assembly that goes. The sheet shows the steps as a numbered line with their texts, tools and parts as chips (a click shows the parts in the robot), the tools in all, the parts no step fits yet (fasteners and wires not counted), then the kits; without steps it says nobody has written them and shows the kits, and the step is amber. Written to `4-assemble/assembly.txt`. Agents: **`set_assembly_steps`**, `get_build_plan` → assemble (steps, outline, `notFitted`), and a section of the instructions on how to think an assembly through. **The reference hexapod carries twelve steps** (`samples/hexapod/assemblySteps.ts`), written from how its model is built — bearings and nuts pressed in first, every servo centred before its horn, the coxa servos into the top plate, the frame closed, brackets, femur servos, femurs, tibias, the tested board and the camera, the wires, the cover, first power on a stand — every part that is not a fastener or a wire in exactly one of them (asserted). Nobody has built it by them. |
| Apps by platform | **The apps of a robot are listed under where they run, and a button says when it builds or deploys** (brief 174, on brief 133's extensions; `core/extensions.ts` `PLATFORM_INFO` / `appGroups`, `core/commands/extensions.ts`, `features/build/{AppsSheet,ToolCard}`). An extension has a `platform` — desktop (this computer, the default and not written), server (a site or a service), mobile (a phone or a tablet) — and a button a `role`, build or deploy (not on a button that opens a page). Step 5 shows a section per platform that has an app, the left panel the same as a hierarchy (platform, then its apps); a build button wears a hammer, a deploy button a rocket. A build or a deploy is a script of the app that runs on this computer after the person's yes, like any button. The build folder takes the apps' files (`5-apps/<id>/`). Agents: `set_extension` `platform` and a button's `role`; `list_extensions` and `get_build_plan` → apps give both. Tried in a sandbox with a server app and a phone app added over MCP beside the hexapod's remote. |
| Workshop: machines and calibration | **The machines the person has, whether each part fits its machine, and how a printer's sizes really come out** (brief 174, second step; `core/workshop.ts`, `core/gauge.ts`, `core/build/machines.ts`, `src/server/workshop`, `mcp/workshopTools.ts`, `features/build/workshop`). **A machine** is a printer, a laser cutter, a milling machine or a lathe: a name, its maker and model, what it holds in mm (a printer's build volume; a laser's bed and the thickest sheet it cuts; a mill's travel; a lathe's swing and length between centres), a printer's nozzle or a laser's kerf, the materials it is set up for, a note. The workshop belongs to **this computer** and serves every project: it is kept in `workshop.json` of the data folder, never in a project. **Which machine**: a shop's parts are made on the machine chosen for it, else the first of the workshop that serves the shop (3D printing → a printer; laser cutting and sheet metal → a laser; milling → a mill; turning → a lathe). **Does it fit** (`fitOf`): a part's box, turned by quarter turns, against what the machine holds — on a printer lying on its largest face (yes), only standing on a smaller one ("upright", said with the sizes), or no way round (no); on a laser the bed and the thickest sheet; on a lathe the swing and the length. A part that fits no way keeps the Make step amber ("1 too large"); it is told with the build — the Make sheet, `get_build_plan` → make → machines, `get_workshop` — and is not an issue of the design, which is the same on every computer. **Calibration** (a printer, per material): holes and outside sizes as drawn and as measured, `source` "estimated" or "measured", when it was entered; a size between two measured ones is interpolated (`asMade`), and the whole comes to two numbers for the slicer — how much to open holes, how far to move outside walls (`compensation`: the mean over the measured sizes) — and a sentence ("holes come out 0.16 mm small, outsides 0.05 mm large (measured)"). A measurement takes the place of an estimate for its material; a material that is calibrated is one the printer is set up for. **The gauge** (`core/gauge.ts`): a 78 × 30 × 4 mm plate with holes Ø2, 3, 4, 5, 6, 8, 10 through it — the smallest at a cut-off corner —, pegs Ø4, 6, 8, 10 standing 6 mm on it and its own 30 mm width; made by the CAD kernel from its feature list and written as a binary STL (a test measures its triangles: 78 × 30 × 10 mm, lying on the bed). **In the window**: Build → the Workshop row above the build folder opens the dialog (machines as picture tiles, the four kinds to add as picture cards, a head with the machine's picture and marks — brief 203 —, the form, a printer's Calibration tab with the gauge to scale, how to print and measure it, "Save the gauge (STL)", a field for each size and what the slicer is told); Make shows each shop's machine under its head (section 5b). **Agents**: `get_workshop` (machines, which a shop is made on, the open robot's parts against them, the gauge), `set_machine`, `remove_machine`, `choose_machine`, `set_machine_calibration` ("estimated": the agent's own first calibration, with what it rests on; "measured": what the person read), `remove_machine_calibration`, `export_calibration_gauge`, and a section of the server's instructions: ask what the person has, look the numbers up, estimate first, never invent a measurement, never bake a printer's compensation into a model. Tested: machines and what they refuse, fits of every kind, the calibration's arithmetic, the gauge's layout and its STL, the workshop across restarts, the make step, the MCP tools end to end. Tried in an isolated web sandbox on the hexapod, both themes: a printer added over MCP with an estimated calibration, the hexapod's two plates (242 × 212 × 4 mm) found to fit a 250 × 210 mm bed only upright, TPU found not set up, the estimate replaced by sizes typed into the form ("Measured"), a laser added from the form. |
| Print settings | **A printed part says how it is printed, as numbers** (brief 183; `core/printing.ts`, `Manufacturing.print`, `core/making.ts`, `core/commands/modules.ts`). `print` holds the face that lies on the bed — `down`, the direction of the part's own frame that points down: "-z" as modelled, "+z" upside down, "-x", "+x", "-y", "+y" —, the layer height, walls, infill (0–1) and its pattern, supports (none, from the bed, everywhere) and a brim. Only a printed part has them; they are validated whole, laid over the ones the part has when given one by one (null clears one), kept through an edit of the part's shape while it is still printed, and dropped when it is made another way. **A printed part that does not say its face is reported** (`make.print_face`): it is what no slicer profile can know. **Said, it holds the part**: `fitOf` takes the face, so a part fits its printer as it is printed or it does not — the hexapod's plates (242 × 212 × 4 mm, flat) no longer "fit only upright" on a 250 × 210 mm bed: they do not fit. The make plan carries the settings (`MakeItem.print`, a print step's `facts`), says the ones every part of a group shares once ("Every part: 0.2 mm layers"), and the drawing's route block and the build folder's README write them with the print step (`stepNote`, `stepLine`). **The reference hexapod's ten printed parts say theirs**, each face chosen from the part's real geometry (the coxa bracket and the tibia on their sides with supports, so the layers run along what carries load; the foot on its flat top; the cover upside down) — what their print steps said in words before, some of it wrongly (a "web on the bed" that no face of the bracket is). Agents: `set_making` `print`, and a section of the server's instructions. Tested: the settings and what they refuse, the turn of each face (the named face down, a right-handed copy), an STL laid on the bed, the fit by face, the command, the checks, the MCP tool. Nobody has printed a part in these orientations. |
| Slicing with PrusaSlicer | **The studio runs PrusaSlicer; it does not slice by itself, and neither does an agent** (briefs 174, 183; `core/slicing.ts`, `core/build/machines.ts` `slicePlan`, `src/server/slicer`, `mcp/slicerTools.ts`, `features/build/workshop/{SlicerForm,SliceBar}`). **The slicer**: found by `ROBOT_STUDIO_PRUSASLICER`, as the app's own copy in the data folder's tools, or where its installer puts it; **Install** — in the Workshop's Slicer tab, or `install_slicer` after the person's approval — downloads the pinned release to disk as it arrives and unpacks it only when its size and SHA-256 match, as a background job with its progress. **A printer's profiles** (`Machine.slicer`, kept in the workshop): the maker's bundle, the printer model and nozzle variant, the printer profile, the print profile every part starts from, and a filament profile for each material — all names of PrusaSlicer's own profiles. They are chosen from PrusaSlicer's answers (`vendors`, `profiles`: the printer profiles with the bed each states, the print profiles, the filament profiles that go with them, and a suggested one for each material — the maker-neutral "Generic PETG …" first), and kept only when every name exists (`checked`). **A slice** (`slice`, a job `slice:<part>`, stoppable): the exact solid from the CAD kernel as an STL, **turned onto the bed by the studio** as the part's `print.down` says (`stlOnBed`), then PrusaSlicer with the three profiles and, as options over them, the part's own layers, walls, infill, pattern, supports and brim, and the printer's calibration for the part's material as **XY size compensation** — PrusaSlicer has one number for holes and outsides, so with both measured it is the number that leaves the same error on each, and the rest is said ("holes still come out about 0.06 mm small") in the Slicer tab, in Make and by `get_workshop`. The G-code goes into the exports folder (or a folder given); the answer is the print time, the filament in grams and metres (read from the file), the options used and what PrusaSlicer warned of. What it refuses is said as it says it — a part outside the print volume as that. A result names what it was made of (`slicePlan().key`: the solid, the face, the options, the profiles), so a change of the part or of the printer's setup marks it out of date. **In the window**: the Slicer tab of a printer; in Make the slice bar under the printer and SLICE on each printed part (section 5b). **Agents**: `get_slicer`, `install_slicer`, `list_slicer_profiles` (vendors → models by name → profiles, filtered), `set_machine` `slicer`, `slice_part`. Tested with the real PrusaSlicer 2.9.7 where `ROBOT_STUDIO_PRUSASLICER` names it (`SlicerService.test.ts`, `mcp.e2e.test.ts`: profiles read and checked, a bar sliced flat and on its end with the heights that follow, its settings and compensation in the file, a part too large refused, a slice out of date after a setting changes), and without it (what the service says then). Tried in an isolated sandbox on the hexapod over MCP and in the window: an MK4S's profiles chosen, all ten printed parts sliced — eight in 2–4 s each, 1 d 10 h of printing and 0.67 kg of filament for every piece of them; the two plates refused, as they do not fit that bed. **Any printer** (brief 185; `flatPreset`, `genericConfig` in `core/slicing.ts`, `PrusaSlicer.slice`): a printer that names no profiles of its maker is sliced for all the same, with a **generic profile** the studio writes as a flat PrusaSlicer configuration — the bed, height and nozzle the Workshop has for it, the G-code dialect of its firmware (`Machine.firmware`: Marlin when not said, Klipper, RepRapFirmware), layers half the nozzle high, its own `start_gcode` / `end_gcode` when it has them (else PrusaSlicer homes and heats, and heaters and motors are switched off at the end), and the filament template PrusaSlicer itself ships for the part's material (`Templates.ini`, read with everything a template inherits; "Generic PETG" first) — in an empty data folder of the studio's own, so the person's own PrusaSlicer settings are never read. Nothing is chosen and nobody is asked: the result carries `generic`, the slice bar and the part's line say so, and a material PrusaSlicer has no template for is refused by name, not guessed. Agents: `set_machine` `firmware`, `start_gcode`, `end_gcode`; `get_slicer` says of each printer what it is sliced with. Tested with the real PrusaSlicer: a bar sliced for a printer with no profiles (its bed, Marlin dialect, PETG at 240 °C and the part's own walls in the file), again as Klipper with its own start macro, and a material without a template refused. **Its maker's profiles, by themselves** (`matchModel`, `SlicerService.match` / `matchAll`): a printer that names none gets them from the studio where they are found — the model of PrusaSlicer whose name the machine's maker-and-model (or name) holds, the longest such, in the variant of its nozzle; accepted only when the bed its printer profile states is the machine's or up to 15 mm less, and the height likewise (an Ender-3 V2's profile prints on 210 of its 220 mm); then the print profile that starts "0.20" and, for each material of the machine, the filament profile most likely meant. They are kept with the printer marked `auto` — the Slicer tab says they were found by the studio — as soon as the slicer is known, when a printer is added, and before a slice; a material they do not name yet is given its filament profile the same way; what a person or an agent chose is never replaced, and a printer is tried once as it is. Tested with the real PrusaSlicer: "Original Prusa MK4S" with that printer's bed gets its profiles and is sliced with them, the same name with a 300 mm bed stays generic, and an Ender-3 V2 is matched to its profile's 210 × 220 mm. |
| Slicing with OrcaSlicer | **A second slicer for the printers PrusaSlicer does not know** (brief 185, its fourth step; `core/orcaProfiles.ts`, `core/slicing.ts`, `src/server/slicer/{OrcaSlicer,program}.ts`, `features/build/workshop/SlicerForm.tsx`). **Which slicer**: a printer's profiles name it (`Machine.slicer.core`, absent = PrusaSlicer, so every saved workshop reads as before); a printer without profiles is PrusaSlicer's, with the generic profile. The studio's own search for a printer's profiles (brief 185) asks PrusaSlicer first, then OrcaSlicer — "Bambu Lab P1S" with a 256 mm bed gets `BBL / Bambu Lab P1S / 0.4`, "Bambu Lab P1S 0.4 nozzle", "0.20mm Standard @BBL X1C" and a filament profile for each of its materials, marked as the studio's own choice; a slicer installed later is asked again. **Profiles** are read from OrcaSlicer's own files: the makers with their printer models and nozzles (71 makers with 455 printer models in 2.5.1), a model's printer profiles with the bed each inherits, the print profiles that name that printer, and the filament profiles that name it — the maker's own first, then the filament library's for any printer. **A slice**: the exact solid, turned onto the bed by the studio as before; three presets of our own in a data folder of our own that inherit the chosen system presets; the part's layers, walls, infill, pattern, supports and brim as OrcaSlicer's settings (`layer_height`, `wall_loops`, `sparse_infill_density` / `_pattern`, `enable_support`, `support_on_build_plate_only`, `brim_type` / `brim_width`), and the printer's calibration as **two numbers** — `xy_hole_compensation` and `xy_contour_compensation`, each half of what a diameter or a width is off — so holes and outsides both come out as measured. The bed plate is named: the printer profile's own, else Textured PEI, else the next the filament is printed on; the slice says which (`plate`), and the Make sheet shows it. A part that only fits turned about the vertical is tried once more turned; one that does not fit is refused as that. One OrcaSlicer runs at a time. **In the window**: the Slicer tab's switch, its install card for either slicer, the slice bar and a part's line naming the slicer. **Agents**: `get_slicer` (both slicers, each printer's `slicer.core`), `install_slicer` `core`, `list_slicer_profiles` `core` (a `query` looks in every installed slicer), `set_machine` `slicer.core`, `slice_part` (the answer names the slicer and the plate), `get_workshop` (a calibration as each slicer takes it), and the server's instructions. Tested with the real OrcaSlicer 2.5.1 where `ROBOT_STUDIO_ORCASLICER` names it (`SlicerService.test.ts`: its makers and a P1S's profiles read, a Bambu Lab printer's profiles found by the studio, a bar sliced with its settings and both compensations in the file, the plate named, the temporary presets gone, a part too large refused, a Creality printer sliced with the time read from the end), without it (what the service says then), and the reader against a vendor file written in the test with every kind of value (`orcaProfiles.test.ts`). Tried in a sandbox over MCP and in the window: two printers named as Bambu Lab's found their profiles by themselves, and all ten printed parts of the hexapod were sliced for one — 1 d 16 h and 786 g for one piece of each. |
| Bed plate | **The plate on a printer is said once, and sliced for** (brief 185, its fifth step; `core/slicing.ts` `BED_PLATES`, `core/workshop.ts` `Machine.plate`, `core/build/machines.ts` `slicePlan`, `server/slicer/OrcaSlicer.ts`). A printer of the workshop may say which bed plate is on it: one of the six OrcaSlicer names — Textured PEI Plate, High Temp Plate, Cool Plate, Engineering Plate, Textured Cool Plate, Supertack Plate (each accepted by the real program on its command line; any other name it refuses) —, each with a few words that tell it apart. Said, OrcaSlicer slices every part of that printer for that plate and no other: the bed is heated as the filament profile says for it, and a filament that is not printed on it is refused with what to do — put another plate on and say so, or choose another filament profile — instead of being sliced for a plate that is not there. Not said, the studio chooses as before (the printer profile's own, else the first the filament is printed on). The plate is part of what a slice is made of, so a changed plate marks a slice out of date; every slice says its plate and its material, and whose choice the plate was. PrusaSlicer knows no plates: there the setting changes nothing. **In the window**: one select in the Slicer tab of a printer whose profiles are OrcaSlicer's, saved at once, with the line of what follows. **Agents**: `set_machine` `plate` (null clears it), `get_workshop`, `get_slicer` and `slice_part` (plate, plateNote), and the server's instructions: say a plate only when the person told it. Tested with the real OrcaSlicer 2.5.1: PETG for a printer said to carry the Cool Plate refused by name, sliced for the High Temp Plate with that plate in the file, the earlier slice out of date, and back to the studio's choice when the plate is cleared. Tried in a sandbox: set over MCP, shown in the Slicer tab, a part sliced for it. No file sliced so has been printed. |
| Hand-over to the printer | **A sliced file reaches the printer by the printer's link** (brief 183; `core/printerLink.ts`, `src/server/printer`, `features/build/workshop/LinkFields.tsx`). A printer of the workshop says how files reach it (`Machine.link`): **a folder** — an SD card, a USB stick, a folder it watches — or its own web interface **on the local network**: PrusaLink, OctoPrint, or Klipper's Moonraker; an address that is not local (a private IPv4 range, a name without a dot, `.local`, `.lan` …) is refused, and so is one that holds a user name or a password. Sending (`PrinterService.send`, a job) takes only **the slice of the part as it is now, made for that printer**: copied into the folder, or uploaded — PrusaLink `PUT /api/v1/files/<storage>/<name>` onto the first storage that can be written, OctoPrint `POST /api/files/local`, Moonraker `POST /server/files/upload` — and, where the kind can, told to start the print. The API key PrusaLink and OctoPrint ask for is entered by the person in the Workshop, kept in `printer-keys.json` of the data folder apart from the workshop, and never sent to a window or an agent (they are told only that one is kept). From the window, Send and "Send and print" are the person's own clicks; an agent's `send_to_printer` waits for the person's approval **every time** (a new kind of approval, "print", that cannot be remembered), which says what is sent where and whether the print starts. Tested against a stand-in printer on this computer that answers as the three interfaces are documented to (`PrinterService.test.ts`: the requests, their headers and bodies, the storage chosen, a wrong key, a printer that does not answer, a slice out of date) and tried in a sandbox: an agent's send refused while no window was open to ask in, then allowed in the window and copied into a folder. **Never tried against a real printer.** **Printers found by themselves** (`core/discovery.ts`, `server/printer/discover.ts`): "Look for printers on this network" in the link's form, and `find_printers` for agents, ask by multicast DNS who offers `_prusalink._tcp`, `_octoprint._tcp` or `_moonraker._tcp` — on every network this computer is on, for an answer to this sender alone — and list within a few seconds each one that answers: the kind of interface, the name it gives itself, the address (its own, never one outside the local network) and what it says of its version; a click, or `set_machine` `link`, takes it. The question and the reading of answers are tested byte by byte (names shortened by pointers, answers in several messages, a message cut short); asked on this network in a sandbox, nothing announced itself, so **no real printer has been found by it yet**. **PrusaLink found, Bambu Lab linked** (brief 185, its third step; `server/printer/wire.ts`): the search asks for `_prusalink._tcp` too, which Prusa's own firmware announces (a PrusaLink that also answers as OctoPrint is one printer), and listens eight seconds on ports 2021 and 1990 for the SSDP notice a Bambu Lab printer sends about every five — its name, address, serial number, model, and whether it is in LAN or cloud mode. A link of kind **Bambu Lab (LAN)** holds its address and serial number (a found one fills both); its key is the access code its screen shows, entered by the person. **Send** puts the G-code onto its card by FTP over implicit TLS (port 990, user `bblp`; TLS 1.2; the data connection resumes the session of the sign-in; what the printer says of the file is read before its data connection is waited for; when the protected data connection hangs, as reported of the A1, a plain one is tried once, the sign-in still protected). **Send and print** wraps the G-code as `Metadata/plate_1.gcode` of `<name>.gcode.3mf` and publishes `project_file` to `device/<serial>/request` on its broker (MQTT over TLS, port 8883) — it needs the serial number, and says so. The broker does not answer whether it obeyed: the result carries a `note` — in the window's toast and in the tool's answer — that newer firmware prints from the network only in LAN Only Mode with Developer Mode on, and that the file is on its card either way; the link's hint in the Workshop says the same before anything is sent. Tested against stand-ins (`wire.test.ts`, `discovery.test.ts`): the FTP conversation, a code and a file refused, the plain-data fallback, the MQTT packets, both again over TLS with a self-signed certificate and a server that turns away a data connection which does not resume the session, the hand-over through `PrinterService` with and without a start, PrusaLink's answers and a Bambu Lab notice read. **No Bambu Lab printer and no PrusaLink has been spoken to.** |
| Add-ons | **What is one maker's alone is not in the app: it is installed when it is needed** (brief 200; `addons/`, `core/addons.ts`, `core/printerLink.ts`, `src/server/addons`, `mcp/addonTools.ts`, `features/addons`, `features/build/workshop/LinkFields.tsx`; the standard is `addons/README.md`). **An add-on** is a folder with a manifest (`addon.json`: id, name, version, the host contract it is written for, its main module, every file with its size and SHA-256, and `provides`) and code as plain `.mjs` on Node's own modules — nothing to build, no dependencies. **What it brings is declared**: `provides.printerLinks` says a kind of link as data — its label, what it is, whether its printer is a bare host or a web address of the local network, the key it asks for, whether it can start a print and what that takes, whether it finds its printers, and the fields the link holds (a line of text with an optional pattern, or a short list). The core validates a link by that and the window draws it; no code of an add-on runs in a window. It cannot take the place of a link of the app, nor reach beyond the local network. **Its code** exports `activate(host)` and hands the studio a driver for each kind it declares — `send` (the file, the key the person entered for that printer, whether to start, what it was sliced as), optionally `find` and `says` — through the host contract (`server/addons/host.ts`, version 1), which is all it is given. **Offered and installed** (`AddonService`): by the folder of add-ons beside the app ("own") and by addresses the person adds, read as library sources are; installing fetches the manifest and every file, holds each to its size and SHA-256, writes the add-on beside its place in the data folder (`addons/<id>/`) and swaps it in, loads it, and puts back the version that was there when the new one cannot be loaded; installed add-ons are loaded when the studio starts, each file held to its manifest again (one changed since is not run, and says so); an update's code is the one that answers at once; taken out, its drivers are gone and its files deleted. What the running add-ons bring is in effect on the server and in every window (`setAddonLinks`), without a reload. **A link whose add-on is not installed** is kept with its printer as it was stored, refused when set anew (with where such kinds come from), and nothing is sent through it. **The Bambu Lab add-on** (`addons/bambu-lab`, 19 kB) is the first: what brief 185's third step built — the FTP-over-TLS and MQTT clients, the 3MF wrap, the notices on the network — moved out of the app unchanged, and gained the AMS: the material in each slot is a field of the link, a print started from here maps the file's one filament to the first slot that holds the part's material (`use_ams`, `ams_mapping`), and the note after a send and the question before an agent's send say where the filament comes from — also that a generic profile's G-code does not ask the AMS for it. The app's own search for printers is multicast DNS; each installed add-on's `find` is asked beside it, held to its own kind and to the local network, and one that fails or hangs finds nothing. **In the window**: Settings → Add-ons; the link form of a printer (section 5b). **Agents**: `list_addons`, `install_addon` (the person's yes, every time; never an address), `remove_addon`; `set_machine` `link` takes any kind in effect with its `fields`; `get_slicer` → `linkKinds`; `find_printers` names the add-ons that would look further; and a section of the server's instructions on the three layers. Tested: manifests and what they refuse, link kinds in effect, links held to their fields, stored links kept (core); the folder beside the app sealed; install, restart, a tampered file, update, every refusal, removal with a printer's link kept (server, against a source on this computer); the add-on's own tests through its module loaded by path, over plain sockets and TLS, with the AMS; the MCP tools end to end. Tried in a sandbox with the bundled server: installed from the Add-ons page with one click, taken out over MCP (the link form said so at once), installed again by an agent after Allow in the window, loaded by itself after a restart; a link with its serial number and AMS slots saved from the form; the question before a send naming the spool holder for a part whose material is in no slot. **No Bambu Lab printer has been driven by it.** |
| Apps & tools (extensions) | **An agent adds what one robot needs, and the person runs it from Build** (brief 133; `src/core/extensions.ts`, `src/server/extensions`, `features/build/Tool*`). An **extension** is something made for this robot that runs on the person's computer and is not the program of a board: a control panel, the installer of one particular board, a script that builds its system image. It is project data — `Project.extensions`: id, title, description, an icon (one of twelve) and a colour or a square picture of its own, what it is for (`partId` a board, `controlId` a control, neither = the robot), the list of its files, and up to six **buttons** — and its files are bytes on disk in the project's own folder, `extensions/<id>/` (docs/project-format.md: `extensions/extensions.json`, the picture beside the folder, each file listed in the manifest as `holds: "file"`). A button **runs** a file of the extension by what it is (`.py` with the chosen Python, `.js` / `.mjs` / `.cjs` with the studio's own Node.js — Electron told to be Node, nothing to install —, `.exe`, `.bat` / `.cmd`, `.ps1`, `.sh`) in the extension's folder with its arguments and `ROBOT_STUDIO_PROJECT` set; **opens** a page or a document with the computer's app for it (an `.html` page — never a program, which the computer would start); or runs a **controller's Python file** as the Code place does — the way code that lives in Code gets a Run button in Build. Agents: `set_extension` (files given as text, copied from a path on this computer, a whole folder, or a zip; added or replaced, `removeFiles` deletes; everything is checked as the project would take it before one file is written; **copying from the computer waits for the person's approval**, because what is in the project the agent can read back — text it gives itself needs none), `list_extensions` (with the rules), `remove_extension`, `run_extension` (waits for the person's approval every time; that yes is for one press and is not remembered), a paragraph in the server's instructions, and the extensions in `get_build_plan`. **In the window**: Build → **Apps & tools** — a card per extension with its buttons; the first press of an extension of a project on this computer asks, showing exactly what would start (remembered in `trusted-extensions.json` of the data folder, by the extension's folder — never in the package, so a project that comes back from somebody else as an archive is asked about again); a program's output is under the cards with Stop and a line of input (it is the Run console's job: one at a time, also shown in Code → Run); an extension for a board is named with that controller in step 4. Programs are started through a hidden `cmd.exe` on Windows (`python/hosted.ts`), so a console never flashes but a window the program opens itself shows — the Code place's Python runs now start the same way — and Stop ends the whole process tree. The files are not in the undo history; taking an extension out leaves its folder, so Undo brings it back whole (`deleteFiles` removes them for good). It travels in the exported zip and comes back out of it; a sample is copied with its files. The Project place shows the folder with its own icon, each extension as what it is and does, and a text file of one in the editor, read only. **The reference hexapod has one**: "Remote control", for its gait controller — a Python/tkinter window (W A S D, Q E, Space) that sends the lines its firmware reads over UDP 4210, and a button that only prints what each key would send. Tested: the commands and the package round trip; real programs started with awkward arguments, typed into, stopped; a batch script; the archive; the MCP tools end to end; the sample's script run for real (its lines, and its key logic with a stand-in link). Looked at in an isolated web sandbox, both themes; pictures in `docs/verification/extensions-v1/`. |
| Home page | **"Robot Studio" in the top bar opens Home** (brief 102, `src/renderer/src/features/home`): New project (named in place), Open project… (a folder's `project.rsproj` or an exported `.robotstudio` file; desktop only — in a browser the card says why it is off), the samples the `samples/` folder holds, the project open now with "Continue", how an agent connects (the address to copy, when an agent last called) and the **recent projects** — a card each with a picture of the robot, its name, what it is, when it was opened, its parts by group and its numbers; a click opens it, the × takes it off the list (never the files); a project that is gone or cannot be read says so. The list is the server's (`src/server/recent`): every project the studio moves to — opened, made, a sample — goes to the top, at most 16, kept in `recent.json` of the data folder; what each holds is read from its package without opening it. The picture is taken from the 3D view as the person leaves a place for Home (the robot alone, no floor or selection, see-through so it sits on either theme) and kept in `thumbs/`. Agents: `list_recent_projects`, `forget_recent_project` (and `open_project` opens one). Looked at in an isolated web sandbox (both themes, wide and narrow) before it was merged onto the project package. |
| Fluid Robot place | **Moving parts costs a millisecond** (brief 175; `core/share.ts`, `features/robot/pose/`, `PartObject`, `GroupMover`, `JointMover`, `RobotWires`, `features/outline`). Measured on the hexapod (480 parts) in a sandbox before and after: **a joint dragged** — 24 ms of the window's thread for every move of the pointer (41 at worst), now 0.7 ms through the real drag and 1.4–2.3 ms through the store; **every joint at once** (a motion, the physics) 4–8 ms; **a click on a part** 47 ms (78 at worst), now 6–7; **the gizmo** 1.1 ms a move. How: (1) **structural sharing** — the project that arrives is told with the objects the window has wherever nothing changed (`shared`), so a part that did not move is the same object and the lookup of modules, the outline's rows and the 3D parts are not made again; an agent's changed parts are found by identity instead of by writing every part as JSON twice. (2) **A part is drawn once** — `PartObject` is memoized; a selection draws again the parts whose look changed. (3) **The pose layer** — where the parts stand while something moves is written onto their objects (`PoseLayer.showPoses` for a pose being tried, shown or simulated, `showMove` for the gizmo's rigid move); a store subscription inside the canvas moves them and asks for a frame, and no React component renders for a pose. The parts stay where they are drawn: nothing is re-parented into a mover (the limb used to be unmounted and built again on every pick); a joint's body drag is handed the pointer events of the parts it carries by the robot's group, and one pivot and one gizmo serve every group in turn. The gizmo's move ends in the same breath in which the project has the parts in their new places (a part is never shown moved twice, nor back where it was); a refused move goes back. (4) **Wires** — `RobotWires` alone follows a pose, and a wire that lies as it did is not written into the mesh again. (5) **The outline** — rows memoized, a click draws two rows; a state update that ran on every selection, and under a burst of picks tripped React's update-depth guard, is asked only when something has to unfold. Drawing the parts was still a draw call for every part and one more for its edges (937 for the hexapod): the next row. Tested: sharing and the plain copy, the one-pass inside-set, kept tubes; tried in a sandbox with pointer events sent from the page — a body drag (5° steps, stored on release, Undo), a gizmo drag of the whole robot, a pose with two joints, 300 selections in a row. Numbers and pictures: `docs/verification/robot-fluid-v1/`. |
| Parts drawn as copies | **The draw calls of the 3D view follow the number of different shapes, not of parts** (brief 175, its open point; `features/robot/batch/`, `three/instances.ts`, `pose/PoseLayer`). The parts of a view that are one module with one look are a **batch**: an instanced draw for each kind of material of the shape and one for its edge lines, whatever their number — a robot is mostly copies (screws, servos, brackets), so the hexapod's 441 solid parts are 36 batches. **Measured** in a sandbox, the old drawing and the new one after the other in one page, three rounds each, median (`docs/verification/robot-instancing-v1/`): the hexapod (480 parts) with edges **937 → 106 draw calls** a frame, 1.7 → 0.4 ms of the page's thread and 2.1 → 1.3 ms to the last pixel; shaded 496 → 70, wireframe 459 → 54, realistic (shadows and ambient occlusion draw the scene three times) 1,931 → 227. A robot of **4,366 parts** (the hexapod with 58 more legs): with edges **8,360 → 290** draw calls, a frame while orbiting **19.2 → 3.2 ms** (16.4 → 1.1 ms of the page's thread); realistic 16,955 → 427 draws, 21 → 7.8 ms; the frame after a part is picked there 21 → 3.4 ms, after a joint moves 23 → 10 ms (what is left is the wires' mesh). The numbers are a quiet machine's: under load from other work the old drawing took 50 ms a frame on that robot, and 95 realistic. **How**: `batched` (pure) sorts the parts a view shows by module and look, in the view's order, so a batch nothing changed in comes out the same and is left alone (`PartBatch` is memoized on its parts as objects). A batch is an `InstanceSet`: one `InstancedMesh` for each kind of material of the shape (the kernel's solid when it has arrived, the quick shape until then) and the edges as `LineSegments` of an instanced geometry, all on **one shared buffer of matrices** — a copy that moves is sixteen numbers written once. three instances meshes by itself; the edge lines are told to by their material (`USE_INSTANCING`, the one thing here that leans on three's shaders — marked as a shortcut). A batch has room for the next power of two of its parts and only grows, so picking one of its parts and letting it go builds nothing. **The pose layer** tells whatever draws a part the matrix it stands at (`mount(id, put)`): a part's own object, or its number in a batch; when a batch's parts change, `resettle` touches only the numbers that changed. **What still looks and works as it did**, each tried in the sandbox on the hexapod in both themes: a click, Shift+click, double-click (Details) and right-click (the menu with the hierarchy) on a copy — the hit carries the copy's number, `partOfHit` names the part —; a joint dragged by the body of a copy it carries (grab cursor, 5° steps, stored on release); the gizmo carrying the whole robot (copies drawn moved while it is held, stored once on release); a pose on every joint, the physics drive in control mode; Tab hiding the part under the pointer and the next one behind it, Shift+Tab showing them (a hidden part is a copy in a batch that is not drawn); Pick faces (while faces are picked, and for the part whose face stays picked, parts are drawn by themselves on their exact solids, as before); the four display styles — wireframe picked by its bodies, realistic with its shadows and ambient occlusion —; group eyes (a see-through group is clicked through, a hidden one is not there); the ghosts round an opened sub-assembly; the windows of one sub-assembly and of one part; the Home page's picture; development React (effects run twice). **One thing changed on purpose**: a hidden part no longer takes a click meant for what is seen behind it. Tested: batches by module and look, hidden ones apart, kept order and keys; the numbers of a batch when parts come, go, move or shift; an `InstanceSet` — draws, the shared matrices, a hit's copy, a moved copy found where it is, dressing, lines left out of picking and of the robot's box, disposal that leaves the shape to other sets —; the pose layer — matrices of place and turn, a tried pose, the gizmo's move and its end, a part handed from one drawer to the next. |
| Wires and physics off the server's thread | **The server answers while the wires are laid** (brief 175; `core/wireLay.ts`, `server/compute`, `server/wires/WireService.ts`, `server/sim/DriveApi.ts`, `server/diagnostics/PhysicsAnalyzer.ts`). Measured by pinging the server every 25 ms: after any change — a part renamed — its thread stood still for about 0.4 s, after the top plate moved 1.4 s, and a window asking how the wires lie in a new pose held it for a second; the profile named the wire solver (`layChain`, 3.5 s of a 40 s run), the clash test against the meshes and the standing analysis. Now the server writes down the stages of a pose — where every solid stands and where every tie is in each — and hands the laying to the compute thread as one job then (`ComputeApi.layWires`; since, a portion of wires at a time on up to four threads: the row "Wire laying that holds up"); the clash test is a job too (`clashWires`); the shapes (distance grids, meshes) lie in memory the threads share, so a job copies none of them. The standing analysis runs in the physics thread (`DriveApi.stand`). After: the thread is never held by the wires (0 ms while a pose is laid, which still takes about 1.5 s in the background), and the longest stall after a command is the command itself, about 30–50 ms. Every command copies the project with `clonePlain` (0.7 ms for the hexapod where `structuredClone` took 6.5), and the server keeps the objects of the project before wherever nothing changed — which is what makes an analysis keep its answer while its inputs are the same objects (brief 154 said so; every command had cloned them all). Tested: the jobs against the direct calls, also from shared memory; the hexapod's wires clear and reaching, standing and walking, through the new path. |
| Edited by itself | **A sub-assembly or a part opens in a window of its own, from its hierarchy** (brief 175; `core/assembly.ts` `hierarchyOf`, `core/windows.ts`, `features/editor/`, `features/details/Hierarchy.tsx`, `features/robot/menuItems.tsx`). **The hierarchy**: the right-click menu of a part or a sub-assembly — in the 3D view and in the outline — starts with the robot, every sub-assembly the thing is inside and the thing itself, as close rows set in level by level, each with "Edit ↗"; the Details panel shows the same under its head with an **Edit** button on each level. **A sub-assembly's window** ("assembly:A3"): the bar names it, the 3D view draws only what is in it (the wires tied to its parts with it), its outline lists it alone by the five groups, the dock has no control mode, and what is added goes into it; a sub-assembly inside it can be opened further. **A part's window** ("part:U1"): the part alone in its own frame with its mounting points and an origin drawn to its scale, Pick faces and Fit, and its details pinned on the right — Overview, Material or Specs, Wiring, Placement, and for a made part **Shape**: the dimensions of the template it was made from, each a field — a number typed over is stored at once as the design of every part made from it (the robot's own mounting points kept; one Undo step; the view frames the part again) — or, for a part designed as features, the list of them. It is one project: an edit in such a window is an ordinary command. Agents: `open_window` takes `assembly` or `part`; `list_windows` names them. "Back into the main window" closes the window and shows the thing in the robot. A window whose thing is gone says so, with the way to close it. Tested: the hierarchy, the menu's rows and what they open, the views' names, a private server with sockets as windows (opened by a person and by an agent, refused for what is not there and for a wire, the Robot place left in the main window, put back). Looked at in a sandbox: the menu, the Details block, a leg's window, a bought part's and a template part's window with a width typed over (80 → 120 mm). |
| Hardware kinds | **Every piece of hardware shows what it is, and the outline lists electronics and covers plainly** (briefs 193, 194; `core/schematicAppearance.ts` `partKind`, `hardwareRole`, `defaultSchematicIcon`; `ui/PartKindIcon.tsx`; `features/outline/treeModel.ts` `FLAT_GROUPS`; `features/robot/menuItems.tsx`). **The kind** is the avatar icon of brief 67, one per part: the part's own, else its schematic group's, else what its module says — a motor's specs (servo, stepper, DC, brushless), a battery, a camera (a sensor whose sub-category or tags say so), power, radio, display, sensor, board, component, module. Fourteen kinds; the four new ones (camera, power, radio, display) are drawn on the schematic with their family's picture. A part is hardware when it has pins or its module is a motor, controller, driver, sensor, power, comms or display part — so a camera on a ribbon cable, without pins, has a kind and an avatar of its own. **In the window**: each piece of hardware in the outline has its kind's icon before its name, in its group's colour (or its avatar's colour); servos and motors had none, nor a camera, battery or supply — now the hexapod's Electronics reads battery, board, camera, two power supplies, an antenna, and every servo has the servo's sign. The four motor kinds are drawn in the icon set's style (`PartKindIcon`): a servo with its ears and horn, a NEMA face, a can with its shaft, an outrunner's bell. The part's right-click menu has **Icon ▸** — "As its module says" and the fourteen kinds with their pictures; a choice keeps the part's picture, title and colour. The Details panel heads a piece of hardware with the same icon. **Agents**: `set_schematic_appearance` (icon) and `get_schematic_appearance`, told that the icon is also the part's icon in the robot, and a sentence in the server's instructions. **The outline**: Electronics, Covers and Wires are plain lists of their parts (screws and nuts one fold at the end); Structure and Motion keep the sub-assemblies. Tested: the kinds from the catalogue's modules, a part's own / group / module kind, none for a plate; the outline's plain lists, a part unfolded to in one; the Icon menu. Tried in an isolated sandbox on the hexapod, light and dark: the icons, the camera set to Servo from its menu and back, its kind set and cleared over MCP. |
| Board in the robot | **A circuit board is one module made from its PCB, and follows it in the background** (brief 181; `core/boardModule.ts`, `core/commands/boardRobot.ts`, `server/board/BoardRobot.ts`, `mcp/boardTools.ts`, `features/details/BoardCard.tsx`, `features/add/NewBoard.tsx`, `features/outline`). **The module** (`boardSpec`, pure, a millisecond or two): in the board's own frame — origin at the middle of its box, +X right and +Y up seen from the top, z = 0 the bottom face — the outline (a rounded rectangle, or its own outline as a polygon) pulled to the stack's thickness, cutouts taken out, a through hole for every mounting hole and for every drilled pad and unplated hole of what is placed (in board coordinates through `padPosition`, so a bottom part is mirrored), ports `hole_<ID>_bottom` / `_top` / `_screw` at each mounting hole and `site_<PART>` at each placement on its side, the mask's colour, FR-4, process `pcb`, its mass, and `board: { id, source }` — the source a hash of exactly what it was made from. It is one of the project's modules (`board.<id>`, in `custom/` of the package), kept with what the kernel measured. Guards: `module.define`, `module.remove`, `module.making`, `module.tolerances`, `part.swap`, a second `part.add`, a copy and a window of the solid design all refuse it by saying where it is changed. **Commands**: `board.place` (a board into the robot — or `replace`: a part modelled by hand, of the board's size and frame, becomes it where it stands, its mates renamed to the ports at the same place, the rest let go and named, its old module removed when unused) and `board.sync` (the module made again; a mate on a port that is gone dropped; what stands on a hole moved with the hole; every placed component put on its site — `sitePose`: the board's pose, the placement's turn, the bottom turned over, `specs.carrier_gap_mm` above the face — and mated `site_<PART>` → `seat`; a part held by something else is left and named). Both take `built`, the kernel's measurement for a source, and refuse one of an older PCB. `staleBoards` says which boards are not as their PCBs are: another source, an unmeasured solid, or a component off its site. A board that leaves the project takes its part with it; a board part that is removed takes the module. Standard passives, KiCad-library parts, defined components and test points gained a `seat` port (`SEAT_PORT`) so that a board holds them. **The server** (`BoardRobotService`): on every change of the project, the window state or the windows it asks whether a board is stale and no connected window shows the PCB place (`WindowService.shows`); then a job "Updating the board in the robot" (key `board.robot`, debounced 0.6 s, superseding itself) has the kernel build the solids in its worker thread, checks the project is still the one it built for (else again, up to four times) and stores `board.sync` with `ProjectStore.amend` — a commit that is no Undo step and keeps what could be redone. `board.robot.sync` runs it at once, `board.robot.place` builds first and then places. Nothing is computed while a window is in the PCB place. **The kernel** cuts a run of holes that stand clear of each other along one axis as one compound tool (`evaluate.ts`): H1's board, 133 drills, 4.0 s → 0.8–1.1 s, the same volume and triangles; holes that overlap or run another way are cut one by one as before. **In the window**: the outline shows a board as one row with its sign — since brief 189 nothing under it —; a hierarchy (right-click menu, Details) has the board as a level — of the board itself and of every component seated on it — with **Edit in PCB**; the board's Overview has a card: which board, its size and layers, that it is made from its PCB, "As its PCB is now" or "Its PCB changed" with **Update now**, and **Edit in PCB**; it has no Shape tab; Add has a fifth kind, **Circuit board**: the project's boards, each "Add to the robot" (built first) or "In the robot"; Ctrl+S in the PCB place syncs and says so; the job shows at the foot of the window like any other. **Agents**: `place_board_in_robot` (boardId, assemblyId, name, position, rotation, replace), `sync_board_3d`, `list_boards` gives each board's `robot` (partId, inSync), `open_window` refuses a board part with where it is edited, and a section of the server's instructions. **Checks**: `board.not_in_robot` (info) for a board with components placed that is not in the robot. **The reference hexapod**: `controllerBoard()` and `pcbLayout.ts` are gone; `buildBody` says the PCB's outline, stack and chassis holes, places the board and stands it on its standoffs by `hole_CHASSIS1_bottom`; the modules and test pads are added where the PCB has them and `board.sync` seats and holds all twelve — the build stops if one had to move; the cover's standoffs stand on `hole_CHASSIS<n>_top`; the generator measures the board last. Its solid is the same as before (asserted by everything that tests the robot: no interference, wires clear, standing and walking). Tested: the module, seating on both sides of a turned board, staleness (not by copper), holes moved and removed, measurements of an older PCB refused, a hand-made board adopted, the guards, leaving with its board or part (core); nothing built while in the PCB place, one build on leaving, no Undo step, Undo followed, Save in the PCB place, a PCB changed while the kernel worked (server); the sample. Tried in an isolated sandbox: the old sample's hand-made board adopted over MCP (P3 kept its id and place, 0 mates dropped, the four unheld test pads seated), eleven PCB edits in the PCB place with the robot untouched and no job, the board and its parts brought up 6 s after going to Robot (before the kernel's holes were batched), Undo, a second board made, placed, given a hole and synced in 0.4 s, Edit in PCB from its details, the Add dialog's list. |Edit in PCB from its details, the Add dialog's list. **One component** (brief 189; `boardCarriers` in `core/boardModule.ts`, `features/robot/partEvents.ts` `pickedAs`, `features/outline/treeModel.ts`, `partCalloutModel` / `PartCallout`, `robotKeys`, `ViewKeys`, `menuItems`): a board and what it carries — what is placed on its PCB and not held by something else — are one component in the Robot place. The outline lists the board as one row with its sign and nothing under it, and counts it once (the hexapod's Electronics 6, where it was 18; the panel's head counts what the rows hold, 468 parts); a part it carries that is selected marks the board's row and unfolds to it. In 3D (a part drawn by itself or a copy in a batch alike) a click on anything on the board selects the board, drawn selected with all it carries; a double-click opens the PCB place on that board (the outline's double-click too); the right-click menu is the board's — its hierarchy, **Open in PCB**, **Open its schematic**, **Details**, Open its sub-assembly, Hide, **Take out of the robot** —; the board's mounting points are not drawn when it is selected. What it carries is hidden, faded and shown with its board and its board's group; Tab over it hides the board, Shift+Tab shows it again; Delete leaves it (a toast says where it is taken off), copy and Ctrl+A leave it out. Selected, the board is called out (the part callout of brief 186): its name, which board it is, its size, layers and parts, "Its PCB changed" while it is not as its PCB is, and **PCB** (the PCB place on it), **Schematic** (`openSchematic`: its page, or the list of its pages when it has several) and **Details**; its line stands off the board's middle, where the move gizmo's blue arm is. Tested: what a board carries (held or not, held elsewhere, out of the robot), the outline's rows and counts, the menu, the callout's content. Tried in an isolated sandbox on the hexapod, dark and light, with events sent from the page: a click on the ESP32 selected P3 and called it out, its right-click opened the board's menu, its double-click the PCB place on PCB1; Schematic opened the board's list of three pages, Details put the box away, ×, Delete refused, Ctrl+A 468 parts, Tab hid the cover, then the board with all it carries, Shift+Tab showed them. |
| Settings | **One place for the settings, the person's and a project's** (brief 180; `core/settings.ts`, `core/commands/settings.ts`, `server/settings`, `mcp/settingsTools.ts`, `features/settings`, `state/settings.ts`). The gear beside the theme in the top bar (and Ctrl+,) opens the Settings place in the room of the place, as Home does. **The pages**: General, Robot, Schematic, PCB, Code, Build — the places that have settings, in the top bar's order — then under a line *Tools and connections*: the **Workshop** (brief 174's machines — printers, lasers, mills, lathes — each with its own settings and a printer's calibration: the dialog's body, shared), **Agents** (how one connects, every tool), **Programs** (KiCad, the KiCad router, Arduino CLI with Install, clangd, Python with its interpreter to choose — each found or not, its version and where) and **Libraries** (the dialog's body). A page lists its settings under headings, each a card with what it changes and where its value comes from; the nav counts what differs from the default and marks a page the open project sets something on. **The settings**, each wired to what it changes: *General* — the theme (pictures of both windows), what the app shows first (the project or Home, once when the page loads), which way the wheel zooms in every view (the sheets through `useSheetView`, the 3D views through `useZoomSpeed`); *Robot* — the snap steps of moving and turning a part with the gizmo and of a joint dragged by a part or its ring (pictures of a ruler and an arc with the step), Physics at the start of control mode, how the robot is drawn (projection and display as cards); *Schematic* — the pins a sheet opens with, the corners of a drawn wire; *PCB* — a new board's units and how its regions are rebuilt (the window's two Add flows, `create_board`, a new project), from how many pixels net names are written on the copper (a pad at three sizes); *Code* — the editor's font size, wrapping, minimap and parameter names, in every Monaco editor at once (`monaco.editor.getEditors`), with a preview of the code as it will look; *Build* — the folder Export all writes into, a folder of this computer (the Build place starts there; choosing another in Build is for the session), with the folders it will write. **Where a value comes from**: the default, the person's own (`settings.json` of the data folder, written whole, told to every window) or the open project's (`Project.preferences`, the package's `settings.json`, one Undo step) — a project may set only the snap steps, the sheet's pins and corners, and a new board's units and regions. All projects / This project switches which a page sets; each card says when the project sets its own ("Hexapod H1 sets its own: 5 mm · Show") and puts it back. **Agents**: `get_settings` (every setting with its value in effect, where it comes from, its default, its choices or range, whether a project may set it), `set_settings` (scope person — only when the person asks — or project; null puts one back), a paragraph in the server's instructions; `create_board` and `new_project` follow the settings. Tested: the table, checks, resolution, the command and the package round trip, new boards (core); the file, its refusals, a folder that is not there, the tools end to end (server). Tried in an isolated sandbox with clicks sent from the page, dark and light, 1280 and 820 px: a project's own snap step, the editor's font and minimap live in the Code place, the sheet opening with connected pins, the wheel zooming out, the build folder in Build, a printer on the Workshop page. |
| Windows | **Robot Studio is multi-window** (brief 115, section 5d; `src/core/windows.ts`, `src/server/windows`, `src/main/windows.ts`, `features/windows`). It opens as one window. A place's tab dragged out of the top bar, or a source file dragged out of the Code place's file list — or either Shift+clicked — becomes a **window of its own**, where it is let go, on any monitor: the same place (outline, inspector, dialogs and all) or one file in the editor, under a bar that names it and the project, with the pills, undo / redo and "Back into the main window". A place is in one window: its tab stays in the main bar, dimmed and marked, and leads to its window; the main window leaves a place that is taken out, and keeps at least one. The windows are one studio — selection, board and sheet, theme, group eyes, opened sub-assembly and the playing motion are shared (what a window reports goes to the others), each keeps its place — and going somewhere ("Open in Code", "Show" on a problem) is answered by the window that has that place, which comes forward. The server keeps the list from the windows that are connected (each says in its socket's address what it shows), so a browser tab opened on `?view=…` counts like the shell's. The desktop shell makes the windows (hooks `openWindow` / `focusWindow` / `closeWindow`), puts a dropped one under the cursor and whole on that screen, and **remembers which were out and where** (`windows.json` in the data folder, written on every change): they come back with the app, also after the restarts of development, without taking the keyboard, and on a screen that is still there. Closing the main window closes them all. Agents: `list_windows`, `open_window` (a place or a file), `close_window`; `get_ui_state` lists them; `set_ui_state` and `play_motion` show a place in the window that has it; `capture_view` captures that window, or the one named by `window`. Tried on the worktree's own desktop build on the owner's three monitors at 150 % (windows opened, captured, closed, restored over three hard restarts with the same bounds; the main window closed) and in an isolated web sandbox (both themes, wide and narrow; the drag by pointer events sent from the page). |
| Top bar | **The places get a row of their own when there is no room for them, measured** (brief 39; `shell/barRows.ts`, `styles/shell.css`). One row only when the brand, the eight places and the pills fit side by side with 16 px to spare on each side of the places — the brand and the pills at their own widths, the pills with the 140 px the desktop window keeps for its caption buttons —; else the places have the second row to themselves, under a line across the window. It was a fixed breakpoint at 1400 px: above it the brand and the pills could be squeezed and lie over the last places (at 1400 px in the desktop window "11 things to check" and "Agent working…" covered Build and Project by 113 px). On one row the brand and the pills are `max-content` tracks, so they are never squeezed. Each part is measured from its first child's left edge to its last child's right edge, which does not depend on the rows chosen; the class `topbar-two-rows` on the root sets `--topbar-h` (90 px). The bar is measured after each of its renders (the place in bold, a place out in a window), on a window resize, and when the pills or the project's name change size (a ResizeObserver on them, whose sizes do not change with the rows, so a switch never loops). The widest the bar needed since the window was last resized is kept: a pill that grows and shrinks again leaves the rows as they are, and a resize measures afresh. **"Reconnecting…" takes the health pill's place** — whose answer is stale while the window has lost the studio — instead of standing beside it. Tried in an offscreen Electron window on the hexapod in a sandbox at 1280, 1400, 1500, 1560, 1600 and 1920 px with "Ready", "9 problems", "88 problems" and "88 things to check" beside "Agent working…", with and without the desktop's caption room, dark and light, reconnecting, and a project renamed live to 51 characters: the places never overlap the brand or the pills, and one row keeps at least 16 px on each side of them (22 px the least seen); the desktop window's default 1560 px stays one row with the widest pills and while reconnecting. A window of its own (`WindowBar`) is one row as before. |
| MCP server | Stateless Streamable HTTP at `http://127.0.0.1:7801/mcp`, 286 tools as a private server lists them (counted 2026-11-19), each refusing an argument it does not take — with `list_addons`, `install_addon` and `remove_addon` (brief 200); the number written here before them was 280, with `find_printers` (brief 185), and had not been raised for three tools others added since; 279 before it, with `get_slicer`, `install_slicer`, `list_slicer_profiles`, `slice_part` and `send_to_printer` (brief 183); 274 before them, with `place_board_in_robot` and `sync_board_3d` (brief 181); 272 before them, with `get_settings` and `set_settings` (brief 180); 270 before them, with `set_schematic_units` and `move_schematic_unit` (brief 166, S3g); 268 before them, with `get_workshop`, `set_machine`, `remove_machine`, `choose_machine`, `set_machine_calibration`, `remove_machine_calibration` and `export_calibration_gauge` (brief 174, the workshop); 261 before them, with `get_process_guide` and `set_assembly_steps` (brief 174); 259 before them, with `list_design_blocks`, `get_design_block`, `save_design_block`, `place_design_block` and `remove_design_block` (brief 166, S3f); 254 before them, with `search_kicad_footprints` and `define_component` (brief 166, S3e); 252 before them, with `search_kicad_symbols`, `get_kicad_symbol` and `add_kicad_symbol` (brief 166, S3d); 249 before them, with `list_project_modules`, `update_module`, `remove_module`, `set_pcb_mounting_hole` and `remove_pcb_mounting_holes` (brief 170); 244 before them — with `set_schematic_symbol` (brief 166, S3c); 243 before it, with `set_schematic_bus` and `remove_schematic_buses` (brief 166, S3b); 241 before them, with `set_schematic_erc_settings`, `get_schematic_erc_settings` and `repeat_schematic_parts` (brief 166, S3a); 238 before them, with `run_schematic_erc`, `get_schematic_erc`, `set_schematic_frame`, `set_schematic_shape`, `remove_schematic_shapes` and `move_schematic_sheet` (brief 166, S2); 232 before them, with `set_schematic_note`, `remove_schematic_note`, `align_schematic_symbols` and `swap_part_module` (brief 166); 228 before them, with `set_pcb_outline` (brief 161); 227 before it, with `set_pcb_pad_mask`, `draw_pcb_fabrication`, `get_pcb_scoped_rules`, `set_pcb_scoped_rule`, `remove_pcb_scoped_rules`, `move_pcb_components` and `align_pcb_components` (brief 159); 220 before them, with `add_pcb_test_point` (brief 159); 219 before it, with `set_pcb_region_rebuild`, `run_pcb_drc` and `get_pcb_drc` (brief 158); 216 before them, with the six silkscreen and mask tools of brief 155; 210 before them, with `list_background_jobs` and `cancel_background_job` (brief 154); 208 counted on a sandbox server on 2026-11-17, with `set_pcb_copper_size` (brief 152), the PCB finishing tools of brief 151 and the native routing tools committed with them — (182 with `move_schematic_symbols`, `copy_schematic_parts`, `mark_no_connect` and `draw_schematic_net_as_labels` (178 before them, with `get_library`, `list_library_parts` and `get_dimension_drawing`; 175 before them, with `list_standard_fasteners` and `find_fastener`; 172 before them, with `list_standard_bearings`, `find_bearing`, `list_libraries` and `install_library`; 168 before them, with `list_standard_components` and `standard_component`; 166 before them, counted on a sandbox server on 2026-11-15, with the four extension tools `list_extensions`, `set_extension`, `remove_extension`, `run_extension`) covering everything above plus `capture_view` (screenshot of a window; `fit` frames the whole robot first) and `get_ui_state` / `set_ui_state` (workspace, selection, which sub-assembly the view is opened on, and the windows that are out). Agent calls are logged live in the UI. |
| A pose costs what moved | **A joint dragged or a motion playing costs the parts and wires that move, not the robot** (brief 175, its open point; `core/joints.ts`, `features/robot/pose/`, `features/robot/{Wires,RobotWires,useWireShapes,wireCarry,partsById,useBodyDrag}`, `three/tubes.ts`). **Measured** in a sandbox, old code and new one after the other in one page, five rounds, medians (`docs/verification/robot-pose-v1/`): on the robot of **4,366 parts** (192 joints, 387 wires) one joint moved is a step of **1.9 ms where it was 45** (a joint deep in a leg 1.1 where it was 39.1), a motion playing on 18 joints **2.5 ms where it was 51.6**, one joint moving while all 192 are posed 2.5 where it was 123.5, and the page's share of the frame after is 1.1 ms where it was 3–4.6 — what a frame costs there anyway; every joint at once 18 ms where it was 124. On the hexapod a step is 0.3 ms where it was 1.0, a motion playing 0.9 where it was 3.0. **How**: (1) **the forward kinematics on an index** — `kinematics(project)` works out once what each joint carries (the parts mated onto its part b, joints beyond included: what `movingParts` says, without reading every mate for every part) and `posedParts` says where the parts stand that a pose moves, those only; given the pose before, it works out again only what the joints that changed carry and hands every other part on as the very object it was (when a limb was mated from its tip inwards, so that a joint comes before one that carries it, each pose is worked out whole). `poseAt` keeps its answer, to the last bit, on the same index — the server's joint and motion sweeps and wire laying no longer walk every mate for every part of every joint. (2) **Who follows a pose goes by those objects**: the pose layer tells only the parts whose pose is another object than the one shown; a wire as the server laid it is carried along by its parts again only when its shape or one of those parts is another object (`WireCarrier`), a wire along its route is routed again only then, and a wire that gets the list of points it had is not built again. The server's answer keeps the object of every wire that lies as it lay (`shared`), so an answer that changes nothing draws nothing. (3) **The wires' mesh** keeps a box for every tube: where it lies (for culling, picking and the Home page's picture) is those boxes put together — it was `computeBoundingSphere` over every vertex after every move, 12.5 ms a step on that robot —, only the stretches of the buffers that were written are sent to the graphics card — it was the whole buffers, 7 ms a frame —, and the tube builder itself no longer calls a sine, a cosine and two `hypot` for every ring. The wires are **bunches of 48**, a mesh each: sent a stretch of one large buffer the driver copied all of it (3 ms a frame for one leg), and marking the buffers "dynamic" made it 10 ms; the hexapod's 39 wires are one bunch and one draw as before, 387 wires nine. (4) **Under the pointer**: a ray is tried on a wire only when it crosses the wire's box, and then stretch by stretch — 0.5 ms for the wires of that robot where three's own test of every triangle took 42 —, and a part dragged by its body switches the view's own look under the pointer off until it is let go: a pointer move of a real drag there is 1.1 ms, with the robot's group looked through at every move it was 18–37. **What the wires do is as it was**, tried on the hexapod in both themes: a click and Shift+click pick wires, a right-click opens a wire's menu, a selected wire is drawn selected, wires follow a pose and are picked where they then lie, the wires outside an opened sub-assembly are ghosts a click goes through, the group's eye fades and hides them, the four display styles, the Home page's picture. Tested: what each joint carries against `movingParts`, a pose's parts against `poseAt`, a pose worked out from the one before (objects kept, the same answer as afresh, a joint going back), mates out of order; the pose layer telling only what changed; a wire carried, shared out between two ties, carried again only for another object; the tubes' boxes, written stretches and ray test. **With the wires as the server lays them** (timed once the row below had it lay them: 2,067,198 vertices of wire in 17 meshes, 245 draw calls; the merged code, five rounds — the code as it was had been timed in that state before the work began, in another page): one joint a step of 0.7 ms (the worst of 200: 1.9) where it was 16.2, the page's share of the frame after 1.1 ms where it was 14.2; a motion playing 1.3 and 1.2 ms where it was 21.5 and 12.2; every joint at once 25 ms a step where it was 152, and one joint while all are posed 1.0 ms. **A wire keeps the shape it had until its new one comes** (`heldAfter` in `wireCarry.ts`): with the server answering in pieces, a pose that came to rest dropped every wire still being laid onto its route for the moment — on the hexapod the moved leg's wires for 0.7 s after every pose, on the large robot over a million vertices of wire, those of legs that had not moved among them, still coming back a quarter of a minute later —; each wire the window holds now carries where its parts stood when it was asked for, and goes on being carried from there, so a pose that comes to rest changes a wire once. Tested: what is held after an answer (a wire that came, one still being laid, one that came again as it lay, one gone or made anew, an answer with nothing new). |
| Wire laying that holds up | **The wires of a robot are laid a portion at a time, and nobody waits for all of them** (briefs 69, 154, 175; `server/wires/WireQueue.ts`, `server/wires/WireService.ts`, `server/threads/WorkerHost.ts`, `server/compute`, `features/robot/useWireShapes.ts`). **What was wrong**, measured on the robot of 4,366 parts, 192 joints and 387 wires (172,460 points of wire, most wires over a metre long) after a restart of its server: laying them all is 182 s of one thread — about a millisecond a point, half a second a long wire, 356 of the 387 still creeping when their rounds are used up — and it was one job with a time limit of 120 s. So the design check failed after 127 s, a window's question after the same, one wire's `check_wiring` after 105 s, each with "did not finish within 120 s", each new question starting another attempt on a full core; nothing that was laid was kept. Beside it: a worker's time limit ran from when a request was asked, so a job that ran out failed every request waiting behind it; and a part's mesh of under 4 kB read from the disk cache could not be decoded (`Buffer.slice` is a view into Node's pool, not a copy), which was caught and swallowed — after a restart such a part was silently no obstacle to any wire. **Now**: (1) **a queue of wires** (`WireQueue`): each wire waits under the name of what its shape depends on, is laid in a portion of about 700 points — half a second to a second — with other wires of its plan, and is kept the moment its portion ends; a wire asked for by name goes first, then what a window shows, then the rest; every asker says what it wants now, and what nobody wants any more — the pose a window showed a moment ago, a check a newer change overtook — is dropped unlaid; why a portion failed is remembered, and a window's questions do not try it again. The same queue has the laid wires measured against the meshes. (2) **Threads**: wires do not touch each other, so the portions are shared out between up to four compute threads (half the machine's at most; one that has been idle for a minute is let go). (3) **A worker takes one request at a time** and times it from when it starts on it: one that runs too long fails alone, and those waiting go on with a fresh worker. (4) **The window never waits**: `wires.shapes` answers at once with the wires that are laid — only those the window does not hold already (it says what it holds, by the name each came under), 40,000 points of wire an answer at most — and how many are still to come; the window asks again every 0.7 s, drawing a wire it has no shape of yet along its route and keeping the shape of one it has until the new one comes (the row above). Each window is an asker of its own, forgotten when it closes. (5) **A check of one wire** (`check_wiring` with `wire`) lays and measures that wire ahead of everything; of all wires it answers "pending" after 45 s and the same call again gives the result; the design check stops waiting when a newer change has overtaken it. (6) **The server's own thread** only names the wires and hands them over: what is the same for every pose of a robot (its wires made ready, what each joint carries, its mark) is made once, and work that grows with the robot gives the thread back every 8 ms. (7) The laying shows with the background work: "Laying the wires — 53 of 287". **Measured after** (the same robot, the same restart): a window has its first wires 5 s after it asks and all 387 after 60–105 s (three runs, by what else the machine was doing), every answer in 3–6 ms; the real window in the Browser pane the same — 59 answers, none failed, none unanswered, its wire meshes growing from 971 thousand to 2.07 million vertices; one wire's check 0.55 s while 380 were waiting (4.7 s for the very first, which makes the plan), 13 ms again; all wires checked a minute after the first call. With every joint moved 20° — wire work alone, all 387 laid again in 67 s — the server's thread answered 4,805 pings with a p99 of 5 ms and a longest wait of 29 ms; a profile of a whole restart has 2.1 s of wire work on that thread, about 5 ms a portion. **Every wire lies as it did**: a portion lays each wire by itself, as the one job did — the hexapod's 39 wires from the server as it was and as it is are the same to the last digit (3,077 points), in the same time (4.4 s and 4.7 s after a restart, which is the shapes); they are clear and reach, standing and walking. Tested: the worker host (order, a request put first, time from the start, a timeout that fails one request, a crash, an engine that leaves, a request that cannot be handed over, an idle and a recycled worker), the queue (portions, lanes, how soon, interest dropped, failures), the mesh decoder on a pooled Buffer, and on the hexapod the wires laid so far, nothing sent twice, a named wire first, a check that was overtaken. Numbers and pictures: `docs/verification/wire-laying-v1/`. |
| Tests | `npm test` (vitest, headless; a wire keeping its shape until its new one comes was run on top of the wire-laying work (ef74b5d) with KiCad, Freerouting and clangd given: 1,791 tests in 353 files, 1,741 pass, 44 are skipped, `samples/firmwareSafety.test.ts` fails as before, and six that timed out on the busy machine (`core/library/browse`, `board/copperSize`, `board/routePath`, `eda/geometryFindings`, `kicad/boardDrc`, `pns/PnsRoutingService`) pass alone — what the window holds of the wires after an answer of the server; rebased onto brief 201, the type-check and the window's tests were run again; before it, brief 201 on top of brief 200: the window's 478 tests pass and the type-check is clean; the add-ons and the bed plate (briefs 200, 185) were run with the real OrcaSlicer 2.5.1, PrusaSlicer and KiCad given — the core, the add-on service against a source on this computer, the Bambu Lab add-on through its own module over plain sockets and TLS, the printer service, both slicers, the workshop, the build folder, the settings, the package, the MCP end-to-end run and the window's models: 1,251 tests in 201 files, 1,249 pass, 2 are skipped — and again on top of main's Motion, electrical-review and wire-laying work, with the wire service's tests: 1,282 tests in 209 files, 1,280 pass, 2 are skipped; before it, the wire-laying work was run on top of the pose work (955e125) with KiCad, Freerouting and clangd given: 1,747 tests in 343 files, 1,702 pass, 41 are skipped, `samples/firmwareSafety.test.ts` fails as before, and four that timed out on the busy machine (`core/library/browse`, `eda/geometryFindings`, `kicad/boardDrc`, `pns/PnsRoutingService`) pass alone — the worker host with a stand-in engine, the wire queue, the mesh decoder on a pooled Buffer, and the hexapod's wires given to a window as they are laid; rebased onto the motion sequencer's work, the type-check, the hexapod's tests, the MCP end-to-end run and the wire, worker and mesh tests were run again; before it, the OrcaSlicer step of brief 185 was run with the real OrcaSlicer 2.5.1, PrusaSlicer and KiCad given — the core, the profile reader, both slicers, the printer clients, the workshop, the build folder, the MCP end-to-end run and the window's models, on top of brief 196: 1,214 tests in 197 files, 1,211 pass, 2 are skipped, and `core/library/browse.test.ts` timed out on the busy machine and passes alone; and the slicers' and MCP tests once more with no slicer given, which pass; before it, the pose work of brief 175 was run on top of brief 196 with KiCad, Freerouting and clangd given: 1,731 tests in 340 files, 1,685 pass, 41 are skipped, `samples/firmwareSafety.test.ts` fails as before, and five that timed out on the busy machine (`core/library/browse`, `board/copperSize`, `board/routePath`, `eda/geometryFindings`, `pns/PnsRoutingService`) pass alone — what each joint carries, poses worked out from the one before, the pose layer telling only what changed, wires carried, the tubes' boxes, stretches and ray test; brief 195 on top of brief 194: the window's 456 tests pass and the type-check is clean; the hardware kinds and plain lists of briefs 193 and 194 were run on top of brief 192 with KiCad, Freerouting and clangd given: 1,694 tests in 333 files, 1,645 pass, 41 are skipped, `samples/firmwareSafety.test.ts` fails as before, and seven that timed out on the busy machine (`board/copperSize`, `board/routePath`, `eda/geometryFindings`, `kicad/boardDrc`, `mcp.e2e` (three), `pns/PnsRoutingService`) pass alone; the Bambu Lab and PrusaLink step of brief 185 was run with the real PrusaSlicer and KiCad given — the core, the printer clients over plain sockets and TLS, discovery, the slicer, the workshop, the build folder, the MCP end-to-end run and the window's models, on top of brief 192: 1,173 tests in 193 files, 1,172 pass, 1 is skipped; before it, brief 192 on top of brief 39's top bar: the window's 455 tests pass and the type-check is clean; the view cube of brief 190 was run on top of brief 189: the window's 455 tests in 85 files pass and the type-check is clean — the change is the window's alone, so the server's were not run again; the board as one component of brief 189 was run on top of brief 188 with KiCad, Freerouting and clangd given: 1,677 tests in 332 files, 1,632 pass, 41 are skipped, `samples/firmwareSafety.test.ts` fails as before, and four that timed out on the busy machine (`board/BoardRobot`, `board/routePath`, `pns/PnsRoutingService`, `recent/RecentProjects`) pass alone; the instanced part batches were run on top of brief 183 with KiCad, Freerouting and clangd given: 1,658 tests in 329 files, 1,614 pass, 40 are skipped, `samples/firmwareSafety.test.ts` fails as before, and four PCB tests that timed out on the busy machine (`board/copperSize`, `board/routePath`, `eda/geometryFindings`, `pns/PnsRoutingService`) pass alone — batches by module and look, the numbers of a batch when its parts change, an `InstanceSet`, the pose layer's matrices; before it, the printing work of brief 183 was run on top of brief 181 with the real PrusaSlicer 2.9.7 and KiCad given — the core, the window's pure models, the slicer, the hand-over to a stand-in printer, the MCP end-to-end run, the samples, the build folder, the workshop, the package and the settings: 1,149 tests in 188 files, 1,144 pass, 5 are skipped, `samples/firmwareSafety.test.ts` fails as before; print settings and what they refuse, each face turned onto the bed, an STL laid there, the fit by face, a calibration as one XY number, PrusaSlicer's profiles read and checked, parts sliced flat and on end, a part too large refused, the three printer interfaces and a folder — and the whole suite then: 1,625 tests in 325 files, 1,572 pass, 49 are skipped where a native tool was not given, `samples/firmwareSafety.test.ts` fails as before, and four that timed out on the busy machine (`mcp.e2e`, whose workshop test now has the time the real slicer takes, `board/copperSize`, `eda/geometryFindings`, `pns/PnsRoutingService`) pass alone; 1,604 tests in 322 files on 2026-11-19 with brief 181 on top of the Settings place — a board's module made from its PCB, components seated on both sides of a turned board, staleness (not by copper), holes moved and removed, a hand-made board adopted, the guards; the service that builds nothing while a window is in the PCB place, builds once on leaving and stores no Undo step; the sample's board — 1,567 pass, 37 are skipped, `samples/firmwareSafety.test.ts` fails as before; 1,587 tests in 320 files on 2026-11-19 with brief 180 — the settings table, a project's own settings and their file, the person's file and the agents' tools — 1,546 pass, 37 are skipped, `samples/firmwareSafety.test.ts` fails as before, four that timed out on the busy machine (`board/copperSize`, `board/routePath`, `kicad/boardDrc`, `pns/PnsRoutingService`) pass alone, and `board/BoardSheet` failed to load the store through the net labels — they take the setting as a prop now, and it passes; 1,523 tests in 311 files on 2026-11-19 on the branch of brief 166's S3g, before briefs 173–178 came in beside it, and brief 179 — sub-components in a bundle, KiCad natively too — 1,481 pass, 37 are skipped, `samples/firmwareSafety.test.ts` fails as before, and five that timed out on the busy machine (`board/copperSize`, `board/routePath`, `eda/geometryFindings`, `kicad/boardDrc`, `pns/PnsRoutingService`) pass alone; the workshop of brief 174 was run whole before briefs 175 and 176 came in beside it — 1,547 tests in 312 files: machines and what they refuse, whether a part fits, a calibration's arithmetic, the gauge and its STL through the kernel, the workshop across restarts, the MCP tools end to end; 1,510 pass, 37 are skipped where a native tool was not given, `samples/firmwareSafety.test.ts` fails as before, and three that timed out on the busy machine (`board/copperSize`, `board/routePath`, `eda/geometryFindings`) pass alone — and after the rebase onto them the type-check and the build, workshop, MCP and package tests were run again; 1,557 tests in 313 files on 2026-11-19 with brief 175 on top of brief 174 — structural sharing and the plain copy, the hierarchy of a part and the inside-set, wires laid and tested as jobs (also from shared memory), kept tubes, the menu's hierarchy rows, editor windows on a private server — 1,519 pass, 37 are skipped, `samples/firmwareSafety.test.ts` fails as before, and `core/library/browse.test.ts` timed out on the busy machine and passes alone (so did five PCB tests in the run before the rebase); 1,531 tests in 310 files on 2026-11-19 with brief 174 on top of brief 166's S3f — the five steps of the build plan, shops and bench work, the process checks and guides, a board's phases and bring-up, the assembly outline and written steps with their package file, apps by platform, the build folder's new layout, the MCP tools end to end, and the hexapod held to all of it — 1,494 pass, 37 are skipped where a native tool was not given, `samples/firmwareSafety.test.ts` fails as before, and three that timed out on the busy machine (`board/copperSize`, `eda/geometryFindings`, `pns/PnsRoutingService`) pass alone; 1,517 tests in 309 files earlier that day with brief 166's S3f — design blocks kept and placed — 1,477 pass, 37 are skipped, `samples/firmwareSafety.test.ts` fails as before, and three that timed out on the busy machine (`board/copperSize`, `board/routePath`, `pns/PnsRoutingService`) pass alone; 1,511 tests in 307 files earlier that day with brief 166's S3e — a component defined, placed and edited, KiCad natively too — 1,470 pass, 37 are skipped, `samples/firmwareSafety.test.ts` fails as before, and four that timed out on the busy machine (`board/copperSize`, `board/routePath`, `kicad/boardDrc`, `pns/PnsRoutingService`) pass alone; 1,502 tests in 305 files on 2026-11-18 with brief 166's S3d on top of brief 170 — KiCad's symbols and footprints read, KiCad's demo opened and its connections compared both ways, natively — 1,454 pass, 48 are skipped where a native tool was not given, `samples/firmwareSafety.test.ts` fails as before; `core/library/browse` timed out on the busy machine and `agentBoard.e2e` needs `ROBOT_STUDIO_FREEROUTING_DIR` to name the `2.5.0` folder itself, and both pass alone; 1,484 tests in 295 files earlier that day with brief 166's S3c — box symbols on four sides and turned connectors, KiCad natively too — 1,446 pass, 37 are skipped, `samples/firmwareSafety.test.ts` fails as before, and `kicad/boardDrc.test.ts` timed out on the busy machine and passes alone; 1,481 tests in 293 files earlier that day with brief 166's S3b — buses and 45° wires, KiCad natively too — 1,443 pass, 37 are skipped, `samples/firmwareSafety.test.ts` fails as before, and `kicad/boardDrc.test.ts` timed out on the busy machine and passes alone; 1,475 tests in 290 files earlier that day with brief 166's S3a — the rule check settings (KiCad natively too), directives, repeated channels — 1,437 pass, 37 are skipped, `samples/firmwareSafety.test.ts` fails as before, and `core/library/browse.test.ts` timed out on the busy machine and passes alone; 1,466 tests in 288 files earlier that day with brief 166's S2 — the frame and its placing, shapes, page order, ERC keys, groups and marks, bends dragged and wires broken, the menus, the MCP tools, KiCad's ERC and the page's items natively — 1,424 pass, 37 are skipped, `samples/firmwareSafety.test.ts` fails as before, and five that timed out on the busy machine (`core/library/browse`, `board/copperSize`, `board/routePath`, `kicad/boardDrc`, `pns/PnsRoutingService`) pass alone; 1,451 tests in 286 files earlier that day with brief 166 on top of briefs 164–165 — placing near a point, wire corners, notes, align, a part swapped, the menus, the notes in KiCad (natively too, KiCad 10.0.8) — 1,413 pass, 37 are skipped where a native tool was not given, `samples/firmwareSafety.test.ts` fails as before, and `core/library/browse.test.ts` timed out on the busy machine and passes alone; 1,431 tests in 281 files earlier that day with briefs 160–162 — the outline as a layer, the current layer's panel, the realistic 3D board, the sample's rounded carrier and test pads — all pass but `samples/firmwareSafety.test.ts`, which fails as before, and `kicad/boardDrc.test.ts`, which timed out on the busy machine and passes alone; 7 are skipped; the H1 acceptance gate passes with KiCad and Freerouting (DRC, unrouted and parity 0); 1,424 tests in 280 files earlier that day with the rest of brief 159 — pad mask and paste, the fabrication drawing, scoped rules, arranging components — all pass but `samples/firmwareSafety.test.ts`, which fails as before; 7 are skipped; the H1 acceptance gate among them, with KiCad and Freerouting; 1,398 tests in 270 files on 2026-11-18 with brief 158 — regions rebuilt when asked, region properties, the rule check, the fabrication outputs — all pass but `samples/firmwareSafety.test.ts`, which fails as before; 18 are skipped where a tool is missing; `core/library/browse.test.ts` and `board/routePath.test.ts` timed out on the busy machine and pass alone; the native router's tests pass with the rebuilt router, 8 and 10 layers included; 1,384 tests in 264 files on 2026-11-17 with the layer stack and the navigator's tree (brief 156) — all pass but `samples/firmwareSafety.test.ts`, which fails as before; 7 are skipped; `package/package.test.ts` timed out on the busy machine and passes alone, `pns/snapshot.test.ts` was put right during the run and passes; 1,370 tests in 261 files earlier that day with the silkscreen and mask and the mask's colour (brief 155) — all pass but `samples/firmwareSafety.test.ts`, which fails as before; 7 are skipped; `core/library/browse.test.ts` and `kicad/boardDrc.test.ts` timed out on the busy machine and pass alone; 1,355 tests in 257 files earlier that day with background work (brief 154) — 1,341 pass, 14 are skipped, `samples/firmwareSafety.test.ts` fails as before, and two that timed out or missed clangd in the full run (`kicad/boardDrc.test.ts`, `language/LanguageFeatures.test.ts`) pass on their own with `ROBOT_STUDIO_CLANGD` set to `.tools/clangd_23.1.0/bin/clangd.exe`; 1,339 tests in 254 files earlier that day with copper edited where it lies (brief 152) — 1,331 pass, 7 are skipped, `core/library/browse.test.ts` timed out on the busy machine and passes alone, and `samples/firmwareSafety.test.ts` fails as before; the H1 drag tests run where the native router is installed, and the via drag's own test had to learn that brief 151's stitching vias come first; 1,025 tests in 189 files on 2026-11-16 with the schematic's editing (brief 150) — 1,018 pass, 7 are skipped and `samples/firmwareSafety.test.ts` fails as before; 1,005 tests in 185 files earlier that day, with the library browser and the dimension drawing — 998 pass, 7 are skipped and `samples/firmwareSafety.test.ts` fails as before; 994 tests in 183 files earlier that day, with the fastener library — 987 pass, 7 are skipped, the same failure; 982 tests in 181 files earlier that day, with the bearing library and the library packages — 974 pass, 7 are skipped, the same failure; 938 tests in 174 files on 2026-11-15, with the standard library, surface-mount lands, the schematic's touch-connections and turned symbols on top of everything before — 931 pass, 7 are skipped, and `samples/firmwareSafety.test.ts` fails: its native C++ host build writes no log on this machine, the same before; run with `ROBOT_STUDIO_KICAD_CLI`, `ROBOT_STUDIO_FREEROUTING_DIR` and `ROBOT_STUDIO_CLANGD` pointing at the tools so their tests run; with the whole suite on a busy machine a few 5 s tests can time out and pass when run again): extensions — the commands and what they refuse, the package round trip, real programs started through the hidden host with awkward arguments, typed into and stopped, a batch script, the question before a first run and who it is remembered for, the archive there and back, the MCP tools and their approvals; clangd's protocol (references, symbols, rename across files and refusing the pin map, formatting, inlay hints, semantic tokens) and `search_code`; the JetBrains keymap (one meaning per key, which keys the place takes), who changed which line, popup matching, what a source file is to the robot, the serial monitor (with a stand-in process); several windows on one private server (sockets stand in for the windows, a recording shell for the desktop app: a place taken out, shared state, going to a place from another window, the agent's tools), the names of views and the remembered layout; the project package and the build folder (see their rows); what a source file holds, read for the Project place (C++ and Python); the hierarchy and joint commands, the standard groups and the input links in `src/core`; the rows of the outline (groups → sub-assemblies → parts); wires — their routes and the line laid through them, their length and kinds, a wire against solids (through, pressed, connections, settling) and the wire physics (length kept, hanging, too short, resting on a solid, going round one, the bend limit) and the one mesh of tubes they are drawn as; the real kernel (volumes against hand formulas, every template, every catalog module as a solid, inertia, interference volumes, STEP round trip); the EDA core on a small board (routing a crossed bus over two layers, the rule check finding hand-drawn copper that touches a foreign pad, Gerber and KiCad output); motions and inverse kinematics; an end-to-end run on a private server through MCP (hierarchy, a solid part, an agent being told about a collision it caused, a joint that jams); and the reference hexapod built from scratch and checked whole — standing in the physics engine, walking in it (distance, turn, lean and servo load asserted), walking without contact, wearing a cover that no leg touches with the joints of all legs moved together, its board routed and exportable. `npm run sandbox:web` starts an isolated server with no window (own data folder; `ROBOT_STUDIO_PORT` picks the port) for `http://localhost:5173/?port=<port>` in a background browser tab — the way to try a change without touching the owner's desktop (brief 46). `npm run sandbox` opens a second, isolated app window (own data folder, port 7811) for demos and screenshots. |
| Approvals | Agent requests that reach the real world — flashing a board, downloading a toolchain — wait for the person at the window to allow or deny them (`src/server/Approvals.ts`). The same action started from the UI needs no extra confirmation. |

`npm run mcp:smoke -- --demo` builds a complete small robot through MCP and asserts the
results (mate geometry, net naming, pin map, program flow, real compile, a compile error
pointing at the right line, checks, BOM). It passes.

**PCB v2 acceptance, brief 89 (2026-11-14).** The generated H1 now has 476 parts,
39 wires, eight mounted sourced carrier interfaces, 31 system nets, and checked
127-segment/one-via reference copper. Full native rerouting also passes with 123
segments/one via. Exact pads, NPTH, mating/header assemblies, current budgets,
source courtyard routing, local libraries and models reach the same native board.
Native DRC, parity, carrier/system ERC and engineering failures are zero. The
self-contained 67-file fabrication ZIP and STEP/GLB are in
`docs/verification/pcb-v2/`; model accuracy, assembly and fabricator conditions are
explicit. Hardware validation is false; some model details are dimensional envelopes
or nominal, and current Arduino cross-compilation was not available. The immutable
core acceptance passed 693 tests/one intentional skip in 124 files, typecheck and
isolated production build. Later concurrent UI/Build/Package changes have a separate
bounded typecheck/build record, not that full-suite claim. A subsequent privileged
MSVC run of the current firmware safety fixture passed all four cases; the earlier
restricted run described in the Tests row failed before creating its compiler log.
See `docs/verification/2026-11-14-pcb-v2.md` for exact source hashes and coverage.
The owner's existing 457-part project was not overwritten; open the sample to load
the new reference. The live window remains healthy.

**PCB rendering (brief 101, 2026-11-14).** The board canvas itself now uses familiar
EDA colors and fine outlines in 2D, and satin mask faces, FR4 edges, plated pads,
masked traces, local studio reflections and shadows in 3D. Actual copper, pads,
bores and component transforms are unchanged. CAD faces batch by material (the
Adafruit 815 model: 2,087 draws to 18 with identical bounds/triangles). Derived IDs
and corner marks are explicitly review artwork, controlled by `showReferences`;
native export remains the source of fabrication silkscreen. Source material colors
are preserved, and only exact substrate-envelope matches inherit a declared PCB
color. Detailed Pi/ESP32 and several other component interiors are still absent;
envelopes remain identified. Mockup: `docs/pcb-rendering-mockup-v4.html`.
Evidence: `docs/verification/2026-11-14-pcb-rendering-v4.md` (745 full-suite passes,
one optional skip; final rendering delta 122 passes; typecheck, isolated build,
live read-only smoke and dark/light 2D/3D browser inspection passed).

**Checked PCB routing (brief 105, 2026-11-14).** The Route tool now exposes
45/90/free legs, alternate bends, net-rule/custom widths, cursor grid, enabled via
destination, Back/Finish/Cancel and exact pad/track/via anchors. Upstream worker
checks preview candidate copper and gate atomic path commits, including net width,
clearance, holes, edges and all-layer through-vias. Existing defects are compared
by physical identity; revision/catalog/copper changes reject stale results.
Repeated in-place destinations and existing same-net through-vias are reused.
`check_pcb_path` / `route_pcb_path` match the UI, and routing preferences are shared
through `set_ui_state`. Project/catalog source changes cannot leave old diagnostic
markers on another board. This does not embed KiCad PNS or add pours/differential
pairs. Full checkout suite: 800 passed / one optional skip; final routing regression
set 42 passed, typecheck, isolated production build and live read-only smoke passed.
Evidence and limitations: `docs/verification/2026-11-14-pcb-routing-v5.md`,
`docs/pcb-core-capabilities.md`.

PCB placement padlock (brief 125, verified 2026-11-15): the small open/closed
icon beside Select/Route locks or unlocks all placed component positions on the
current board in one guarded command/Undo. It reflects actual saved locks, keeps
selection and routing usable, rejects stale placement snapshots and preserves
current native fill without moving copper or components. Actual locked/unlocked
mouse drags and both themes were inspected in an isolated web H1; the live
desktop's current workspace/project were retained. Evidence:
`docs/verification/2026-11-15-pcb-placement-lock.md`.

Native PCB Drag/Slide, units and Board Setup v2 (briefs 130–132, 2026-11-15):
actual KiCad DRAGGER powers connected track Slide, free-angle corner Drag and
multilayer via Drag, with native previews, source guards, final DRC/refill,
recovery, Cancel and one Undo per edit. Track free-angle Drag uses Highlight;
vias support Drag, not Slide. UI tools and `begin_native_pcb_drag` share the core.
One saved mm/mil/in preference converts PCB entry/readouts without rescaling
canonical mm/nm geometry or invalidating physical fill. Board Setup v2 was mocked
up first, has actual perspective via/stack leaders, stable pages and a native
caption safe area. H1 code/package/live use checked Drag and Slide copper:
129 segments, one via, current fill, zero opens/native DRC findings. Acceptance:
1,191 full-suite passes/one optional skip, 77 direct native proofs, typecheck,
isolated production build, 42 responsive/theme/unit layout measurements and
actual UI commit/Undo/rejected-Finish/correction/Cancel. Evidence:
`docs/verification/2026-11-15-pcb-drag-units.md`.

Native PCB Net Classes and visual Board Setup (briefs 127–128, 2026-11-15): named
board-local classes save explicit membership, min/preferred/max widths, clearance
and inherited/custom through-via dimensions. Actual KiCad PNS, native fill/DRC,
DSN/SES and portable outputs share those rules; lower global floors never replace
the per-net constraints. The enlarged Board Setup keeps a stable header/navigation/
footer across its six pages, with actual draft isometric stack and rule diagrams.
H1 code/package use Logic power and Control and data over 29 nets, retaining its
127 tracks, one via, native pours, keepouts and component locks. UI class edits,
CAS/Undo, both themes and fixed bounds were checked in a private web workspace.
Evidence: `docs/verification/2026-11-15-pcb-netclasses.md`.

### Not built yet (do not present these as existing)

- The top bar (brief 39): two rows taken because a pill grew stay two rows after it shrinks, until the window is resized (on purpose: the place under the bar does not jump twice). A window narrower than the places themselves — a browser tab under about 720 px; the desktop window is at least 1120 — lets them run past the right edge. Looked at in an offscreen window with the pills' words set from the page, not in the owner's window.
- Settings (brief 180): **nothing is kept on an account yet** — there is no sign-in; the person's settings are a file on this
  computer, marked `user` or `machine` for when they go to an account. Motion, Parts and Project have no settings of their own,
  so no page; most of what a place could let a person set is still fixed in its code (grid sizes, keys, colours of nets, KiCad's
  paths). The theme and how the robot is drawn are window state beside the settings, not rows of the table: a project cannot set
  them. There is no search across the settings, no import or export of them, and no reset of a whole page. A setting that
  starts a view (the pins a sheet opens with, Physics at the start of control mode) acts when the view opens, not on a view
  that is open. Opening on Home happens when the page loads, not when the server restarts. A folder is chosen with the desktop's
  dialog or typed in a browser; the Build place's own choice of folder is not written back. The settings page is in the main
  window only. Looked at in an isolated sandbox with events sent from the page, not in the owner's window.
- The remaining roadmap gates below. Delivered features are listed under Built
  and verified; executable firmware-flow graphs and hardware validation remain open.
- Manufacturing drawings are a first version. **Dimensions**: only the three overall
  sizes and the holes and round bosses (diameter, depth, place) — no radii, chamfers,
  slots, angles, distances between features, no thread call-outs; the sheet says so in a
  note and points at the STEP file. A hole that is square to none of the three views is
  on no table (the sheet and `get_drawing` warn). **Tolerances**: on round holes and
  shafts only — none on a length, a thickness or a distance; no geometric tolerances
  (ISO 1101), no datums, no stack-up across mates; ISO 286 letters d–h, js, k, m, n, p
  in grades 5–13 up to 500 mm, and of ISO 2768-1 only the linear table (not radii,
  chamfers or angles, not part 2). Nothing checks that a class is one the process can
  hold, nor that a hole and the shaft mated into it have fits that go together.
  **Views**: always main, plan, side, one section and an isometric view on one A3
  sheet — no detail or auxiliary views, no broken views, no choice of views by the
  person; the section is always cut square to the main view's up direction (a hole that
  runs along it is not sectioned); small features of a large part crowd at 1 : 2 (the
  hole tags of the hexapod's top plate touch); half the sheet is often empty. Roughness
  is written as "Ra 3.2", not as the ISO 21920 symbol on the surface. The dimension
  layout avoids nothing: a tag can stand on a line. **Files**: SVG, PDF and DXF R12;
  the PDF uses the reader's Helvetica (no embedded font, not PDF/A); no 3MF, no flat
  pattern of a bent part, no turning profile. The outline for a laser has no kerf
  allowance. No assembly drawing, exploded view or parts table. Tolerances are set by
  agents (and the general class in the part card): there is no way in the window to put
  a fit on a hole, and no drawing for a catalogue part drawn from simple shapes. The
  sheets were looked at as exported files and in an isolated web sandbox in both
  themes; no workshop has worked from one.
- Add-ons (brief 200): **one kind of thing so far** — a printer link; a machine controller, a file format, a slicer adapter
  or a calibration routine are each a key of the standard still to be added, and nothing of a mill or a laser is an add-on yet
  because nothing drives one. **A program, not a sandbox**: an add-on's code runs in the server's own process with its rights —
  the host contract is what it is handed, not what it is held to — and nothing is signed: the checksums guard against a damaged
  file, not against a publisher. Its code cannot be unloaded: taken out or updated, its drivers are replaced at once, but the old
  module stays in memory until the studio restarts. **No address is built in** and none exists: add-ons were installed from the
  folder beside the app and from a source served on this computer, never from a real https address or a GitHub repository;
  whether an installer ships that folder is undecided (there is no installer). An add-on has no dependencies and no native
  binaries (plain `.mjs` only), is read into memory whole (32 MB a file, 128 MB an add-on — a truly heavy one needs to be
  streamed to disk, as a slicer is), cannot depend on another add-on, and has no settings of its own beyond the fields its link
  declares. Sources are read when the Add-ons page opens or on refresh; nothing says by itself that an update is there. The
  window's part of an add-on is the declared fields only: no picture, no page of its own. An agent cannot add a source. What an
  add-on's `find` returns is held to its kind and to the local network, but its `send` is trusted with the printer's key. The
  slicers' adapters, PrusaLink, OctoPrint and Moonraker are still in the app (said in brief 200). The Add-ons page and the link
  form were tried in a Browser pane with events sent from the page and looked at by their geometry — the pane crops a wide
  window's picture —, not in the owner's Electron window.
- The Bambu Lab add-on's AMS and the bed plate (brief 185, its fifth step): **the AMS slots are typed in**, not read off the
  printer (its broker reports them; nothing listens), so a spool changed at the printer and not in the form feeds the wrong
  filament — the question before a send names the slot so that the person can catch it; one filament a file; slots 1 to 16 as
  plain AMS units number their trays (an AMS HT, an H2D's second nozzle and the external spool's own tray number are not
  handled); a material is matched by its name as the part and the slot write it ("PETG" is not "PETG-CF"). Feeding from the AMS
  is done by the maker's own start G-code: a file from a generic profile is told to the printer with the mapping and does not
  ask the AMS for filament, which the note says. `bed_type` in the print command stays "auto": the plate is the slicer's.
  **The plate** is OrcaSlicer's alone (PrusaSlicer has one bed temperature a filament), one of six names, the same for every
  part of a printer — not chosen per part or per material; nothing checks that the plate said is the plate on the bed; a
  printer whose maker names other plates (a glass bed) has no word for it. None of it has been tried on a printer.
- Slicing with OrcaSlicer (brief 185): **no file sliced with it has been printed**, on a Bambu Lab printer or any other. The **bed plate** is the studio's choice (the profile's own, else Textured PEI, else the first the filament takes) until the
  person says which plate is on the printer (the bullet on the bed plate below). **The AMS** is the Bambu Lab add-on's now (the
  bullet on add-ons below): one filament a file, fed from the slot said to hold the part's material. The file sent is still our own
  wrap of the G-code, not OrcaSlicer's own project file with its thumbnails and slice info. OrcaSlicer says nothing while it
  slices (no progress), and on Windows gives no warnings (its `result.json` is Linux-only): what the Make sheet shows as warnings is
  its error stream. The profile files are read in OrcaSlicer 2.5's format alone: an older OrcaSlicer (JSON trees) or a later
  format is said to be unreadable, and its printers are then not offered. The generic profile is PrusaSlicer's: with OrcaSlicer
  alone installed, a printer without profiles is not sliced. It lays a part on the bed itself (arrange): where on the bed is its
  choice, and a P1S's excluded corner is not kept clear by its command line (its issue #15971). The window installs it on Windows
  x64 only. Which slicer a printer uses is chosen per printer, not per part.
- Slicing (briefs 183, 185): PrusaSlicer, and since the same day OrcaSlicer (the bullet above). A printer without its maker's profiles is sliced with a **generic profile that is
  tuned to nothing**: speeds, accelerations, retraction and cooling are PrusaSlicer's defaults and its filament template's, the
  bed is a rectangle with its origin at the front left, one extruder, 1.75 mm filament unless the template says otherwise — safe
  to try, not what the maker would ship; no file made so has been printed. **Not reached at all**: resin (SLA) printers; printers
  that print only their maker's own format or over their own network protocol (FlashForge …). A Bambu Lab printer is reached
  (its link is built) and, with OrcaSlicer installed, sliced with its maker's own profiles; without OrcaSlicer it gets a generic
  profile's G-code. No such printer has run either. A printer's maker profiles are found only when its name holds the
  model's name as PrusaSlicer writes it and its bed agrees: another spelling, or a printer PrusaSlicer does not ship, stays
  generic (an agent can still choose). Further maker profiles are not fetched from PrusaSlicer's online repository.
  **One piece to a file**: no
  plate of several pieces or parts, no copies, no arranging — six tibias are six prints of one file. **One compensation number**:
  a calibration that wants holes opened and outsides moved by different amounts is met half-way (said, not hidden); which of
  the two to favour cannot be chosen, small holes are off by more than the mean, and nothing compensates a single hole. The
  part's settings are seven numbers — no seam, ironing, variable layers, per-region settings, modifiers, colour changes, or a
  second extruder; anything else is the print profile's. Supports are PrusaSlicer's automatic ones: no painted or placed
  supports. The orientation is one of six faces — no free angle. Nothing checks that the face a part names can really be
  printed that way, or that the supports it says are enough: PrusaSlicer's warnings are passed on, and it warned of none of the
  hexapod's parts. The G-code is not drawn (no layer preview), and a result is kept only until the app closes (the file stays).
  The slice does not correct the part's estimated mass (the coxa bracket: 20 g estimated, 37 g sliced with its supports).
  The build folder does not take the G-code. The window installs PrusaSlicer on Windows x64 only (elsewhere it finds one that
  is installed). A printer's profiles are checked when they are saved, not again when PrusaSlicer is replaced by another
  version. PrusaSlicer is AGPL-3.0 and is downloaded by the person, never shipped inside the app. **No part sliced here has
  been printed.**
- Hand-over to the printer (briefs 183, 185): **never tried against a real printer** — PrusaLink, OctoPrint and Moonraker were
  answered by a stand-in written from their documentation; PrusaLink's own specification names digest authentication, and the
  API key header used here is what PrusaSlicer itself sends — unproven here. **Bambu Lab is built from what open programs do, not
  from a specification**, and against stand-ins: not known are whether its FTP takes a file outside Developer Mode on newer
  firmware (the sources disagree); whether a print began — its broker's reports (`device/<serial>/report`) are not read, so no
  error, "busy" or progress comes back, and a dropped command looks like a sent one (the note says so); whether every model takes
  a 3MF that holds nothing but the G-code (no thumbnails, no slice info); and whether it prints a generic profile's G-code well
  (no Bambu start sequence, no AMS, no bed type, one spool as loaded). The A1's plain-data fallback and the TLS 1.2 cap are as
  bambuddy reports those models, untried; a file is stored in the card's root under the slice's name, replacing one of that name.
  A printer that only its maker's cloud may command is not reached. Not there: Bambu Connect and Prusa Connect or any other
  cloud, a serial or USB cable, Duet, Repetier, FlashForge's and Creality's own protocols; watching a print (progress,
  temperatures, a camera), pausing or stopping one, a queue. Found on the network is only what announces itself — PrusaLink,
  OctoPrint and Moonraker by multicast DNS, a Bambu Lab printer by its notices, which need port 2021 or 1990 not held by its
  maker's own program and a firewall that lets them in; another printer's address is typed. A key or an access code is kept as
  plain text in the data folder of this computer. A folder link copies the file and says nothing of whether the card was then put into the printer.
  The window's "Send and print" asks no second question.
- The Make sheet and part pictures (brief 203): a part's picture is drawn once per module and solid for the session — a reload
  draws them again (a list of fifty parts is fifty renders of a few milliseconds each), and it always looks from the front-right,
  so a flat part seen almost on edge reads thin (the cover line). A bought part's picture is its catalogue shapes, not a photo of
  the product: no product photos ship, only the pictures a project gives its parts. The machines are drawings, the same for every
  printer: no picture of the person's own machine. The path's Files step is done once the make files were written, and does not
  know whether the design changed since. One part of a shop is open at a time; there is no selection of several parts, and Export
  ▾ saves one file at a time (it needs the desktop window; "Export make files" writes them all). Looked at in an offscreen
  Electron window and the Browser pane with events sent from the page — not with a real mouse in the owner's window.
- Workshop: machines and calibration (brief 174): a machine is a few numbers — no bed shape other than a box, no margin for a
  skirt, clamps or a laser's frame (a part that only just fits is said to fit), a box turned by quarter turns only (not laid
  across a bed's diagonal), and nothing of speeds, temperatures, tools, spindle or a laser's power. "Upright" is a warning: the
  studio cannot tell whether a part can really be printed standing. The fit is told with the build, not as a design issue, so
  an agent's change is not answered with it at once — it reads get_build_plan or get_workshop. A calibration is one number
  for holes and one for outsides in the slicer (their mean): a slicer that takes more is not served, small holes are off by
  more than the mean, and nothing applies it — no file is compensated, and no check yet asks whether a toleranced hole would
  come out within its limits. Only printers are calibrated (a laser has its kerf as a number, typed in). The gauge is one
  size, for FDM; it does not measure Z, bridging, overhangs or flow. Nothing checks an agent's estimate against anything. The
  workshop is per computer and is not exported with a project; it has no Undo. Machines are not chosen per part — a shop's
  parts all go to one machine — and a workshop with two printers does not split the parts between them. The Workshop dialog
  was tried in an isolated web sandbox with events sent from the page, at 1280 px, not in the owner's Electron window;
  "Save the gauge" was tried through MCP and the tests, not through the desktop's save dialog. No gauge has been printed.
- Shops and process rules (brief 174): the rules are text for people and agents; only four are checks, and those look at
  what the part *says* (its tolerances, threads, steps and stock), not at its solid — walls, overhangs, bridges, corner
  radii, pocket depths, bend distances and hole sizes that no tolerance or step names are not measured (the kernel would
  have to: roadmap item 19, gap 2). A heat-set insert is a step in words and a hole modelled at the insert's size: it is
  not a part of the catalogue, so it is not on the shopping list and its screw mates onto the hole, not into a thread. The
  insert table is one maker's. Nothing estimates print time, filament length, machining time or cost; a shop has no
  capacity or queue; parts are not nested on a sheet or arranged on a bed. Bench tools are named only where the design
  types them (taps from threads, reamers from fits, drills from named holes): a press, a soldering iron or a countersink
  are in the step's words.
- Circuit boards in Build (brief 174): "Test" is a checklist from the rails and test points — no expected voltages (a rail's
  name is all it knows), no currents, no functional test, no programmed self-test, and nothing records that a board was
  ordered, soldered or tested (the dots say what is *ready*, not what was *done*). How a part is mounted is told from its
  pads and its category: a module is assumed to sit on headers. The parts list and positions are still our own CSV. The
  fabrication files in the build folder are the quick ones; KiCad's full package with its checks is written from the PCB
  place. With KiCad missing, a board that needs it stops the export of the boards step (the steps before it are written).
- Assembly steps (brief 174): written by agents — the window shows them and has no editor; steps have no pictures, no
  exploded view, no torque or thread-locker fields (they are words in the text), no sub-steps, and are not played as an
  animation of the model. Nothing checks that a step can be reached once the earlier ones are done, or that the screws a
  step needs are named (fasteners are listed in the kits, not held to a step). The derived order follows the hierarchy,
  which is not always the order of building (the hexapod's cover is a child of its body and so comes before its legs).
  The guide is a text file, not a PDF. The hexapod's twelve steps were written from the model, not from a build.
- Apps by platform (brief 174): the three platforms are labels — the studio does not build an Android or iOS app, run a
  web server or deploy anywhere by itself: a build or a deploy is the app's own script on this computer. There is no
  target to choose (which server, which phone), no credentials store, no log kept of a deploy, and still one job at a
  time. The example server and phone apps of the sandbox are not in the sample: the hexapod has only its remote.
- Build: no prices, shops or order links (the catalogue has none — the list says what and
  how many, not where); no 3MF among the make files (each part's drawing, and a laser-cut part's DXF outline, are
  written since brief 137); the board's assembly files are our
  own CSV, not a given house's template (JLCPCB's BOM / CPL columns); a compiled program
  goes into the export only when it was compiled in this session from the code it has now
  — Export does not compile; the window learns of an export an agent made only when the
  place is opened again; the folder chosen is not remembered across restarts; uploading
  through a programmer that is not a USB cable, and any maker's tool, were not tried — no
  catalogue controller needs one; the PDF list and printing were looked at as a picture
  (ImageMagick) and in a web sandbox, not printed on paper, and not in the owner's
  Electron window; nothing tracks what has been done (bought, printed, ordered, soldered).

- Apps & tools (extensions, brief 133): **agents add and change them; the window only runs and
  removes** — there is no dialog to make one, to edit its buttons or to add a file by hand. Its
  files are not listed or edited in the Code place (the Project place shows them, read only; a
  JavaScript or HTML file is shown without colours), have no language server, and are **not in
  the undo history**: Undo brings back what an extension is, not an older version of a file. An
  extension that is taken out leaves its folder in the project folder until somebody deletes it
  (or the agent passes `deleteFiles`); files in that folder which the extension does not list are
  never touched, so they can lie beside the listed ones. **One job at a time**: a control panel
  left open blocks Run, Deploy and every other button until it is stopped. A program's window is
  the program's own — it is not embedded in the studio, and the studio does not know when it is
  ready. An extension gets the project folder (`ROBOT_STUDIO_PROJECT`) but no address of the MCP
  server and no say in the design; an agent cannot open one step of Build for the person
  (`set_ui_state` only goes to Build). At most 2000 files per extension and 256 MB for all the
  extensions of a project together (the exported zip has to open again), so an
  operating-system image is not kept in the project — its extension fetches or builds it. The
  build folder takes an extension's files as they are (brief 174), without its picture. `.sh` needs a `sh` on the
  PATH and `.ps1` PowerShell; a batch script is given plain arguments only. The yes that lets an
  extension run is for its folder, not for its content: after it, a changed file runs
  without a new question (an agent's own `run_extension` asks every time). Nothing checks that an extension's description is true. Opening a file
  ("open") needs the desktop app. The hexapod's remote has **never driven a robot** (none is
  built), and its window was not opened in testing (brief 46) — its lines and its key logic were
  run. The place was looked at in an isolated web sandbox with clicks sent by element, not in the
  owner's Electron window; `.js` there ran on Node, in the desktop app it runs on Electron's.
- Physics: standing, a motion (`simulate_motion`) and the live drive in Controls are
  simulated — **on a simple model.** Parts are boxes of their size and mass that touch
  the ground but not each other (a leg can pass through a leg); the servos are ideal
  position actuators with the stall torque of the catalog (no speed limit, no backlash);
  there is no stepper actuator and no IMU / camera simulation; the standing analysis
  runs in the server's thread; the robot is simulated where it is modelled, so a pose
  whose feet are off the ground "falls" by that distance. The live drive always starts
  from the pose all joints call 0, and its worker thread (`sim-worker`) exists only
  after `npm run dev` was restarted — until then it steps in the server's thread.
- The hexapod's cover: only the top is covered (the owner asked for no more), by one shell
  218 × 132 mm — it has not been printed, and a bed smaller than that needs it cut in
  two; it comes off with four screws (no clip or hinge), and it has no opening for a
  switch, a plug or a status light; whether it shades the camera is worked out from the
  model's numbers, not tested; the test of combined poses moves all legs alike (eighteen
  poses), not every leg by itself; the cover is a box of its size in the MuJoCo model
  like every part. In the owner's open project the cover's standoffs are mated onto the
  board's screw holes with `flip` — the board module saved there has no `cover_post`
  ports, which the sample's has; the pose is the same.
- Standard groups:
  `min_bend_radius_mm` is what the wire physics bends a wire by, no more (a hose is not
  simulated as a hose); the Parts place and the BOM are not split by group; the view
  of the groups and what is unfolded in the outline are not remembered across restarts;
  a sub-assembly dragged in the outline keeps its place in every group (it has no group
  of its own).
- Wires: their physics is a relaxation on a grid, not a simulation in time. The solids
  are grids of 1.5 mm cells, so a wire lying against a part may sit up to about 0.75 mm
  into it (the check allows for that) and very thin features are coarse; wires do not
  touch each other or the ground, have no weight in the MuJoCo model, and no inertia (a
  wire settles, it does not swing). Laying costs about a millisecond a point of wire — the
  hexapod's 39 wires two seconds of one thread, 387 long ones three minutes — shared out
  between up to four threads a portion at a time; what was laid is kept in memory only, not
  across restarts: a restarted app lays every wire again. While a pose is
  changing the wires are not laid at all: they are carried by their ties, so a slack
  wire keeps its shape until the pose is still, and a motion that plays shows them that
  way throughout. A wire's automatic length adds up what each joint it crosses
  needs by itself: with several joints at their ends at once it can still be a few
  millimetres short — with all 18 joints of the hexapod at one end of their travel its
  tibia leads are 2–8 mm short, at the other end they cross the web of the hip bracket
  (the check says so in that pose; not asserted). The check after each change is in the
  pose the robot stands in; a motion is checked on request (`check_wiring` with
  `motion`), joint travel not at all. Not there: flat cable as a kind (every wire is
  drawn round; the camera's ribbon is missing), wires in the parts list (no cut list by
  kind and length), which nets a wire carries, a colour of its own, laying or re-tying a
  route in the window (routes are laid by agents and by the sample's code — the window
  shows, selects, hides, deletes, re-sizes, re-lengthens and settles a wire), dashes
  that run or any other animation of a wire (nothing is animated yet; the dashed look of
  briefs 70 and 71 was replaced by solid tubes, brief 72), ends of a tube that are closed
  (they are open: they sit in a plug or a part), a wire thinner than a pixel that stays
  visible when the view is far away. Wires made
  before brief 58 keep their ids (the owner's hexapod has CB1–CB23; new ones are W…).
  The wires were looked at in an isolated web sandbox, not in the owner's Electron window.
- Settling a wire mends a route, it does not design one: it adds ties where the line the
  wire was laid along is in a solid in the pose the robot stands in, each on the solid it
  ran through; it does not shorten a detour, tidy wires into a harness or look at other
  poses, and in a place shut in on every side it gives up and says what is left. A wire
  whose route is clear but which still lies in a solid (too much slack, too little
  length) is not mended by it: that takes a tie or another length.
- How the robot is drawn (brief 135): **Realistic is a lit view, not a renderer** — one key light with a soft shadow map (2048 px, blurred), ambient occlusion in screen space, reflections of a studio made of light panels; no ray tracing, no reflections of the robot in the floor or in itself, no depth of field, and it is only as detailed as the model (catalogue parts are still simple shapes). It draws the scene three times (shadows, colour, normals) and was not measured: on the hexapod it was fluent in the sandbox, a much larger robot or a weak GPU may not be. Its ambient-occlusion pass overrides a method three keeps to itself (`SolidAO` in `three/Studio.tsx`): look at the realistic display after upgrading three. The Home page's picture of a robot is taken without it. **Wireframe** is see-through: there is no style that hides the lines behind a body. A catalogue part's edges are worked out from its simple shapes (turns sharper than 30°), not from an exact solid; the wires are their tubes drawn flat and faint, not centre lines. **Isometric** is the parallel projection from where the view stands — there is no button for the corner view or for top / front / side (the axes gizmo turns the view); dragging a joint by its body, the Shift-drag of a limb and the gizmo's handles were not tried by hand in it. The Details panel's picture of a part, the Parts place's preview and the PCB's 3D board keep their own look; the styles have no keys; the bar's icons are not in control mode (it draws what was chosen). Looked at in an isolated web sandbox with events sent from the page — not in the owner's Electron window, and `capture_view` of a realistic view was not taken there.
- The view cube (brief 190): no small cube kept in a corner of the view (the axes stay there; the cube is on Ctrl held, Ctrl+Space
  and in the bar's dropdown); with something selected Ctrl is the selection's and holding it brings no cube; no way round its regions with the keyboard (Ctrl+1 … 8 and the menu's items are the keys); its size is a share of
  the view, not the robot's, and it stands round the point the view looks at, which after a pan is not the robot's middle; the
  wheel over the large cube's faces does not zoom; it rolls nothing — the view keeps +Z up, so from straight above it turns only
  about the vertical, and a drag down from there does nothing, as the orbit. Tried with events sent from the page in a sandbox,
  not with a real mouse in the owner's window.
- The keys of the 3D view (brief 144): not SolidWorks' Alt+arrows (turn in the plane of the screen: the view keeps +Z
  up, so it cannot roll), Ctrl+B / Ctrl+R (the studio rebuilds and redraws by
  itself), Enter (repeat the last command), the selection filters, nor the keys of sketches and drawings (the window has
  none). The keys cannot be changed by the person. Paste puts the copies beside the originals, not at the pointer, and
  copies neither the mates nor the wiring between the copied parts (a sub-assembly copied whole keeps its mates); what
  was copied stays in the window that copied it — another window or program does not get it. Tab hides parts, not wires
  (they are one mesh); Shift+Tab shows each part as an Undo step of its own. Normal To knows a picked face only while
  Pick faces is on. Tried with key events sent from the page in a sandbox — not with a keyboard in the owner's Electron
  window, and not in a browser tab where Chrome keeps keys of its own (Ctrl+1 … 8 switch its tabs).
- Standard fasteners (roadmap item 20): **sizes, not strength** — no property classes or materials (8.8, 12.9, A2-70), and
  nothing checks a screw's load, its preload, how far its thread engages or whether it is long enough for what it clamps: a
  screw that is too long is found only as a clash. Not there: fine and inch threads, threads under M1.6 and over M24; pan,
  cheese and raised heads, Torx and cross drives, low socket heads (DIN 7984, DIN 6912), flanged screws and nuts, shoulder
  screws, self-tapping screws; all-metal lock nuts, square, cap and wing nuts, heat-set inserts (a made part's route names an
  insert in words) and T-nuts; spring and serrated washers; E-clips, spring pins, taper pins, split pins, keys; standoffs as
  a library (the catalogue's M3 ones are written by hand). A set screw's point is its family's name and a drawn taper: the
  dimensions of the point itself are not held, and ISO 4027 / 4029 rest on the table of ISO 4026. A part is drawn at one size
  — a head at its largest, a washer at its nominal thickness — with no tolerances, no thread form, no hexagon in the socket
  (a round hole), no lugs or gap on a retaining ring; a ring's load capacity is not held; mass is estimated, in steel. **The
  third reading does not cover everything** (section 2b; `library/mechanical/fasteners/README.md`): the head and socket of
  eight sizes of ISO 4762, ISO 4017 M3.5, six sizes of ISO 4032 / 4035, rings over 150 mm, the nominal lengths of ISO 8734 and
  the thread table are the transcriptions' alone; the scanned standards were read by eye from page images, their length
  ranges as stepped lines; the editions read are not the newest for ISO 4017 and ISO 10642; and for retaining rings the third
  reading is two makers' catalogues, not the text of DIN 471 / 472. Nothing proposes the counterbore or countersink a screw
  needs, puts a washer under a head, picks the length for a stack or adds the fasteners of a joint in one step — an agent
  places each and mates it. In the window there are no filter fields for thread and length (agents have `find_fastener`),
  the Add list stops at 250 rows, and the catalogue's 117 popular fasteners make its list long. The LGPL share of the tables
  is bundled into the app like the other libraries (brief 148, open point 4). Looked at in an isolated web sandbox with
  clicks by element — not in the owner's Electron window.
- The library browser and the dimension drawing (brief 149): the drawing is a **catalogue sketch, not a manufacturing drawing** — nominal sizes, no tolerances, no thread form, no chamfers or radii; it
  writes the sizes that tell one part of a table from the next (not a countersunk head's angle, a socket's width and depth, a bearing's chamfer, a ring's lugs), and for a part no table
  describes only its overall sizes; it is drawn from the simple shapes, so it is as detailed as they are (no balls or cage in a bearing, a tapered bearing as rings, a round socket).
  No drawing for a part built beside its axis or of turned pieces — rod ends, pillow blocks, motors, boards, extrusions — and no second side view. A standard board component shows its
  footprint without sizes written on it. The drawing is not saved as a file from the window (an agent gets its SVG), and is not in the Details panel, the Parts place or the Project
  place. In the 3D picture a part under about 10 mm stays small (the shared preview frames no closer than a 30 mm sphere; the Parts place, whose preview it is, is being reworked by
  another agent). A group shows 250 rows at most (a search narrows it), one group is open at a time, and there are still no filter fields (bore, thread, length). A group of board
  components lists one typical value per package: any other value is made in Schematic → Add or with `standard_component`. The browser is in the Robot place's Add dialog only (the
  Schematic's Add keeps its own picker). An agent cannot open a library in the person's Add dialog. Looked at in a hidden offscreen window with clicks sent by element, 1280 × 800,
  both themes — not in the owner's Electron window, not in a narrow window, and not with a real mouse.
- Standard bearings and library packages (brief 148): of mechanical libraries there are bearings and fasteners (the bullet
  above) — no keys, belts, pulleys, gears, springs or seals yet. Of bearings, not there: inch sizes; bores over 200 mm; 15° and 25° angular contact; spherical roller,
  four-point, double-direction thrust and mounted (pillow block) units beyond the catalogue's KP08; tapered bores, snap-ring
  grooves, clearance and precision classes, cages — a maker's suffix is understood and ignored. Whether a size is made
  shielded or sealed is taken from one catalogue (NSK's); the 64, 67 and 160 series are open only for that reason, and the
  5200 / 3200 series too. Load ratings, speeds and masses are **one maker's figures** (named in each part) and nothing
  computes a bearing's life or checks a load against a rating. A shielded cylindrical, needle or tapered bearing does not
  exist here; a BK's ratings are its HK's. A bearing is rings in its envelope: no balls, no cage, no chamfers — the realistic
  view shows a ring. A rod end's shank is a plain cylinder and its female body a guess at 1.5 × the thread; a square flange
  has no holes drawn. Linear bushings are THK's alone, written with UU on THK's note that seals are ordered so. No fit is
  proposed for a bearing's seat (set_tolerances has to be told), and nothing checks a housing bore or a shaft against the
  bearing mated into it. The search is by words and designations: no filter fields for bore or type in the Add dialog (agents
  have `find_bearing`), the list stops at 250 rows, and a part of the library is not in the Parts place. **Packages**: no
  address is built in — there is nowhere they are published yet, so the Libraries dialog starts with no source; **never
  fetched from a real https address** (a source on this computer, in tests and a sandbox); no signature or checksum — a
  package is trusted as far as its form and its parts check out, and its *numbers* are not checked against anything; no
  dependencies between packages, no downgrade, no automatic check for updates (sources are read when the dialog opens); a
  new *type* of part needs the app, so a package cannot bring fasteners until the app makes them; an added electrical package
  can extend the three families only. Packages are per computer (the data folder), not per project: a project opened
  elsewhere has its own copies of the parts it uses, but cannot add more of that library there. Removing a library while
  another window has its Add dialog open is not tried. The makers' catalogues carry notices against reproduction: whether
  their ratings ship is an open point for the owner (brief 148). Looked at in an isolated web sandbox with clicks by
  element, at 1280 px in both themes — not in the owner's Electron window, and not in a narrow window.
- Standard board components (brief 134): the library holds resistors, capacitors and inductors only — no LEDs, diodes,
  transistors, crystals, fuses, ferrite beads, potentiometers or connectors, and no mechanical library yet. It does not
  know whether a maker sells a combination (10 µF / 50 V X7R in 0402 passes), nor an inductor's current, a capacitor's
  ripple or ESR, temperature ranges or prices: a standard part is generic and says so. Ratings are listed for resistors
  only. The 0201 size and DIN 0411 are left out (section 2b, `library/README.md`); one lead pitch per axial size; the
  heights of beads, drums and chip inductors and the voltages offered for discs and beads are typical, not read from a
  datasheet. **The 3D body is drawn from the package's dimensions** (KiCad's STEP model is recorded by name, not
  shown or exported), and it is counted among the board's unverified bodies. **The silkscreen** reaches the 2D board
  and the native KiCad export, not the 3D board, the locally written Gerbers, or a polarity mark of our own. The local
  Gerber writer flashes a rounded land as a plain rectangle (the native KiCad package has the rounding). Pads are
  the footprint's own: there is no density level to choose, no hand-solder variant, no paste reduction, no thermal
  relief. A standard part cannot be re-valued in place (another value is another part: add it and remove the old one)
  and is not in the Robot place's Add dialog, the Parts place or the PCB's tray search — only the Schematic's Add and
  the agents' tools make one. Its small picture is on the sheet and in the picker, not in the Details panel, the
  parts list or the KiCad export. Nothing checks a capacitor's rated voltage against the net it sits on, or that a
  polarised one is the right way round. A footprint with more than two pads cannot be converted yet. The Add dialog
  and the sheet were looked at in an isolated web sandbox in the dark theme at one width; the light theme and a narrow
  window were not looked at. No board with these parts has been routed by Freerouting or the native router, and none
  has been made.
- Turning symbols (brief 138): two-terminal standard symbols and, since brief 166 (S3c), connectors turn — a module's box,
  a motor and a battery keep upright (a box's pins can stand on its four sides instead); a box is mirrored left for right
  only (brief 150: no turn, no top-to-bottom mirror), a motor or a battery not at all. A lying symbol's writing is stacked under it (designator above,
  value, two caption lines and the picture below), which takes more room than Altium's one line. In KiCad the turned
  symbol is exported as it is drawn, but its reference and value are placed by the converter, not where the sheet
  writes them. Several selected symbols turn each about itself, not as a group. R was not tried in the
  middle of a drag. The reference hexapod's sheets show no turned symbol yet (its resistor R1 still stands). A wired
  pin that comes to rest on another net's wire by a turn or a drag is left on its own net — it *looks* joined without
  a dot, and since brief 150 the sheet marks it and `get_schematic_sheet` lists it as a finding.
- Tabs and switches (briefs 140, 142): the app's tabs (`ui/Tabs`) are used by the Details panel and the Schematic's Add dialog only — the PCB's dialogs (Manufacture, Board setup), the parts panel of the pills (InsightPanel) and the Code place's popups still draw tab rows of their own (the last two now with the raised look of a switch). The raised look was given to every switch found by its selected style (segments, dock tools, toggled icon buttons, chips, the PCB's view switch and canvas tools, the System Overview's filter, the tolerance classes, the Problems window's scope); a switch drawn some other way may still have the old pale fill. The Robot Add dialog's catalogue cards, list rows and tree rows keep their selection colour: they are selections, not switches. The picker was looked at in an isolated web sandbox with clicks by element, both themes at 1100 px and in a 640 px window; not in the owner's Electron window.
- Brief 166, what its first step left open (the rest of the list is `docs/schematic-feature-plan.md`, S2 and S3): **notes** are
  plain text in one size and the mono font — no bold, sizes, colours, links or pictures; their box is estimated from the
  characters, a note is not copied with symbols, not selected by a box or with others, not in the PDF/SVG of the window's own
  drawings (only in what KiCad exports) and not on the device views; KiCad gets the frame as a rectangle, not a text box. **The
  wire with corners** keeps its corners only when it ends on a pin — ended on a wire or a label, the run is routed; once stored,
  each corner is a bend that can be dragged (S2). **Connect to** lists at most eight supplies, and only for a
  pin on no net: joining a wired pin to another net is done by connecting the two (it merges them, as Altium's power port
  would). There are still no power ports or net labels as objects of their own, no buses, no 45° wires.
  **Change value** is for standard resistors, capacitors and inductors; a
  catalogue part has no "another value" (a swap over MCP takes any module of the same kind). **Align** moves by the symbols'
  bodies, snapped to the grid, so edges of symbols whose bodies are off the grid line up to within half a step; pins it brings
  onto a pin or a wire are not joined (the sheet marks them). **Find** looks at designators, names, values and net names —
  not at pin names or notes. The menus were tried with the Browser pane's clicks in a sandbox, not with a real mouse in the
  owner's Electron window.
- Brief 166's step S3g left open (brief 179): a part's boxes stay on its page — a box cannot go to another page; in KiCad a split part is one
  symbol with several boxes, not KiCad's units (U1A, U1B), and the boxes' names are not written there; a box cannot turn (boxes never
  do) nor be mirrored alone; a schematic opened from KiCad gets its units in a row, not where KiCad placed them; the component editor
  (S3e) does not split — Sub-components… does, for any box; no unit of KiCad's alternate (De Morgan) drawings.
- Brief 166's step S3f left open: a placed block is a copy — no link back to the kept block, so changing the block reaches no project
  it was placed in, and a placed block cannot be updated from it (Altium's device sheets, KiCad's linked blocks); blocks are kept on
  this computer, not in a project's package and not shared from a library address; notes, lines, buses, frames and directives of
  the page are not saved with a block (only symbols, connections and drawn wires); a symbol edit (S3c) of a catalogue module is not
  carried; a block placed at a point is put there as Ctrl+V puts a paste, not moved clear of what lies there (placed with no point,
  it goes right of the page). A block holds one page's worth: no hierarchy of blocks inside blocks. KiCad's design block libraries
  (.kicad_blocks) are neither read nor written.
- Brief 166's step S3e left open: a component is a box of its pins — no graphics of its own (a gate, a transistor's shape, an arrow
  inside), no hidden or stacked pins, no units; its footprint is one of KiCad's libraries' or the project's own `fp-lib-table`'s,
  never drawn here from nothing (no pad editor, no footprint wizard), and a pad with no pin is left off the board (give it a pin);
  a pin's number is its id, so renumbering a wired pin takes it off its net; a component is the project's own — not kept in the
  person's library across projects from the window (an agent's `define_module` scope "library" does that); no 3D body but a
  block, no picture of its own until one is given (Picture and title…). The pasted list is read line by line — a table across two
  columns of a datasheet (pins 1–8 beside 9–16) is read as it is laid out, not by number.
- Brief 166's step S3d left open: a chip of several units is one box — its units cannot be placed apart (an op-amp's A on one
  page, its B on another), and a part's alternate (De Morgan) drawing is not read. A KiCad footprint is taken only when every pad
  is one the studio's model has: a custom pad, a slot, an offset drill or a pad turned by an odd angle is refused, and the part
  keeps its symbol without pads; its 3D body is a block of the footprint's size, not KiCad's STEP model. Opening a `.kicad_sch`
  takes the connections, the symbols and their places, not the drawing: wires, junctions, where labels stand, text, graphics,
  buses and the title block are not taken over (the studio draws each net again), nor net classes, ERC settings or the board
  (`.kicad_pcb`); a symbol's mirror and a box's turn are not taken; parts without pins (mounting holes, logos, fiducials) are left
  out and named. A project's own symbols are read from the schematic's copy, and footprints from its `fp-lib-table` only: the
  person's global footprint table (`easyeda2kicad:` …) is not read, so those parts have no pads. A design is opened once, as a
  copy: nothing goes back to KiCad, and opening it again makes another project. KiCad 9 or newer must be installed. The Open
  dialog's KiCad choice was not tried in the desktop app (the web sandbox has no file dialog); `open_project` takes the same path.
- Brief 166's step S3c left open: the **symbol editor** arranges the pins a module has — it does not add, rename or remove
  pins, change a pin's kind, or draw a symbol from nothing (agents define a module with `define_module`); pins are moved with
  ↑ ↓ and a side, not dragged on the preview. Top and bottom pins are evenly spaced from the middle, not placed one by one;
  no gaps or groups within a side. A box is still never turned (its writing would stand on end); a device's drawing neither.
- Brief 166's step S3b left open: a **bus** is one group of nets on one page — no vector buses (D[0..7]) whose members KiCad
  names by number, no bus that leaves a page (a member with pins on other pages keeps its labels in KiCad), no bus between
  sheets, no unfolding of a bus into another one. Its line cannot be dragged (it is drawn again), an entry's place is chosen,
  not set, and the member names at the entries are written where there is room by the bus, not kept off other writing. A
  member's wire is routed by the sheet: it cannot be drawn by hand while the net is on a bus. **45° wires** are drawn by
  hand only — the router's own runs stay square —; a slanted segment is not dragged across itself, and two wires that cross
  on a slant are drawn without a hop.
- Brief 166's step S3a left open: the **rule check settings** are the robot's, one set — not per board or page —, and nothing
  says on the sheet that a rule is ignored; KiCad's exclusions of one violation are still not written. A **directive** is a pair
  or a length only: no other directive of Altium's (a net class written on the sheet as a flag, a "no ERC" marker, a
  parameter set), and it is not written into the KiCad schematic as a directive label — the board carries it to KiCad's PCB.
  Its tag is a drawing: it cannot be clicked or dragged, and the tags of very many nets on one page may not all find a free
  place. A pair's width and gaps are set where the board's pairs are edited (PCB → routing), not from the sheet. **Repeat**
  copies the selection N times on its page; the copies are not linked to the original (a change to one channel is not made in
  the others), and a design block cannot be kept to place in another project.
- Brief 166's second step (S2) left open: **ERC** runs on the whole robot only (not one page or board), keeps one result,
  is not run by itself after a change, and cannot exclude a violation (KiCad's exclusions are not written); a violation
  whose items KiCad does not tie to a pin or a part has no mark; the passive and signal pins the export marks as
  intentionally unused (the pin policy) are never reported open. **The frame** is placed round the page when it is saved in
  its dialog and does not move by itself afterwards (save it again, or `set_schematic_frame` without x and y); it cannot be
  dragged; the KiCad page keeps the paper size the export picks, not the frame's; the title block's fields are the
  project's, one set for every page. **Shapes** are two-point lines, arrows and rectangles — no polylines, circles, arcs or
  text in them, no colours or widths —, not copied with symbols nor selected by a box. **A bend** next to a pin keeps the
  pin's height; a bend cannot be deleted by itself (Route automatically starts the net over). **Net class** sets the class on
  the page's board only (a net that crosses boards has a class per board) and shows nothing on the sheet beyond the menu.
  Tried with the Browser pane's clicks in a sandbox, not with a real mouse in the owner's window.
- The schematic's touch-connections (brief 136): only a *dragged* or *turned* symbol connects by touch — a pin already resting on a wire from before stays unconnected
  until it is moved or wired; there is no undo of a single touch (Undo takes the move with it), no wire drawn to an
  empty place or left dangling, no junction placed where the person clicked (the router draws the join), and a
  supply net drawn as labels has no wire to rest on (rest on a pin of it). Still missing of what Altium's editor
  has: a wire tool that draws free wires, buses, a net label or a power port placed at a spot by hand (a net is drawn
  with labels at all its pins or none), annotation, KiCad's own ERC shown on the sheet (the sheet marks what the
  drawing shows wrongly and the studio's checks), and cross-probing that frames the part on the PCB (Show on the PCB
  selects it there and opens its board). Of brief 150's editing: turn and mirror of several symbols turn and flip each
  where it stands, one Undo step each; mirror is left for right only; the clipboard is this window's (another window
  or program does not get it) and is lost when the page reloads; a paste is one step but lands where the pointer was
  last over the sheet (beside the originals when the pointer is not over it); copies are placed in 3D by the rule of
  Ctrl+D (beside the originals along X), which can put them inside another part — the interference check says so; the
  copied nets are named NAME_2 even where a person would want the copies on the same signal (connect them); a net
  drawn as labels by choice is drawn so on every page, not on one; the box selects symbols, not wires; the marks
  are not drawn while symbols are dragged. Box select and the group drag were tried with the Browser pane's mouse, the
  right-button pan with pointer events sent from the page — not with a real mouse in the owner's Electron window.
- How a part is made (brief 137) is a first version, and it is **said, not yet judged**: nothing checks that a step can make what it is asked to — that a fit like H7 is reamed and not left as printed, that a laser can cut a hole that small in that sheet, that a mill reaches a pocket, that a printed thread is modelled at its tap drill (a thread is always modelled at its nominal diameter; in a print that leaves no material to cut it in). Those are the manufacturability checks of roadmap item 19, gap 2. A step names **round holes and shafts** only: a face that is milled, a slot, an edge that is bent are said in the step's words. A counterbore or a countersink is a step and the geometry the designer models, not a typed kind of hole; an insert is a step in words, not a part of the catalogue. Threads are metric, coarse from a table of 13 sizes and fine by their pitch; no tolerance class (6H), no inch threads. Stock is a form and its sizes — no standard thicknesses to choose from, no check that a rod or a block is large enough for the part, and only a laser-cut part is held to its sheet's thickness (a bent sheet-metal part is not). Materials have a name and a density: no strength, no price, and a name the list does not know is kept as written with its mass unknown. A print's settings — layers, walls, infill, the face on the bed — are words in its print step. A circuit board has no route. In the window the route is shown, not edited (agents write it); the Parts place and the Project place's part sheet do not show it yet. The owner's open project was brought up to the sample through MCP; another project made before this reports its made parts until their making is said. No workshop has made a part from these sheets.
- The Details panel (brief 129): an agent cannot open it for the person (`set_ui_state` has no `details`: it
  is that window's own state, like what the pills open), and each window has its own. The panel covers the
  right of the view: what lies under it is seen by turning or moving the view — the schematic does not pan a
  clicked symbol out from under it. The part alone in 3D is one more WebGL view while the panel is open
  (drawn only when something changes); a catalogue part is drawn there from its simple shapes, and a wire
  has no picture. Process and material are shown there, not chosen (the tolerance class is); fits on single
  holes are still set by agents. The tab is remembered from thing to thing, not across restarts. A hidden
  part cannot be right-clicked in 3D (the outline's menu and eye show it again); hiding several parts at
  once is left to the outline. In the System Overview a board or a device group has no details of its own (a
  click opens its sheet), and a bundle keeps its callout. The PCB's Properties became the Details panel there
  (brief 153: row "PCB details"); its own × still clears the selection, D does not open it, and the 3D board
  has no menu. Looked at
  in an isolated web sandbox with pointer events sent from the page — not in the owner's Electron window,
  and not with a real mouse.
- Windows (brief 115): a window of its own goes back by its button or by being closed — it cannot be dragged
  back onto the bar, windows do not dock into each other, split or carry tabs, and nothing but a place or one
  source file can be taken out (not the outline, the inspector, a sheet of the schematic, a board). A **real
  mouse drag across monitors in the desktop window has not been done by hand**: the gesture was driven by
  pointer events sent from the page in a browser sandbox, and the shell's part (a window under the cursor)
  through the socket (brief 46). What only the renderer's store holds is per window: a joint being dragged or
  a motion's moment shows in the window it is done in (the others show the stored pose), and so do the
  selected net, the selected sub-assembly and pick mode. A file's window is the editor alone — no compiler
  output or program steps, and "Open in Code" at a line goes to the Code place, not to that window; when its
  file is not in the open project it says so and stays open. The main window's own size and place are not
  remembered, its title does not name the project, and the window buttons' strip stays dark in the light
  theme (as before). In a plain browser the windows are popups of the page: one cannot be brought forward
  from another, and a view opened by typing its address cannot close itself. A window that is minimised is
  restored when an agent captures it. There is no key for taking a place out (Shift+click, or the agent).
- The Home page: a robot's picture is taken only when the person goes Home from a place
  with the 3D view (Robot, Motion, Controls) — a project switched from the project menu,
  by an agent or from Code keeps its older picture or none; the picture is whatever the
  view showed (a moment of a motion, an opened sub-assembly with the rest ghosted) and
  in the lighting of the theme it was taken in. There is no search, sorting, pinning or
  renaming in the recent list, and no folder view of the projects folder (the Project
  place shows the open project's own folder). A project folder moved by hand is "Not
  found" until it is opened again from its new place. What a recent project holds is read
  from its manifest's package; a project that was edited outside the studio while not open
  is read again only when its manifest changes.
- The Add dialog: one part per "Add" (no quantity, the dialog closes); a new part lands
  at the default spot, not where the person points; "New design" only leads to the
  Parts place; catalogue parts are previewed from their simple shapes; the dialog was
  tried in an isolated web sandbox, not in the owner's Electron window.
- Motions: played as kinematics with the body held still (in a walk the feet slide
  back where the real robot would move forward) — **not run in the physics engine**;
  the time line shows keyframes as marks only (no curve per joint, no dragging a
  keyframe to another time, no copy / paste); a keyframe recorded in the window always
  holds every joint; `check_motion` / "Test" runs on request, not after every change
  (about half a minute for the walk the first time); interpolation is linear in joint
  space; firmware is not generated from a motion.
- Joints: the automatic travel test moves one joint at a time (use `check_motion` for
  limbs that move together), the others where they stand: a jam that only a neighbour's
  pose causes is still an error — it names that joint, but the built pose is not tested
  as well to tell it apart from a fault of the design;
  fasteners are left out of it; there is no clearance (minimum distance) check, only
  interference; a part that is positioned but not mated to anything does not follow
  its joint.
- The reference hexapod: H1 remains a **carrier for purchased modules**, using sourced
  physical interfaces, real chassis mounting holes and the documented harness topology.
  It now ships a bottom GND plane, local top 3V3 copper and four mounting pour keepouts,
  its placements free (brief 184), with actual current KiCad fill and no native
  DRC findings or open connections. This is not hardware release approval: the
  Gerbers have not been reviewed by a person or sent to a fabricator; firmware has
  not been uploaded and nothing has been built or run on hardware. Servo direction
  signs and neutral trims still require calibration on a real robot. See
  `docs/verification/2026-11-15-pcb-zones.md` and the sample's engineering notes.
- CAD kernel limits: **the standard-part catalog is still drawn from simple shapes** (no
  STEP models are bundled; import them); a person can only edit solids through the
  parametric templates — free feature lists are edited by agents over MCP, there is no
  sketch / feature editor in the UI; faces can be picked only on made parts (catalog
  parts are drawn from simple shapes, not from the kernel's mesh), edges cannot be
  picked in the window yet (agents get them from `get_faces`), a picked face is not yet
  used to *start* a mate or a sketch, and the hole-or-shaft test assumes the cylinder
  has a round rim; no 3MF; STEP import
  brings geometry only (no names, colours, sub-assemblies, and no mate ports unless
  given); the wheel template (two materials) is still primitives.
- The project package (section 6d): the library is **live, not pinned** — a standard part this
  app knows is taken from the app, so a project opened by a later version follows that
  version's catalog, and nothing says which parts changed since it was saved; the folder is not
  watched — a file edited outside while the project is open is not taken in, and is written
  over the next time that part of the project changes (edit the files with the app closed);
  a save is many files, each written whole but not all at once — a crash in the middle leaves
  some new and some old, which the reader mends like any dangling reference; an imported model
  that no part uses any more stays in `assets/models` (it is no longer listed, and not exported);
  display meshes are not in the package (rebuilt on first use); the multi-board work's keys
  (`boards`, `schematicAppearance`, `schematicOverview`) are given files of their own but each
  board's copper is not yet a file per board, and pictures embedded in them stay inside the JSON;
  a project can be exported but not saved as a second folder somewhere else; double-clicking
  `project.rsproj` or a `.robotstudio` file in Explorer does nothing yet (no installer registers them); in a browser
  tab Open… and Export… are off (no file dialog) — agents use `open_project` / `export_project`;
  an archive must be a plain zip (no zip64, no password); in the Project place a file cannot be
  renamed or deleted, and only a controller's source file can be edited (the rest are written
  from the project — they change through the places and the agents); a source file's outline
  is a light reading of what is written at the top level (a definition written unusually, a
  method inside a class, is not listed); the robot's picture on the manifest's page is the one
  the Home page took (none until the person has gone Home from the 3D view); appearance.json
  and overview.json have no view of their own (they show the boards); the place was tried in
  an isolated web sandbox, not in the owner's Electron window.
- Constraints: a part is held by the first mate it was mounted with; a part mounted by
  two mates (a closed loop) is not solved; there is no "put it back on its mate" for a
  project that was edited before mates held; a part has to be selected before it
  can be dragged (a drag on anything else orbits the camera); Shift-drag places the
  grabbed point only (the foot's angle is whatever the joints give), in a plane facing
  the camera, and does not avoid collisions while dragging — the diagnostics report them
  afterwards; a group of parts fixed together is moved by its gizmo, not by its body.
- Hierarchy limits: copies of a sub-assembly are **independent** (editing one leg does
  not change the other five — there are no linked instances yet); a sub-assembly has no
  frame of its own and no numeric move field in the UI (gizmo and MCP only); the
  schematic and PCB views do not follow the opened sub-assembly.
- Firmware: **uploading has never been run against real hardware** (no board was
  connected when it was written); the RP2040 board package is allow-listed but was
  not installed or built here; no external (ISP / SWD) programmers; no PlatformIO.
- Running and deploying (brief 126): deploy was tried against this computer only (the
  connection refused) — **never against a real Raspberry Pi**; it copies, it does not start the
  program on the Pi (no remote run, no remote interpreter, no output from the Pi in the console);
  no virtual environments or packages to install (pip); a run is one file of one controller with
  its controller's files, not a configuration with arguments or environment; the colouring is
  Monaco's grammars extended, not VS Code's TextMate grammars (they need a download).
- The Code place (brief 116): **no language server for Python** (the Raspberry Pi's code
  has colours, the light outline and Find in Files, not completion, usages or checks —
  phase C7, basedpyright); the serial monitor was tried against a stand-in process only,
  never a real board, and has no plotter or timestamps; there is no terminal, no
  debugger, no split editor, no call or type hierarchy, no workspace-wide symbol search
  from clangd (Go to Symbol reads the files lightly), no Replace in Files, no Switcher
  (Ctrl+Tab opens Recent Files); syntax colours are Monaco's Monarch grammar with clangd's
  semantic tokens over it, not VS Code's TextMate grammars (phase C4 of the plan); a
  rename refuses the generated pin map (rename the net) and edits only the controller's
  own files; who changed which line is kept by the window for the session — a reload
  forgets the teal and blue marks and what the Agent window can put back; agents read
  the serial monitor (`read_serial`) but never open a port or send; the keymap is
  JetBrains' only (no VS Code keymap to switch to); in a browser tab Chrome keeps Ctrl+W,
  Ctrl+N, Ctrl+T and Ctrl+Tab. The place was looked at in an isolated web sandbox with
  clangd in generic mode (no arduino-cli there), not in the owner's Electron window.
- STL / mesh import.
- Teardrops and via stitching (brief 151): no per-pad or per-via teardrop override, and no teardrops between two tracks of
  different widths (KiCad's track-to-track target); teardrops exist only in a current fill — a stale board shows none, and
  the router does not see them (KiCad's PNS does not either). Stitching fills a net's whole poured area: no stitching inside
  a drawn area only, no via fence (shielding) along a net or round an antenna, no thermal or tented-via choice, no editing of
  single stitching vias in the window (an agent removes vias like any copper), and nothing restitches by itself after the
  route changes — a router that moves a stitching via turns it into an ordinary via, and KiCad's DRC reports any that a
  later change put in the way. Big boards are slow: each round of stitching is a KiCad fill and DRC (H1: about 5 s). The
  panel was driven with events sent from the page in an offscreen window — not with a real mouse in the owner's window.
- Region picking and adding (brief 159): the region's corners cannot be dragged on the board yet (Edit outline does that); a
  via added from the menu is placed as asked and checked after, not routed into; holes are non-plated mounting holes only (a
  plated hole is a via of a large drill); a picked region is not moved as a whole by dragging.
- Net names on the copper (brief 165): one name per straight piece of track, at its middle — a long piece is not named again
  along it, and a piece shorter than its name is not named; names are not culled to the screen (a large board zoomed in draws
  them all); pours are not named.
- Drills (brief 164): only the board's mounting holes are moved as holes; several are not picked together, and a hole's place
  is not snapped to anything but a 0.5 mm grid. A mounting hole moved leaves behind what was made for it elsewhere — a keepout
  round it (H1's mounting keepouts), the hole in the robot's 3D carrier (drawn by the sample's code) —, and the regions go out
  of date. The drill map is drawn from the board's data, not from KiCad's drill files; no slots, no back-drills, no blind or
  buried vias, no tool list of a house's drill sizes.
- Board outline as a layer (brief 161): no arcs or curves of a person's own beyond a rounded corner (an arc is many corners); a
  cutout drawn by its corners has no radius per corner; dragging snaps to 0.5 mm with no Shift for finer; several corners are
  not selected or moved together; the fabrication drawing's generated dimensions do not follow a new outline until "Dimension
  the board and write its notes" is pressed again; Board setup's Shape card shows an outline of its own and keeps it but has no
  editor for it (the layer has). Moving the board's contents with the outline makes the regions' fill out of date (rebuilt
  when asked). Tried with pointer events sent from the page in an offscreen window — not with a real mouse.
- The current layer (briefs 162, 163): a copper layer's weight, use and colour are shown, not edited, in its panel (Board
  setup's Layer stack edits them); the layer panel is per window. Single layer mode is 2D only (the 3D board shows every
  layer); a silkscreen alone shows its ink, not where KiCad clips it at the mask; the mask's own openings are drawn from the
  pads' sizes, not from KiCad's plot. Tried with events sent from the page in an offscreen window — not with a real mouse.
- Realistic 3D board (brief 160): a lit view, not a renderer — no ray tracing, no reflections of the board in itself, and only
  as detailed as the models (catalogue bodies stay simple). In the light theme the studio is bright and a top view of a green
  board reads pale. It was not measured on a large board.
- Board shape (brief 159): an outline of its own is given by agents (or the file) — Board setup shows it and keeps it, but has
  no editor for its points; rounded corners and round windows reach KiCad as short lines, not arcs; the local check (tscircuit)
  knows the rectangle only, so a part placed in a cutout is found by KiCad's DRC; positions and regions are still checked
  against the box, not the outline.
- Measure (brief 159): point to point only — no edge to edge, no snapping to a track's edge, and a measurement is not kept.
- Pad mask and paste (brief 159): margins only — no paste ratio, no mask or paste of a shape other than the pad's, no
  window-pane stencil for a large thermal pad; set per pad of one part (no rule that sets them for every pad of a kind). The 2D
  and 3D views do not draw a pad's own mask expansion; the local Gerber writer has none (such a board is plotted by KiCad).
- Fabrication drawing (brief 159): dimensions are aligned ones between two points — no angular, radial or leader
  dimensions, no ordinate table, no drill table on the drawing (the drill map is its own PDF), no title block or sheet frame
  of ours (KiCad's border and title are used); text on the drawing is single lines, centred where it is placed; a dimension's
  ends do not follow the board when it is resized (make the drawing again). The notes are what the board holds — a finish,
  tolerances or an impedance requirement are written by a person or an agent.
- Scoped rules (brief 159): they only tighten (loosen with a net class); clearance and track width only — no via, hole,
  annular ring, length or skew rules in a scope, no rule between two areas, no query language of our own beyond the four
  scopes; an area is edited as a rectangle in the window (a polygon over MCP). KiCad's interactive router does not read them
  while routing (its preview may come closer), and Freerouting does not either: the gate after the route refuses what breaks
  them. An area rule is not drawn on the 3D board.
- Arranging components (brief 159): no rotation, flip or delete of a selection as a whole; align moves by courtyard boxes
  (a footprint with an odd courtyard aligns by its box); the copper joined to a moved part does not follow it; the box
  selects components, not copper or graphics.
- Regions rebuilt when asked (brief 158): a stale fill counts as copper for connectivity, so a ratsnest can say a pad is joined
  that a rebuild will cut off (the bar says the regions are out of date); a stale pour is not checked against a foreign track
  laid across it until the regions are rebuilt or KiCad's check is run; the local check knows no pours. The setting is the
  board's, not a person's preference; an agent's route on a manual board is not refilled either. In auto mode a failed
  background rebuild is not retried until the board changes.
- Region properties (brief 158): no hatched pours (a hatch is thousands of holes, past the polygon model's 256), no per-pad
  connection override, no thermal spoke count (KiCad has it as a rule), a pour is on one layer; a keepout's properties have no
  picture of what it keeps out per layer. The right-click menu of a region has nothing of its own yet.
- Rule check (brief 158): KiCad's full check without schematic parity (the fabrication package still runs that); results are
  kept while the server runs, not saved with the project; a violation's zones, footprints, holes and graphics are marked only
  by its mark, not outlined; KiCad's exclusions cannot be set from the window; up to 2000 violations are kept and 300 listed
  per rule. Tried with events sent from the page in an offscreen window, not with a real mouse.
- Fabrication outputs (brief 158): no fabrication drawing with dimensions, notes and the stack (Draftsman); ODB++ and IPC-2581
  were not opened in a CAM tool here, nor sent to a house.
- Layer stack (brief 156): no blind, buried or micro vias — every via passes through every copper layer, so a ten-layer board
  is a through-hole stack —, no odd counts in the board and nothing above ten copper layers (KiCad goes to 32; circuit-json
  names eight inner layers), no impedance calculation or controlled-impedance widths (εr and tan δ are passed to KiCad and the
  fabricator, nothing computes with them), no copper roughness, no flexible or rigid-flex stacks, no stack templates of board
  houses, no plating thickness, and no check that the stack is symmetrical. A plane layer is a label: its pour is made with
  set_pcb_zone like any other. A single-sided board's through-hole pads still have copper on both faces in KiCad and in 3D. The
  interactive native router (robot-pns.exe) took 2, 4 or 6 layers until its source was changed with this brief; the rebuilt
  runtime is in `.tools/kicad-pns` of the main checkout (`native/pns/build.ps1`) — a checkout that has not rebuilt it routes
  8 and 10 layers with Freerouting only. The editor was driven with clicks sent from the page, not a real mouse.
- PCB navigator (brief 156): a group cannot be renamed or reordered, a net cannot be dragged into a net class from the tree
  (net classes are edited in Board setup), which groups are folded is not remembered, and no group has a right-click menu.
- Silkscreen and solder mask (brief 155): no arcs (a line is straight segments), no dimensions, no images or logos from a
  picture, no text in a TrueType font, no bold or italic, no justification but centred, no keepout of silkscreen from copper
  as a rule of our own (KiCad's DRC reports silkscreen on an opening); no per-pad mask or paste override, no paste layer, no
  plugged or filled vias. Text is drawn in the window and in 3D in a system font, KiCad plots its stroke font: a text's
  length on the board can differ by some per cent, and its box in the window is estimated. A line or a polygon is moved and
  edited as a whole (no dragging of its corners), several graphics are not selected together in the window (agents move
  several), and nothing snaps to pads. Copying a board's graphics to another board is not built. The footprints' own
  silkscreen is the library's, not editable here. Tried with pointer events sent from the page in an offscreen window — not
  with a real mouse in the owner's window — and no board with these markings has been made.
- Background work (brief 154): **only the PCB's long work and the diagnostics are jobs yet** — autorouting (Freerouting), KiCad's
  checks and fabrication package, exports, the build folder, compiling and uploading firmware, the kernel's solids and
  drawings still run as before (in their workers or processes, but not in the list at the foot of the window, and not
  superseded). The window's places other than PCB were not measured; the Robot place's own drag and the schematic's are as
  they were. On the server's thread, a stored PCB edit still blocks up to ~0.25 s (validating the new fill several times,
  copies of the project, starting KiCad's processes — `spawn` is synchronous on Windows); the wires' physics (laying them)
  still runs in the server's thread — only their distance fields moved; the project is still sent to the windows whole
  after every change (~0.75 MB for H1, one ~55 ms frame). While a copper edit is previewed the pours are not drawn (their
  fill is of the board before it). A job's progress is the step it is on, not a measured share of KiCad's work. A native
  check of a preview cannot be stopped mid-way inside KiCad: superseding it stops waiting for it and kills nothing that
  stores. `compute-worker` exists after `npm run dev` is restarted; until then the fields are made in the server's
  thread. Measured with events sent from the page in an offscreen window and on a headless server — not with a real
  mouse in the owner's window.
- PCB details (brief 153): the pictures are drawings of the board's own data, not renders — a footprint is its pads,
  courtyard, silkscreen and holes, not its 3D model; the placement map and the board outline are not clickable (pick on
  the canvas); the via section is drawn at a fixed scale with the true ratio of land to hole, and the layers at their
  true depth, not the board's true width. Nothing in the panel is edited but what was editable before (a placement, its
  lock, a track's width, a via's size); a footprint's pads, the stack and the rules are edited in Board setup. A
  component's 3D model is not shown in the panel (the 3D board shows it). The tab is per window and not remembered across
  restarts. Looked at in an offscreen window with events sent from the page — not with a real mouse in the owner's window.
- Editing copper where it lies (brief 152): a width is set on one stored track at a time — KiCad commits most tracks as
  single segments, so in practice one segment —; copper cannot be multi-selected, a track's end on a pad or a via has no
  handle (it is not pulled off its pad), there is no Altium "break" of a segment into two by dragging its middle, and a
  corner moves at free angles with Highlight collisions (KiCad's free Drag), not at 45°. A press let go outside the window
  is not seen until the pointer comes back. KiCad's final check takes seconds on a board with pours and teardrops (5–15 s
  on H1); a line on the canvas says it is working. The cursor is an SVG of ours in 5° steps; where a system refuses image
  cursors the nearest standard one is shown. Tried with pointer events sent from the page in an offscreen window — not with
  a real mouse in the owner's window.
- Component marking (brief 168): marks are given by data (the catalogue, `define_module`); there is no footprint editor to draw
  them in the window, no arcs or circles as outlines of their own (a ring is a closed polyline), no fab-layer drawing of our own
  (KiCad gets the body's box on F.Fab), and the reference designator's place is chosen, not set. Pin names are those the module
  prints where known (the DevKitC, Pololu, Adafruit's JP3); the MPU-6050's second row is named after its pins. The IMU's axes
  are not marked: the chip's orientation on Adafruit's board was not read from a source. Silkscreen over a tented trace or a
  pour is allowed (it is under mask), as KiCad allows it.
- Region net names (brief 168): written in 2D only, for the layer being worked on, one per island; not in 3D or the Gerbers (a
  pour has no printed name), and an island's label can still fall under a module's silkscreen.
- Net under the pointer (brief 176): 2D only; not while routing or drawing (the net being routed is lit by the router); a pour does
  not light its net when the pointer is over its area alone — tracks, vias and pads do —; the copper of the net is not drawn
  thicker; no Ctrl+click to keep it lit (a net picked in the navigator stays lit). Real mouse moves were sent to an offscreen
  window, not made by hand in the owner's.
- MCP for boards (brief 170): a module's fields are replaced whole (`update_module` changes the whole footprint, not one pad);
  a user-library module written by hand among others in one file is not removed by `remove_module`; the native interactive
  router's tools stay session-based (begin / update / finish), not one call; nothing renames a part's reference designator.
- Component callout (brief 169): one component at a time (several selected show their small chips); the card is not hidden
  behind other parts and can lie over the picture of a neighbour; a net picked in the navigator still opens the 2D board (the 3D
  board draws no net); the facts are fixed (side, pads, nets) and agents cannot open a callout for the person.
- Flip (brief 168): routed copper stays where it was; a flipped part's tracks meet its other pads and must be routed again.
- PCB: no general SMT footprint editor, arbitrary board outline,
  general custom-rule expression editor, blind/buried/microvias, curved canonical tracks or
  impedance-qualified stackup. Actual KiCad Push & Shove, differential routing,
  length/skew tuning, native pours, typed keepouts, teardrops and via stitching are delivered alongside
  fabrication/assembly exports, stacks of 1 to 10 copper layers (brief 156), sourced physical pads/NPTH,
  native checks and interactive 3D. Precise upstream support, integration gaps and
  acceptance steps are in `docs/pcb-feature-coverage.md`; do not describe historical
  prototype limitations as current or imply the remaining queue is implemented.
- Schematic: board/page hierarchy and dedicated assembly-filtered device inventories;
  bounded orthogonal routing avoids bodies, annotations and unrelated leads, with exact
  named-label fallback for blocked connections; no buses; no KiCad schematic import.
  Wires drawn by hand (brief 114): a segment is dragged across itself only — a bend
  cannot be dragged on its own, there is no 45° or free-angle run, no break or slice, and
  a symbol dragged keeps its wires only by a corner at the pin (no rubber-band that keeps
  a run tidy); a wire cannot exist without a net (they draw nets, they never connect),
  and supplies and nets that leave the page are always labels. Hops are drawn on the
  horizontal wire of a crossing, between wires only (not over a label's stub). In the
  KiCad export (2026-11-15) the drawn wires keep the sheet's routes, but bends that are off
  the 100 mil grid move onto KiCad's connection grid (their order kept). A KiCad label at a
  pin is longer than the sheet's stub, so a wire that runs close past labelled pins crosses
  the label's outline (H1's PI_TO_ESP past WIFI_RF). A wired net is named by one global
  label at a free corner of its wires, which the sheet does not draw. A picture is a sheet
  image that stays put when its symbol is moved in KiCad. A net whose wires would touch
  another net or a pin in KiCad is exported with labels, and the export's warnings name it.
  The Export dialog (brief 120) exports one board or the whole robot, not a single page;
  PDF and SVG are plotted in KiCad's default colours and page size (no theme, no choice of
  pages, no DXF). The folder chosen is not remembered across restarts. In a browser no folder
  can be chosen (the export goes into the app's exports folder) and "Show in folder" is absent.
  Only one KiCad job runs at a time, so an export waits for a running check.
  A picture is shown on a module box only (not on a passive, a motor or a battery
  drawing), one per part or per group (there is no picture for a module kind), and not
  in the sheet's miniature on a list page. A module box without a picture keeps the
  older layout (its name and role under the box): the square-avatar header needs a
  picture. A title is cut to two lines and the module line to one; the large view on
  hover cannot be pinned open, and is not in the KiCad export (which places the picture
  in the avatar's square). Purchased module interiors are predefined, not
  editable circuit sheets. The initial lightweight standard library
  has eight sourced resistor/capacitor/connector variants; more footprints and parts
  remain follow-on work. Physical cable routing and a cable BOM are not inferred from
  the overview's electrical net bundles. List pages (brief 106): edit dates are kept from
  2026-11-14 on — a sheet or device untouched since then, and every sample (its code wrote
  it, nobody edited it), says "Not recorded"; a date says when, not who or what changed; a
  change to a part's 3D side or a module's definition elsewhere in the project is not a
  schematic edit unless it changes the part's pins. The list cannot be sorted, searched or
  rearranged, a row has no menu of its own (the navigator's has), the miniature leaves out
  text and net names, and the Batteries / Modules lists do not open the assembly-filtered
  views (agents still can, with `schematicAssemblyId`).
- The second redesign, what is still missing from the mock-up: Code and
  Parts keep their earlier inner layout (their own tool rows and side panels) inside the
  new frame; panels do not fold away in a narrow window (the outline, Connections,
  Program); Motion has no list of motions as a card (a drop-down picks one); the 3D view
  has no Top / Front / Side buttons (the axes gizmo turns the view); catalog parts keep
  their colours in the light theme, where black parts read heavy. Schematic now has its
  own v4 inner layout and two-theme acceptance; production verification runs in the
  isolated checkout so it cannot overwrite the live `out/`.
- Controls: a control made in the window is made whole (the Add dialog has no way to
  change one afterwards — remove it and add it again, or ask the agent), and the dialog
  does not take the file and code of a command, only the board and the words; a key
  gives one control and a control has one input each (the outline shows controls with the
  same name and action as one row); a command a board handles moves nothing in control
  mode — and since brief 139 nothing says what would be sent (the panel lights the control that is given); how far the driven robot went, how much it leans and how hard its servos work are not shown anywhere any more (`simulate_motion` gives them to an agent); in control mode there is no way to a control's details or to Add, which are in the outline — leave it first; connections are records: nothing checks
  that the firmware listens on one, and nothing is sent over one; a stick is on or off (no speed from how far it is pushed); Test drive plays keyframe
  motions as kinematics unless Physics is on, and does not reach a real robot
  (the firmware already takes the same commands over Wi-Fi — nothing sends them yet);
  no control is exported into the firmware. The hints the Robot dock used to give in words (what a selected part moves with, why nothing can be dragged while a motion is shown) are gone with its line of text. Physics in control mode was tried in an isolated
  web sandbox with synthetic key events, not with a real gamepad in the owner's window.
- Motion flows: written by agents (no editor in the window); a step points at code by
  quoting it, so rewriting that code needs the step pointed again; the flow is not
  generated from the code, nor code from the flow; a motion is still keyframes — there
  is no motion driven by a speed command, as the firmware's gait is.
- The sequencer (brief 197): actions are not moved, stretched or made by dragging — agents write them (`set_motion_flow`); the
  time is not zoomed or scrolled (a long motion is drawn whole); poses are not dragged to another time; hovering an action does
  not light the parts it drives in 3D; a lane cannot be folded, renamed or reordered in the window; several start or end steps
  show the first of each; a step without a span is drawn across the whole motion, dashed. Its joints' curves are drawn from the
  keyframes, not from the firmware. With more lanes than fit, the bar grows to half the window and then scrolls. Looked at in a
  sandbox (an offscreen window, events sent from the page), not in the owner's window.
- The motion trace (brief 199): its points are found, not chosen — a person or an agent cannot name another point to trace (a
  knee, the body's middle); at most twelve. It is the motion as keyframes, played on the model with the body held still: the feet
  slide back where the real robot walks on, and the trace is that, not the path of a foot over the ground. Not drawn in control
  mode (the physics' real paths) nor exported. Looked at with events sent from the page, not in the owner's window.
- Grabbing the robot (brief 198): the band holds one point of one part; the hand moves in the plane facing the camera (no depth
  by the wheel while holding); parts do not touch each other in the physics model, so a held leg can be pulled through the body
  and the body through a leg; a wire cannot be held (it is not in the model); nothing of it is recorded or reaches an agent. Tried
  with events sent from the page in a sandbox, not with a real mouse in the owner's window.
- Windows installer / packaging (electron-builder). `npm run build` compiles, but no
  installer is produced.
- Unit tests for nets, mates, PCB, checks and the firmware commands (the tests cover
  the hierarchy, the kernel and one MCP end-to-end run).
- UI is English only.
- Parts drawn as copies (brief 175): **a draw call for every different shape and look** — a robot of thousands of parts that
  are all different (no two alike) gains nothing; three's `BatchedMesh` would draw different shapes of one material together
  and is not used. **While faces are picked every part is drawn by itself again**, on its exact solid, as before: Pick faces
  on a robot of thousands of parts mounts them all and is as slow as the view was. The part that shows its mounting points
  (the last one selected) is drawn by itself, with a draw for each port marker. What a pose change
  cost there — the wires' one mesh measured and sent whole, the pose of the whole robot worked out for one joint — is the
  next entry's. The clash
  markers are a draw each. A batch never gives room back while it lives; copies are not culled one by one (a batch is
  drawn whole when any of it is in view) and not sorted by depth (see-through copies are one colour, so it does not show).
  Measured in a sandbox on this machine's GPU with production React and made-up pointer events — not in the owner's
  Electron window, not on a weak or integrated GPU, and the few-thousand-part robot is copies of one leg, which flatters
  the number of batches (41): a real humanoid has more different shapes.
- The schematic's agent loop (brief 196): step A of `docs/schematic-agent-plan.md` without A4 — a page as a picture through MCP (an
  agent that looks still uses capture_view of a window). The placement places one part at a time by its connections, never moves the
  parts already there to make room, does not arrange a whole page (tidy_schematic still does, by columns), and does not choose which
  nets are wires and which labels; a new part given a place lands at the free place nearest it, not exactly there. The review knows
  nine rules: no check of a symbol's own writing against its own labels (an upright capacitor's GND label runs under its small
  picture), no measure of how far a part stands from what it connects to, nothing of the page's overall order (signal flow left to
  right). Labels and writing are estimated boxes, as the window draws them. B, C and D of the plan are not built.
- The electrical review (brief 196, B): eight rules, from what the modules state. Ordinary signal pins state no level: a part's level
  is its board's logicVoltage, else the lowest supply it is given — a module that shifts its levels (many breakouts do) is misjudged,
  which is why such findings are notes. No input-high threshold (a 3.3 V output into a 5 V CMOS input is not checked), no 5 V-tolerant
  pins, no level shifters understood, no voltage carried through a series part (a fuse, a switch, a diode's drop), no current of a
  board itself (only motors' stated currents count), no check of an LED's resistor, a crystal's capacitors, a regulator's input and
  output capacitors, or a reverse-polarity guard. Pull-ups on a bought board are not known (only said as possible). The findings are
  not marked on the sheet and not in the problems pill: they are in the Check panel and over MCP. Not exclusions: a finding cannot be
  waived and stays listed.
- Shown from elsewhere (brief 186): a part hidden inside others (a servo under the cover) is selected and framed, but only its
  callout's line and dot show where it is — nothing around it is faded. The framing is a jump, not an eased move, and frames the
  part where the project has it, not where a motion shown has it. The robot's callout is for the main window's Robot place (and a
  sub-assembly's window), not Motion; it stands on the part's bounds from its module's simple shapes, not on the kernel's solid. "See
  it on the PCB" rings a footprint in 2D only. Tried with events sent from the page in an offscreen window, not with a real mouse.
- A pose costs what moved (brief 175): **every joint at once on a large robot is still a step of 18–25 ms** (192 joints, 387
  wires — 25 ms and a frame of 15 with the wires as laid, two million vertices: nearly all of it building every tube again, and a frame in which every buffer goes) — the physics drive of such a
  robot, which was not run. The wires' colours are sent with their places although only the places change. A wire drawn
  along its route (until the server has laid it) changes its number of points as a joint turns — a corner is a point every
  ten degrees — and its bunch of 48 is then made anew. **On the 4,366-part robot old and new were timed one after the other
  in one page only with the wires along their routes**: its server could not lay the 387 wires then; with the wires as laid the
  merged code was timed alone, against numbers of the old code from before the work, taken in another page. A wire that
  keeps its shape while its new one is laid keeps it for as long as that takes — on that robot up to a minute, in which it
  is carried by its ties and may cross what moved into its way; and a wire the server cannot lay in a pose
  keeps the shape of the pose before, where it used to show its route.
  A joint turned by its ring and parts carried by the gizmo still have the view look under the pointer at every move
  (their handles need it); hovering and clicking parts is three's own test, a copy at a time, without a tree of boxes: a
  robot of far more different shapes than the test robot's was not tried. The instance matrices of a batch go whole when
  one copy moves (a few hundred kB for a leg). The server's `poseAt` callers (the joint and motion sweeps, wire laying)
  got the index but still make it anew for every call. Measured with made-up pointer events in a sandbox with
  production React — not with a real mouse in the owner's window, not in development React, not on a weak GPU.
- Wire laying that holds up (briefs 69, 154, 175): **the solver is as it was** — about a millisecond a point of wire, and a
  wire of some 300 points or more has not come to rest when its twelve rounds are used up (356 of the test robot's 387):
  it is laid as it lies then, still creeping by a few hundredths of a millimetre a step. **Nothing is kept across
  restarts**: a restarted app lays every wire again — a minute on that robot, on every restart of development. **What a
  wire depends on is the box of its ties**: a long wire that crosses the robot is laid again when anything inside that box
  moves — two joints of one leg moved laid 250 of the 387 again; a wire's own stretches would name far fewer solids.
  Every portion is told where all solids stand in every stage (1.3 MB and 5 ms of the server's thread a portion): fine for
  hundreds of wires, not measured for thousands. The first answer waits for the plan — 4 s on that robot after a restart,
  while the shapes are read and their distance grids made. A new pose of such a robot is megabytes of text to the window
  (3.6 MB for 387 wires, in three answers of 30–85 ms in the page); the window asks again every 0.7 s rather than being
  told. A wire that could not be laid is drawn along its route until a check tries it again, and nothing in the window
  says so. The laying cannot be stopped from the window. Up to four threads lay wires whatever else the machine is doing.
  **The joint-travel analysis holds the server's thread for ten to twelve seconds at start on that robot** (half a second
  to 0.8 s a joint, 11.5 s in all; `sweepOne` → `overlappingPairs`): found while measuring, not wire work, not mended —
  once a window's question waited 14 s behind it, and while it runs no portion is handed out. Tried on a stand-in robot
  (58 copies of one leg, every wire to the one body, the joints away from rest) in a sandbox, with a socket client and in
  the Browser pane — not in the owner's window; `check_wiring` with `motion` (eight more poses) was not run on it.
- Fluid Robot place (brief 175): not measured in the owner's Electron window with a real mouse (a sandbox with production
  React and events sent from the page; the development build the owner runs is slower by a constant factor). The server still sends the whole project after every
  change (0.8 MB for the hexapod: about 5 ms to write and 5 to read) — only what changed could be sent. A command itself
  takes 30–50 ms on the server's thread (the design rules, the autosave's packing, the copy to the windows). While the gizmo
  carries parts the wires stay where they were until it lets go; the Parts place, the Motion time line and the PCB's 3D board
  were not measured.
- Board in the robot (brief 181): the board's solid is its **substrate with its drills** — no copper, no vias, no silkscreen, no
  mask openings (the PCB place's 3D board shows those); vias are not drilled. A component is seated by its module's own
  geometry and `carrier_gap_mm`, not by the footprint's 3D models the PCB's 3D view uses, so the two views can differ in how a
  body looks. A component with no `seat` port (a module of a project saved before, an agent's own) is put on its site but not
  held: it follows the board at the next sync, not at once. A board's mounting to the robot is by its mounting holes only — the
  board is not moved when a hole it stands on moves on the PCB (what stands on the hole is). A board is in the robot once, and is
  not put there by itself when it is made (it is reported instead). After Undo across a sync the robot shows the board of the
  older PCB for the moment the job takes (a build already made is kept by hash, so usually well under a second). The trigger is
  "no connected window shows the PCB place": a window of its own left open on PCB holds the update back until Save or "Update
  now". Nothing in the PCB place itself says that the robot's board is waiting. The Parts place still lists a board's module
  among the custom parts (it is being reworked by another agent; the commands refuse every edit of it). The owner's open project was not migrated. The
  flow was tried with events sent from the page and over MCP in a sandbox — not with a real mouse in the owner's window; Ctrl+S in
  the PCB place was not pressed there, and the light theme of the board card and the Add list was not looked at.
- Hardware kinds (briefs 193, 194): a part that is no hardware — a plate, a bearing, a horn — has no icon, so the names of a
  sub-assembly do not all start at one place; the kinds are fourteen, chosen from a list (no picture of one's own as an icon:
  the avatar's picture stays on the schematic); the four new kinds have no illustration of their own on the schematic. Electronics
  is not grouped further — by the schematic's groups, as the owner said may come as an advanced setting —, and a sub-assembly that
  holds only electronics or covers has no row in the outline (it is opened from a part's hierarchy or the breadcrumb). Tried with
  events sent from the page in a sandbox, not with a real mouse in the owner's window.
- A board as one component (brief 189): what a board carries cannot be picked one by one in the robot — it is selected in the
  schematic, the PCB or by an agent —, nor moved off its board there (the PCB places it). The box stands
  where the board is and can go off the top of the view when the board is near it (it does not turn to stay inside). The move
  gizmo still appears on a selected board (it moves the board with what holds it, as before). Only the Robot place calls a board
  out — not Motion, control mode or a window of one sub-assembly. Tried with events sent from the page in a sandbox, not with a
  real mouse in the owner's window.
- Edited by itself (brief 175): the window of a part designed as features lists them and edits none (no feature editor,
  roadmap 3g); a bought part has nothing of its design to change there; changing the template a part is made from, its
  material or its process is done in Parts and in the Material tab, not in Shape; a dimension typed over is stored at once —
  there is no draft to try and discard (Undo takes it back). A wire has no window. The window of a sub-assembly shows it where
  it stands in the robot (not in a frame of its own), draws nothing of what is around it, and has no mates to the outside in
  view: a part whose mate reaches out of it is still held. Selection is shared with the main window, so a part picked there
  that this window does not draw shows nothing here. Opening is by the menu, the Details and agents: no key, no double-click
  into an editor, no tab bar that holds several editors in one window. In a plain browser an editor is a popup of the page.
  Looked at in a sandbox by address (`?view=assembly:A3`), not opened through the desktop shell.

### Things that bit us (read before you repeat them)

- **The move gizmo stands on a part's middle, its upward arm blue.** A callout line from the middle of a board ran inside it and
  could not be seen at all. A line that starts on a selected part stands off its middle, or it is hidden by the gizmo.
- **A module with a solid is stored measured, and the measuring is asynchronous.** A solid module goes into a project through
  `SolidService.prepare` (the kernel, a worker) and only then `module.define`; a command is synchronous and cannot wait for a
  kernel. So a command that makes a solid (`board.sync`) generates the module itself and takes the kernel's measurement as an
  argument guarded by a source hash (`built`), storing the module unmeasured when none is given — and the service that calls it
  builds first. The sample's builder runs commands synchronously too: its generator measures at the end.
- **All of the sample's PCB placements are locked.** A test or a sandbox script that moves a component on H1's board is refused
  ("position is locked") — and a dispatch that returns null in 6 ms looks like success in a log. Unlock first
  (`pcb.placement.lock`, `set_pcb_placements_locked`), and check what a dispatch returned.
- **The preview tab opens on the owner's server.** `preview_start` opens `http://localhost:5271` without `?port=`: the page
  then connects to the default port, which is the owner's running app. Navigate to `?port=<sandbox>` before doing anything in it.
- **A compound tool that cuts itself has no promised answer.** One boolean with a compound of many cylinders is several times
  faster than a boolean each, but OCCT does not define the result when the tools overlap: batch only what stands clear of each
  other (`together` in `server/kernel/evaluate.ts`), and compare volume and triangle count with the one-by-one result.
- **A state update in an effect on every selection is a nested update, even when nothing changes.** The outline unfolded to
  the selected part with `setOpen((now) => …)` in an effect; with picks coming faster than frames React counted fifty
  "nested" updates and threw "Maximum update depth exceeded" (#185). Ask for the update only when something has to change.
- **Every command cloned the whole project, so "the same objects" never were.** Diagnostics keeps an analysis while its
  inputs are identical objects (brief 154), but `applyCommand` began with `structuredClone(project)`: nothing was ever
  identical, and every analysis ran after every change. The project is now shared structurally after a command
  (`core/share.ts`). Before relying on identity, check that something keeps it.
- **A sandbox's vite shares the main checkout's dependency cache through the linked `node_modules`.** vite keeps its
  optimised dependencies in `node_modules/.vite` of the nearest package.json — for a worktree whose `node_modules` is a
  junction that is `D:\Robot-Studio\node_modules\.vite`, the folder the owner's dev server is serving from; a sandbox
  with another config rewrites it under that server. Give a sandbox's vite a `cacheDir` of its own (`out/sbx/.vite`).
- **A made-up pointer event is not read the same by everyone.** react-three-fiber reads `offsetX` (which the Browser pane
  scales, by a factor that changes while the pane does — ask it before every event), OrbitControls and drei's
  TransformControls read `clientX`, TransformControls also wants `pointerType: 'mouse'`, and capturing a pointer the
  browser never saw throws inside the controls and leaves them mid-drag: stub `setPointerCapture` in the test page. A
  click that "selects nothing" in such a test is first a question about the test.
- **Disposing a geometry frees the buffers of every attribute it holds, shared ones too.** The instanced edge lines of a
  batch share the edge positions of their module with every other batch of it: `InstanceSet.dispose` takes that attribute
  off before disposing and puts it back (React's strict mode disposes a set it goes on to use).
- **Measure the page with its own modules.** A dev page that imports `/src/state/store.ts` again after the file was hot-swapped
  gets a second store (and a second socket): my first "after" numbers were of a store nothing was listening to. Take the
  module's address from `performance.getEntriesByType('resource')`. A sandbox started through `scripts/web-sandbox.mjs` serves
  production React (`NODE_ENV` is set by its build): absolute times are lower than in `npm run dev`.
- **Made-up pointer events have to look real.** three's `TransformControls` ignores a `pointermove` whose `button` is not -1 and
  calls `setPointerCapture`, which throws for a pointer that does not exist; react-three-fiber reads `offsetX`, which a pane
  with a device scale divides. To drive a gizmo from a page: `button: -1` on moves, capture stubbed, R3F's coordinates scaled.
- **Our native paths read KiCad boards with kicadts, which knows fewer tokens than KiCad.** A dimension written as KiCad 10
  writes it (`suppress_zeroes`) stopped every path that parses the board with kicadts; kicadts's spelling (`suppress_zeros`)
  KiCad 10 refuses. Whatever is written into a native board is read back by both in a test.
- **`kicad-cli pcb export pdf --mode-single` ignores `--common-layers`.** The board outline given there was simply not
  plotted — the fabrication drawing and brief 158's assembly drawings came out without their board. On one page, the
  outline is one of `--layers`; `--common-layers` works with `--mode-multipage` only. Look at what KiCad plotted (rasterise
  it, `magick -density 110 file.pdf`), not only that the file is there.
- **One custom rule KiCad cannot read drops them all, silently.** A `.kicad_dru` with one rule whose expression KiCad's CLI
  does not know made `kicad-cli pcb drc` apply none of the file — the net classes' widths included — and report nothing
  wrong. So every rule written for KiCad is built from checked pieces only (names on one line, literal net names, known
  functions), and a native test puts every kind of scope into one file and checks one of them still bites.
- **A pointer-up bubbles to the board even when its pointer-down stopped.** A Shift+click on a component (no drag started)
  ended in the board's handler as a click on the empty board, which picks a region and clears the selection. A press that
  begins on a component is remembered and ends there.
- **A handler reads the selection as of the last render.** Two clicks dispatched in one task both saw the selection from
  before either; a handler that builds on the selection reads `useApp.getState()` at the moment it runs.
- **Escapes typed into a command can reach the file as the characters they name.** A regex written `\u0000-\u001f` in an
  edit script reached the file as raw control characters, and a `\n` meant for a TypeScript string as a real newline. Write
  such escapes with `chr(92)` in the script (or with the editor), and scan what changed for control characters.
- **The PCB's ratsnest took 0.9 s, and the window did it for every step of a drag's preview.** The copper's connectivity
  tested every via, pad and track against every edge of the pours' outlines (14,564 corners on H1), building an array of
  edges for each test, and compared the islands of a fill pairwise with a sweep that went quadratic. It was correct and
  slow, and nothing measured it: the first sign was the owner's frozen window. Before calling a geometry function from a
  render or a gesture, time it on H1; for polygons, ask the grid of `core/pcbZoneGeometry.ts`. And measure stalls with a
  heartbeat (`setInterval` that records gaps): in an offscreen Electron window `PerformanceObserver('longtask')` reported
  nothing at all.
- **A highlight in a layer's colour vanishes on that layer.** The first marks of the rule check painted violating tracks in
  the error red — on top copper, which is drawn red: the halo and the hatch disappeared into the track. What marks something
  over copper takes a colour no layer has (`--pcb-violation`), as Altium's green does.
- **Python's `write_text` writes CRLF on Windows.** Its text mode turns `\n` into `\r\n`; an edit script that read a file and
  wrote it back that way turned an LF file into a CRLF one, which would have shown as every line changed. Write bytes
  (`write_bytes(text.encode())`), or keep the file's own line endings as `pe.py`-style helpers do.
- **A camera's near and far planes set once go stale.** The 3D board framed itself with planes fitted to that distance; zoomed
  out with the orbit controls, the far plane stayed and cut the back of the board off at an angle. A view the person zooms
  sets its planes from where the camera is, every frame (`clipPlanes` in `features/board/three/boardCameraFit.ts`).
- **KiCad matches its own colour names as written.** The stack-up's mask colour was written "green"; KiCad's list is "Green",
  "Red" …, compared case-sensitively, so the 3D exports never had our colour. Write a name KiCad defines exactly as KiCad saves it.
- **Windows PowerShell writes UTF-8 with a byte-order mark.** `Set-Content -Encoding utf8` in PowerShell 5.1 (the one
  `powershell.exe` is) starts the file with EF BB BF; the native router's `manifest.json` written so was refused by the
  server's `JSON.parse`, and the router read as unavailable until the mark was taken out. A script that writes JSON or
  anything a program parses uses `[IO.File]::WriteAllText(path, text, [Text.UTF8Encoding]::new($false))`.
- **An event sent to an element skips hit testing.** Brief 176 was tried by dispatching `pointerover` on a track, and passed;
  in the owner's window nothing lit, because a module's footprint body lies over most tracks and the pointer reaches the body.
  What depends on what is under the pointer is tried with real input: `webContents.sendInputEvent({ type: 'mouseMove', x, y })`
  in an offscreen Electron window goes through Chromium's own hit testing (`out/sbx/mouse.cjs` did it), and
  `document.elementFromPoint` says what a click there would reach.
- **A "pointer is over it" flag goes stale under a still pointer.** The view cube asked the view's own flag, kept from the
  canvas's pointermove and pointerleave: the cube coming up under the pointer took it off the canvas (pointerleave), so once the
  cube was used, Ctrl pressed again with the mouse still brought nothing — and a test that dispatched events on the canvas never
  saw it (brief 192, found by the owner). Whether the pointer is on something is asked when it matters: the last pointer
  position, kept from window's pointermove, and `document.elementFromPoint` there (`onView` in `features/robot/cube/cameraPose`).
  Keys in an offscreen Electron window are real too: `sendInputEvent({ type: 'keyDown', keyCode: 'Control', modifiers: ['control'] })`.
- **React's `onPointerLeave` is not the DOM's `pointerleave`.** React makes it from `pointerout` and its related target, so a
  `pointerleave` dispatched from a test page does nothing; a test of leaving dispatches `pointerout` with `relatedTarget`
  outside, or moves over another element.
- **A card drawn by drei's `Html` sits inside the canvas's element.** Its own React root is below the element three's events
  listen on, so a click on a button of the card also reached the 3D view, which found nothing under it and took it for a click
  on the board (brief 171 then let the component go). The card stops pointerdown, pointerup, click and double-click itself, and
  the missed-click handler counts only clicks whose target is the canvas.
- **In Zod 4 a record keyed by an enum wants every key.** `z.record(z.enum(rules), …)` refused `{ pin_not_connected: 'warning' }`
  for missing the other forty-two rules: the tool could only set them all. A record that takes some of its keys is
  `z.partialRecord`. Call a tool with what an agent would send, not only with what its test was written to send.
- **A command is given the server's library, not the project's lookup.** `applyCommand` receives the library (built-in and user
  modules); a project's own modules and the standard parts are found through `makeLookup(project, library)`. `pcb.align` passed the
  library on as it was, so it found catalogue parts alone, and its test passed because it handed the command a full lookup. A
  command that looks modules up builds the project's lookup, and a test of it gives the command what the server gives it.
- **A tool dropped an argument it did not take, and said nothing.** The MCP SDK builds a tool's input from its shape and strips
  keys it does not know: `connect_pins` with `name` (its parameter is `netName`) made a net called N$1 and answered as if it had
  done what was asked. Every tool's input is now strict (`server/mcp.ts`): an unknown argument is refused by its name. A new tool
  gets this by being registered through `tool()`; nested objects are strict where their schema says `.strict()`.
- **drei's `Html` mounted before the canvas's events are connected stays empty.** It picks its container (`events.connected`, else
  the canvas's parent) when it mounts and renders its children into a root made there; when the 3D board opened with a part already
  selected, the events connected a moment later, the container changed, a new root was made — and nothing rendered into it. Later
  selections worked, so it looked random. `ComponentCallout` keys its `Html` on whether the events are connected, so it mounts again
  once they are. Anything new on drei's `Html` that can be there when a canvas first opens needs the same.
- **A slicer that ends with 0 has not necessarily sliced.** PrusaSlicer's console program ends with 0 and writes no file for a part
  outside the print volume ("All objects are outside of the print volume" on its error stream). Whether a tool did its work is
  read from what it was to make — the file, and the line that says it was written — not from its exit code alone.
- **A method named like one of the base class's replaces it.** A private helper `once(key, ask)` on a service that extends
  `EventEmitter` took the place of the emitter's `once`: the type-checker said so (TS2416), which is the only reason it was seen.
  A class that extends `EventEmitter` does not name a method `on`, `once`, `off` or `emit`.
- **A listener wired before what it calls exists.** `slicer.on('change', () => broadcast(…))` stood above `const broadcast` in
  `http.ts`, and the slicer was looked for at once: without a slicer the search ended in the same tick, the event fired, and the
  server threw "Cannot access 'broadcast' before initialization" — only in the tests, where no slicer is installed; in the sandbox
  the search took a second and hid it. A service made early in `startServer` starts nothing by itself.
- **A profile's defaults refuse a setting that looks harmless.** 100 % infill with the print profile's own pattern (gyroid) is
  refused by PrusaSlicer; only the real slice of the hexapod's cover line found it. Settings laid over somebody else's profiles
  are tried on every sample part, not on one.
- **A slicer that takes a profile it cannot resolve slices with its defaults, and says nothing.** A settings file for OrcaSlicer
  that only named a system preset (`"name": "Bambu Lab P1S 0.4 nozzle"`, no `inherits`) was accepted and sliced with exit 0 — for a
  200 × 200 mm bed and no printer model at all. Whether the profiles took is read from the sliced file (`; printer_model`,
  `; printable_area`), which the native test does; an exit code and a file are not proof.
- **A program without a console opens one for its help.** OrcaSlicer's `--help` attaches to the parent's console or makes one:
  from a terminal it printed nothing to our pipes, and from the app it would have flashed a window. Ask such a program for
  something silent (`--info` with a log file) to learn its version.
- **A setting of the plate is not a setting of the process.** `curr_bed_type` written into the process preset was ignored and the
  command line's default — Cool Plate — refused the first PETG part (exit −61); every PLA part before it had passed. Slice a
  part of each material the sample uses before calling a slicer wired.
- **What a maker does not publish is not known from memory.** The first draft for Bambu Lab printers — written before the
  sources were read — started a print with `gcode_file` and named the X1 Carbon `BL-P001`: the open programs for these printers
  send `project_file` for a wrapped 3MF (one report has `gcode_file` failing with every path) and the printer names itself
  `3DPrinter-X1-Carbon`. Where there is no specification, read the programs that work, name them beside the fact (section 2b),
  and say that nothing was tried on the device.
- **A stand-in can be kinder than what it stands for.** The first FTP stand-in kept a file it had just refused, and the first
  tests ran over plain sockets, so nothing of what a printer really asks for — implicit TLS, a certificate nobody signed, a data
  connection that must resume the session — was exercised. A protocol client is tested over the transport it will use: a TLS
  stand-in with a throwaway certificate (`server/printer/standInCert.ts`) and a server that refuses what the real one refuses.
- **An FTP reply is read before the data connection is waited for.** A server protects the data connection only after it has
  agreed to the file: a client that waits for that handshake first turns "553 Could not create file" into a half-minute timeout.
  `store` in the Bambu Lab add-on (`addons/bambu-lab/index.mjs`, where the wire clients moved with brief 200) reads the reply to STOR, then waits.
- **An answer that comes in pieces must not take away what is shown.** When `wires.shapes` began to answer with the wires laid
  so far, the window kept only what the answer named: a wire still being laid was in neither list, so every pose that came to
  rest dropped its wires onto their routes and brought them back 0.7 s later — two jumps where there had been one, found only
  because the vertex count of the wires was sampled over time (it dipped). A partial answer replaces what it brings; the rest
  stays as held, each wire with what it was laid for (`heldAfter`).
- **A step timed one macrotask later takes the browser's own rendering in.** In a Browser pane that is visible, "the change,
  then one `MessageChannel` task" read 12–15 ms for a step that a profile put at 1 ms: the page was laid out and painted in
  between. React's synchronous work for a store change is flushed in microtasks — time three `await null` after the change,
  and check once that the effect you mean has run by then (the wires' buffer version had).
- **What a sandbox's robot looks like depends on what its server has answered.** The same robot drew 405 thousand, 528
  thousand or 2.07 million wire vertices in one session — wires along their routes, some laid, all laid — and after a
  restart the server never laid them again (its 120 s limit). A before/after taken across such a change measures the
  change of state: record what the scene holds (vertex counts, draw calls) before and after every run.
- **A stretch of a large buffer can cost the whole buffer, and "dynamic" made it worse.** `addUpdateRange` sent 0.5 MB
  where 19 MB went before, and the whole frame still cost 3 ms more than a frame: the driver seems to copy the buffer it is
  sent a part of. `DynamicDrawUsage` on those buffers made it 10 ms. Several smaller buffers (the wires in bunches) cost
  nothing. Measure the whole frame (a pixel read back), not only the page's share, when changing how buffers are sent.
- **A pointer handler on a group has the view look through the whole group at every pointer move.** react-three-fiber
  casts a ray at everything under an object with `onPointerOver` / `Out` / `Move` on every move — the robot's group while a
  joint can be dragged — and three tries every triangle of a plain mesh: 185 ms a move on the large robot, most of it the
  wires. A mesh of many things gets a `raycast` of its own that asks boxes first, and a drag that follows the pointer by
  itself switches the view's events off (`setEvents({ enabled: false })`) and on again when it ends.
- **A time limit that runs while a request waits its turn fails the wrong request.** `WorkerHost` posted every request to
  its worker at once, each with its 120 s running: behind one long job every request that was only waiting ran out with
  it, and the stop rejected them all. A worker now takes one request at a time and times it from its start. A queue in
  front of a single-threaded engine belongs to the host, where it can be seen and ordered, not to the engine's inbox.
- **`Buffer.slice()` is a view, not a copy.** `decodeMesh` copied its input "into an aligned buffer" with `data.slice()`;
  of a Node Buffer that is the same memory — and a file under 4 kB read with `readFileSync` sits somewhere inside Node's
  shared pool, so the header was read from the start of the pool: "Not a Robot Studio mesh". Only small meshes, only read
  from disk, so only after a restart. `new Uint8Array(data)` copies.
- **A `catch` that returns "nothing" hides the fault for good.** The wire service made a part's shape inside
  `try { … } catch { return null }` ("a module the kernel cannot build is not an obstacle"): the decoder's fault above, a
  lost worker, anything at all became a part no wire was kept out of — kept for the session, with no word anywhere.
  Catch what you mean to (the kernel's refusal), say the rest (`console.error`), and do not keep a failure that may pass.
- **All-or-nothing work fails all at once when the design grows.** Laying a robot's wires as one job was two seconds for
  the hexapod and could never finish for 387 long wires: each attempt cost 120 s of a core and kept nothing, and every
  question started another. Work done once for each of many things is queued by thing and kept as it ends (section 5e).
- **A stretch without an idle sample in a CPU profile is not the thread being held.** Work that gives the thread back
  with `setImmediate` still reads as one long stretch when other work is waiting. How long a request really waits is what
  a socket client measures that pings every 25 ms (`wslag`-style); the profile then says whose stretch it was — here the
  ten seconds were the joint-travel analysis, not the wires.
- **A hidden Browser pane gives the 3D view no size.** react-three-fiber makes its scene only once its box was measured,
  and a hidden pane runs no ResizeObserver: the page was connected and the robot's outline was there, but the canvas was
  300 × 150 with no scene, and nothing asked for wires. Set a viewport (`resize_window`) and dispatch `resize` before
  judging anything the 3D view does. And `preview_start` opens the tab without `?port=`: go to the sandbox's address at once.
- **A popover inside a bar is clipped.** The list of background jobs opened upward from the PCB's status bar, which has
  `overflow: hidden`: it was there and invisible. Anything that opens from a bar is portaled to `document.body` and placed
  from its anchor's rectangle.

- **A feature's own prefix does not make a class name free.** The Make sheet's route column was given the class `bd-route` —
  which `build.css` already used for the pill that says how a controller is programmed (`inline-flex`, `nowrap`, bold): every
  route ran off the table on one line. Before naming a class, search the feature's own style sheet for it too, not only the
  shared ones.

- `Element.scrollIntoView()` returns a Promise in current Chromium. Never write
  `useEffect(() => el.scrollIntoView())` — React treats the returned Promise as a
  clean-up function and the whole tree crashes. Use a block body.
- Editing anything in `src/core`, `src/server` or `src/main` restarts the Electron main
  process in dev. The project is autosaved and reloads, but undo history and the agent
  activity log are in memory and reset.
- If `node_modules/electron/dist` is missing after `npm install` (the binary download
  did not run), run `node node_modules/electron/install.js`.
- A covered Electron window stops painting by default; `src/main/index.ts` disables that
  on purpose so `capture_view` is never stale. Do not remove those switches.
- `capture_view` waits for `.app[data-workspace]` to match before capturing. Keep that
  attribute on the root element.
- The toolchain is TypeScript 7 / Vite 8 / Electron 45 / React 19. `tsc` is only used for
  type-checking (`npm run typecheck`); Vite does the builds.
- MCP clients drop a tool call after about a minute. Anything that can run longer
  (installs, a first build, waiting for the user's approval) must answer early with
  "pending" and let the agent poll — see `settleWithin` in
  `src/server/mcp/firmwareTools.ts`. Do not add a tool that just awaits a long job.
- Never guess a serial port. On this machine COM4/COM5 exist with no board attached;
  `choosePort` in `src/core/programFlow.ts` only auto-selects a port the toolchain has
  identified as the right board, and otherwise asks.
- Downloads are pinned or allow-listed in `src/server/firmware/releases.ts`. Module data
  and agents must never be able to supply a download URL.
- **A half-saved change can take the running app down.** The dev watcher rebuilds after
  every single file write. On 2026-11-13 an edit that called a function was saved a
  moment before the edit that imported it; the app failed at start-up, electron-vite
  ended the whole dev session, and the owner's window stayed closed for ten minutes
  until it was noticed. `scripts/dev.mjs` now restarts the app after a failed start, so
  the next save heals it — but still: when a change spans files, write the *provider*
  (new file, import, export) before the *caller*, and check `/health` after editing
  `src/main` or `src/server`.
- A sandbox started on a data folder that another sandbox still holds exits at once with
  code 0 (Electron's single-instance lock) — and your MCP calls then reach the *old*
  instance and its old code. Stop the previous one first; find it with
  `netstat -ano | findstr :7811` (`Get-NetTCPConnection` missed it here).
- The sandbox loads its UI from the dev server: if `npm run dev` is not running, its
  window is blank and screenshots are black. Check `http://localhost:5173` first.
- `electron.vite.config.ts` is read once: after changing it (for example adding the
  kernel worker entry) restart `npm run dev`, or the new file is never built.
- **A file rewritten in place can be served empty.** A script that opens a source file
  for writing truncates it first; the dev server's watcher read `motors.ts` in that
  instant, cached an empty module, and every window went black with "does not provide
  an export named …" until the file changed again. Write to a temp file and rename it
  over the original (as the Edit tool does), and after a scripted edit check that
  `http://localhost:5173` still renders. A window that failed to load does not recover
  by itself — reload it, or restart the sandbox.
- **The owner's window sat on "Connecting…" for a long time and nobody noticed.** The
  UI's store is filled by a greeting the server sends once, when the socket connects.
  Editing `store.ts` hot-swapped an empty store into the running window; `/health` and
  every MCP call kept answering, and `capture_view` returned a picture of the loading
  screen without complaint — a picture that was not looked at. What is in place now: a
  store that comes to life on an open socket asks for the greeting again (`hello`);
  a change to `store.ts` reloads the page; the window retries a failed load;
  `capture_view` reloads a window that is not showing the studio and fails if it still
  is not. What to do: after touching the renderer's store, the server or the Electron
  shell, capture the owner's window **and look at the picture** before saying the app
  is fine. `/health` only proves the server is up.
- The EDA core is loaded by **path** (`eda/index.mjs`), with `/* @vite-ignore */` on
  the dynamic import so the bundler leaves it alone. If `eda/node_modules` is missing
  every board tool answers "The EDA core is not installed" — run `npm install` (its
  postinstall fills `eda/`). A new worker entry (`eda-worker`) needs a restart of
  `npm run dev`; until then the app routes in the server's own thread.
- The Browser pane's coordinate clicks miss when a viewport size is emulated on the tab
  (a click "on the time line" landed elsewhere and looked like a broken control). Click
  by element ref, or dispatch the pointer event from the page, or test at the pane's own
  size. A WebGL view in a background tab also stays black until something redraws it.
- **A token that is not a plain colour breaks whoever parses it.** The tokens for lines
  became `rgba(…)` with the two themes; Monaco draws a colour it cannot parse bright
  red, so `features/code/monaco.ts` turns every token into `#rrggbbaa` first. three.js
  cannot read tokens at all: the scene's colours are in `three/theme.ts`, and its
  `background` must be changed together with `--bg-0`.
- Shell heredocs eat backslashes: a patch script with `\'` inside a heredoc matched
  nothing and stopped half-way through a set of files (the earlier files were already
  written). Write patch scripts with the editor's Write tool, and dry-run a set of
  edits that must land together before applying it.
- A patch script that inserts JSX attributes must put them **inside** the opening
  tag: one that landed after the `>` left `PartObject.tsx` unparsable for a minute, in
  the owner's live window. For JSX, rewrite the element (or the file) instead of
  splicing text into it, and check the dev server still serves the file.
- A click is not a drag: `PartObject` ignores a click whose cursor travelled more than
  3 px (`e.delta`), otherwise orbiting or dragging a joint re-selects whatever is under
  the cursor on release. Anything that starts a drag from a part must also switch the
  orbit controls off for its duration (`useBodyDrag`).
- A new runtime dependency (like `@mujoco/mujoco`) needs a restart of `npm run dev`:
  the list of packages kept external is read once, and a package bundled by mistake
  cannot find its `.wasm`.
- Monaco: (1) this version's import paths are `monaco-editor/editor/editor.api`,
  `monaco-editor/features/register.all`, `monaco-editor/languages/definitions/<lang>/register`
  and the worker `monaco-editor/editor/editor.worker?worker` — older paths
  (`esm/vs/editor/edcore.main`, `basic-languages/…`) do not exist; (2) a colour Monaco
  cannot parse is drawn **bright red** — the theme was defined when the module loaded,
  before the stylesheet with the tokens was applied, so every token read as empty.
  Define the theme when the first editor opens; (3) keyboard shortcuts of the window
  must ignore keys typed inside `.monaco-editor`.
- Very long shell commands are cut off by the tool that runs them (a heredoc of a few
  kilobytes ended mid-way, twice). Put long patch scripts in a file and run the file.
- A mate does not define the spin of the part about the mated axis: `solveMate` turns
  part b the least it can from where it already is. Place a part with the right
  rotation first, then mate it; the sample's assembler checks that the mate did not
  move it.
- A touching fit must share no volume: threads are modelled at their nominal diameter
  (an M3 screw in a nut, a standoff, or a hole meant to be tapped is Ø3 in a Ø3 bore).
  A part modelled without its holes (a board, a servo tab) makes every screw through
  it an interference.
- The Browser pane and the Electron window are the owner's views. For a demo, a
  screenshot or a destructive experiment use `npm run sandbox` (port 7811) or the
  headless tests, not the owner's project.
- **A sandbox is found by its port, never by its command line.** Every agent's sandbox can be `node out/sbx/start.mjs` in a
  worktree of its own, on a port of its own: stopping every node process whose command line says `out/sbx/start.mjs` stopped
  other agents' sandboxes too (2026-11-19). Find yours by the port it listens on (`Get-NetTCPConnection -LocalPort <port>`)
  and stop that one process.
- **The listener wired before what it calls existed — again.** The add-on service was made beside the printer service in
  `startServer`, its `change` listener calling `broadcast`, which is declared a hundred lines further down, and it was started
  at once: with no add-on installed its start ended in the same tick, the event fired, and `list_addons` answered "Cannot access
  'broadcast' before initialization" — in the end-to-end test only, as with the slicer before it. A service's listeners that
  broadcast are wired where the others are, after `broadcast`, and it is started there.
- **A Browser pane shows the left of a wide page, not a smaller picture of it.** With the viewport emulated at 1400 px, and at
  the pane's own 1024 px, the screenshot was the left 800 px at full size: the right half of a form was never in the picture,
  and shrinking the page with CSS zoom or hiding a column only broke its layout. Ask the page for the boxes
  (`getBoundingClientRect` of each field) and judge the layout by the numbers — that is how the AMS boxes were found to be
  32 px wide in a 220 px label grid.
- **A stopped sandbox may still be running, and the next one moves to another port.**
  Stopping the shell that started `npm run sandbox:web` left its Node server alive;
  the next sandbox found its port taken and quietly took the next one, so the calls
  meant for the new code reached the old server ("tool not found" for a tool that
  was in the build). `Get-NetTCPConnection` and `netstat` showed none of them here.
  After starting a sandbox, ask *that port* for `/health` and for a tool you expect;
  to stop one, find it with `Get-CimInstance Win32_Process` (command line
  `web-sandbox`), tell yours from another agent's by start time, and stop the pid.
  Look at the start times every time: on 2026-11-14 "every sandbox but the pid I saw an
  hour ago" stopped two, one of them another agent's that had been restarted since.
- **Short class names in `app.css` are global.** A row given the class `empty` (a group
  with no parts) was thrown over the whole panel, because `.empty` is the empty-state
  overlay (`position: absolute; inset: 0`). Before naming a state class, search the
  style sheets for it; prefer a name that says the thing (`no-parts`). And a feature's
  style sheet does not win over `shell.css` at equal specificity: `.controls-dock`
  lost to `.dock` and the dock ran under the Controls panel — write `.dock.controls-dock`.
- **A blanket rename reaches into code.** Renaming the command `part.route` to
  `wire.route` by search and replace also rewrote every `part.route` *property access*
  in the same files (the type-check caught it). Rename a command with its quotes
  (`'part.route'`), and type-check before anything else.
- **Two files whose names differ only in case are one file here.** `FileTree.tsx` and
  `fileTree.ts` in one folder: Windows keeps one, the type-checker refuses both. Name the
  pure model of a component differently (`treeModel.ts`, as the outline does).
- **A file does not keep the sign of a zero.** A project that went through JSON has `0`
  where the one in memory had `-0`, and `toEqual` tells them apart: compare a saved
  project with `JSON.parse(JSON.stringify(...))` of the one in memory.
- **A wire dropped into a far pose lands on the wrong side of a plate.** Laying a wire
  straight into a pose far from the built one started it inside thin parts, and it came
  out on either side — threaded through. Wires are taken to a pose in stages
  (`WireService.bring`); a thin plate also fits between two points of the chain, so the
  middle of every link is kept out of the solids too. And a clash threshold must not
  decide what a connection is: the overlap at an end is told by touch, separately.
- **What made the first wires slow was how they were drawn, not what they were.** One
  tube geometry and one draw per wire, rebuilt on every change; then drei's `<Line>`,
  which throws its material away whenever its points change (the shader is linked
  again), with world-unit widths whose shader works out a capsule per pixel — and whose
  round ends, see-through, add up to a circle at every joint. Many small things that
  move together go into one buffer that is written in place and drawn in one call
  (`three/tubes.ts`). And a picture taken while the camera is still easing after a zoom
  gives coordinates that are stale a moment later: wait for the view to stand before
  clicking by coordinate.
- **An inline SVG does not inherit `color` past its own `color` attribute.** The sheet
  is written with `color="#000"` so that it is black when opened by itself; shown inline
  in the window it stayed black on the dark paper until the style sheet set `color` on
  the `svg` element itself (a rule on the element beats its attribute; a value inherited
  from the parent does not). The same holds for `fill` and `stroke` given as attributes.
- **A dialog opened from a floating panel is trapped in that panel's layer.** The
  inspector card floats in a stacking context of its own, so a `position: fixed`
  backdrop rendered inside it sat under the top bar. Render such a dialog with
  `createPortal(…, document.body)` (the theme lives on `:root`, so the tokens follow).
- **A window does not come back the size it was given.** At a display scale of 150 % a window created at
  1240 × 820 reports 1243 × 824, and `setBounds(getBounds())` adds a pixel each time: a layout restored on
  every start grew by itself. `setExactBounds` in `src/main/windows.ts` measures the overshoot and asks for
  that much less; the saved bounds were then the same over repeated restarts. Check anything that stores
  window geometry by restarting it several times, on the owner's scale.
- **Capture the pointer when the drag starts, not when the button goes down.** Captured on pointerdown, a
  row's own buttons (Delete) stopped being clicked: the click goes to whoever holds the capture. `tearOff`
  listens on the window until the cursor has travelled, captures then, and swallows the one click that ends
  a drag.
- **A page can be newer than its server.** A greeting without the new `windows` field (a tab pointed at a
  server from before) crashed the top bar on `undefined.flatMap`. In development the page is hot-swapped
  before the server restarts: a field added to the greeting is read with a default.
- **`.claude/launch.json` is tracked.** A sandbox entry added to it for a session shows up in `git status`:
  take it out again before committing.
- **Monaco's peek views cannot be narrowed.** They are zone widgets laid out at the editor's full
  width (CSS on them clips their content), and Monaco reaches them from many places: Ctrl+Click
  on a declaration (`gotoLocation.alternativeDefinitionCommand`), several results
  (`gotoLocation.multiple*`), Peek actions, F8 and "View Problem" in a hover (the marker
  controller), the context menu. `editor/navigation.ts` closes each of those ways and puts a
  popup of our own in its place; a new Monaco feature that opens a zone gets the same treatment.
- **A hidden Browser pane gives a page no animation frames.** `tabs_context` says "hidden" and
  Monaco draws no lines (it renders on `requestAnimationFrame`), so nothing can be clicked in
  the editor. For a test in that tab only, `window.requestAnimationFrame = (cb) => setTimeout(() =>
  cb(performance.now()), 16)` and a `resize` event bring the lines back; a `resize_window` size
  gives the page a viewport.
- **A hot update can leave Monaco's old providers answering.** Editing `editor/providers.ts`
  while the window ran showed every inlay hint two or three times: the module's
  `import.meta.hot.dispose` did not take the old registrations away. The providers now dispose
  the set kept on `globalThis` before registering again. Anything registered with Monaco at
  module level does the same; and a provider answers only the range Monaco asked for.
- **Two `set` calls are two notifications.** `selectAssembly` clears the part selection and then
  sets the sub-assembly. A store subscription that closed the Details panel "when nothing is
  selected" ran between the two, and the panel closed on the way from a part to a sub-assembly. A
  subscription that judges several fields together looks a microtask later (`queueMicrotask`) —
  or the fields are set in one `set`.
- **A place's blanket rule restyles what is mounted inside it.** `.schematic-stage input, .schematic-stage
  select { … }` gave the Details panel's fields the stage's borders and padding the moment the panel was
  mounted inside the stage. A panel shared by several places is mounted beside such a container, not in it.
  And a style sheet can have one importer that everybody else relies on: deleting the old card took
  `inspector.css` out of the page — every file that uses a style sheet's classes imports it itself.
- **Two agents, one long line.** The PCB's view is a few very long lines that another agent was rewriting,
  uncommitted, in the shared checkout: a three-way merge of a change on such a line always conflicts. My
  change was written as an edit script (each edit finds its place exactly once, in the committed text and
  in their working text) and applied to both — the commit and their file say the same thing, and nothing
  had to be guessed. Where a file is shared like that, prefer new files and one-token edits.
- **A scaled ancestor doubles a 3D view.** react-three-fiber sizes its canvas from
  `getBoundingClientRect`, so a CSS `transform: scale(2)` on an ancestor (tried to magnify a
  screenshot of a panel) made the canvas twice its box and the part left the picture. Look closer
  with a smaller window instead. And in a hidden Browser pane CSS animations stand still: a panel
  that fades in stays at opacity 0 in every screenshot — switch its animation off in the test tab.
- **`windowsHide` hides a program's own window too.** Node's `windowsHide: true` asks Windows to
  hide the console *and* the first window the program shows. Measured here (2026-11-15) with a
  window far off every screen: a native (WinForms) window started that way reports
  `IsWindowVisible` false, started through a hidden `cmd.exe` it shows; a Tk window shows either
  way. Anything a person started that may open a window — a Python run, a button of an
  extension — goes through `spawnHosted` (`src/server/python/hosted.ts`), and is stopped with
  `killTree`: killing the child alone ends the shell and leaves the program running.
- **Through cmd.exe the program is a word like its arguments.** With the path's spaces escaped by
  carets (`C:\Program^ Files\nodejs\node.exe`) cmd finds the program, but the program then reads
  its own command line as `C:\Program` and `Files\nodejs\node.exe`: quote the path. And a batch
  script sees the quotes of a quoted argument (`%1` is `"there"`), so a word that needs none is
  left bare.
- **In the Browser pane's tree a button is called by its `title`.** A button with a tooltip is
  found by the tooltip's text, not by what is written on it ("Show what it sends" was found as
  "Prints the line each key sends …").
- **A tool that copies a file into the project is a tool that reads it.** `set_extension` first
  took any path on the computer; with `read_project_file` beside it, an agent that has nothing
  but MCP could have read any file of the person's. The review caught it: copying from disk now
  waits for the person's approval, as running does. An MCP tool that takes a path is checked
  for what the agent can get back out — a parsed model or a validated picture is not the file;
  a copy is. And "open" hands a file to the computer, which *starts* a program: it is allowed
  for pages and documents only.
- **An edit script that inserts must know it already did.** "Applied when the old text is gone" is wrong where the
  new text contains the old (an inserted line before an anchor): the second run inserted it again. Test `new in text`.
  And a regular expression with a repeat inside a repeat, run over 30 kB of JSON, never came back: format data with
  code that walks it, not with a pattern.
- **A footprint's name is a file name downstream.** KiCad's own names carry dots (`CP_Elec_6.3x5.4`); the fabrication
  bundle refuses a `.kicad_mod` with one. A standard part's footprint name has them replaced; the original is in its
  provenance.
- **In circuit-json the solder paste is an element of its own.** A `pcb_smtpad` alone gave copper and mask but an
  empty paste layer; each land needs its `pcb_solder_paste`.
- **KiCad decides where a teardrop is not needed from a fill that already exists.** `TEARDROP_MANAGER` leaves out a pad and
  track that share a pour of their net — judged with `HasFilledPolysForLayer`, on the pour's current fill. The private
  board of every native run is made with unfilled zones, so its first `--refill-zones` put teardrops on every ground pad in
  the ground pour. A board with teardrops is filled twice (`server/zones/provider.ts`). Before trusting what a KiCad tool
  derives in one headless run, read whether it depends on state its GUI board would already hold.
- **`sed -i` in Git Bash turns CRLF into LF.** Several files of the main checkout end their lines with CRLF; `sed -i` on
  them rewrote every line, which a three-way merge into a checkout others share would show as a change of the whole
  file. Edit such files with the editor or a script that writes the line endings it read, and compare them before merging.
- **A threshold meant for one case catches another.** "Goes all the way round" was first
  98 % of the turn; a hole crossed by another hole has lost more of its wall than that
  and vanished from the table. Loosened to 70 % it then called the round end of an arm a
  boss. Holes and bosses have different thresholds (`ROUND` in `core/drawing/bores.ts`),
  and both cases are in the tests.
- **Everything drawn through a post-processing composer is tone-mapped, the background too.** Plainly drawn, the scene's background colour reaches the screen as it is; through `EffectComposer` + `OutputPass` it goes through the tone curve like every other pixel and comes out darker (`#2a2e36` became `#181c25`). The studio's backdrop colours in `three/theme.ts` are what goes *in*, with what is seen beside them; white in is `#e2e2e2` on screen, the lightest the curve gives.
- **Another camera is another set of orbit controls.** drei's `OrbitControls` makes a new instance for a new default camera, with its target at the origin: whatever keeps the view (`CameraRig`) has to stand the camera and set the target again, and an effect that depends on the camera runs again on the swap — the fit effect re-framed the view on every switch of projection until it remembered which fit it had done.
- **A synthetic PointerEvent lies about where it is in an emulated viewport.** In the Browser pane at a device scale of 1.5, a `PointerEvent` dispatched from the page reported `offsetX` divided by 1.5, a `MouseEvent` with the same `clientX` did not — so react-three-fiber saw the press and the click at different places and picked nothing. Probe one event's `offsetX` first and scale the pointer events' coordinates by what it is off (the click stays as it is).
- **A screenshot of a hidden Browser pane can be older than the page.** The list of keys was open — the DOM said so — and the picture showed the view without it; the next picture had it. Before calling a panel missing, ask the page (`document.querySelector`), not only the picture.
- **A format added to the build has to be one every part of its process can be written as.** Giving every made part its drawing as PDF stopped `export_build` half-way on the hexapod: its circuit board is a made part too, and the drawing service refuses a board. No test wrote the sample's build folder — exporting it in a sandbox found it. The build plan now gives a board its STEP only, and a core test holds it to that.
- **What is derived from the libraries has to load them itself.** The catalogue's popular bearings came out empty: `catalog/bearings.ts` asked the library for them while the module that puts the built-in packages in effect (`core/library/builtin.ts`) had not run — only the electrical side imported it. Every module that reads the packages in effect imports `./builtin` itself (`bearings.ts`, `electrical.ts`); and a table converted by script must not drop a column that *means* something by being empty — the converter dropped the all-empty "speed with seals" column of an open-only series, and every bearing of it was offered sealed.
- **A prefix match needs to know what may follow.** "The longest designation the text starts with" turned 7204AC (25°) into 7204A (30°) and would have turned 62045 into 6204: a maker's suffix follows a number or a closure and starts with a letter (`bearingNamed`). Before matching loosely on a technical code, write down the codes that differ by one character.
- **Two open transcriptions can share a mistake.** bd_warehouse and the FreeCAD Fasteners Workbench both give ISO 4762 M20 the length range of M10 (16–100; the standard says 30–200), and both give set screws ranges no edition has: one table was copied from the other, so comparing them proved nothing there. A cross-check counts only between readings that are independent. Here the standards' own tables decided (`scripts/library/fastener-standards.json`) and 81 cells changed. Before trusting two sources because they agree, look for a mistake they share.
- **A column means what its source means by it.** In bd_warehouse a washer's `h` is its largest thickness, a socket's `s` its largest width, ISO 4017's `k` the largest height of product grade B, and what it lists as ISO 10642 has the head of DIN 7991; the workbench's `s_mean` is no nominal size at all. Every one of those numbers looks right. Before converting a column, find out which of the standard's values it is — nominal or largest, which grade, which edition — by holding a few cells against the standard's table.
- **An escape typed into a tool call can arrive decoded.** A regular expression for the byte-order mark, written into a script as `\uFEFF`, reached the file as the mark itself: invisible, and working until somebody edits the line. Test such a character by its code (`text.charCodeAt(0) === 0xfeff`).
- **A profile drawn from simple shapes is only right about one axis.** The first dimension drawing also drew a chip resistor and a servo: its end view hid the chip's body behind its two terminals, because "a wider shape in front hides this one" is only true of shapes on one axis. A drawing derived from stand-in geometry is offered where its rule holds and nowhere else (`partDrawing` returns nothing for a part built beside its axis).
- **State read from the store once does not follow it.** "Look through" in the Libraries dialog set the library to open in the store; the Add dialog under it was already mounted and had copied that value into its own state at mount, so nothing happened. What another dialog may ask of a mounted one is read from the store while mounted, and cleared once taken.
- **The Browser pane can go stale for good in a long session.** Its screenshots timed out or showed a frame from minutes before while the page's own DOM was right. A hidden offscreen Electron window gives the same pictures reliably and shows nothing on the desktop: `new BrowserWindow({ show: false, webPreferences: { offscreen: true } })`, `loadURL` of the sandbox, `executeJavaScript` for the clicks, `webContents.capturePage()` — with its own `userData` folder, and the theme set through `set_ui_state` on the sandbox's server.
<!-- STATUS:END -->

---

## 6b. Roadmap (owner's brief → work, in order)

Each item is done through the path in section 4: schema → command → MCP tool → UI →
check → status. Do not start an item by building its UI.

The roadmap below grew feature by feature. What the goal (section 0) still waits for is
measured in `docs/progress-report.html`; at its first evaluation (2026-11-14) the largest
gaps were, in this order: technical drawings and tolerances (brief 86 — a first version
was built the same day: item 11 below), mechanisms a humanoid needs (closed loops, more kinds of joint, linked and
mirrored sub-assemblies, parameters across parts), actuators and components for large
robots, dynamics and control for balance, and proof on real hardware (nothing designed
here has been built).

The owner's order (brief 20): **mechanical and 3D first**, on open-source cores (brief 21).

1. **Firmware build / upload with a guided Program flow** — *done 2026-11-13* (brief 16);
   upload still needs a run against a real board.
2. **Assembly hierarchy** — *done 2026-11-13* (brief 11, 12): sub-assemblies, drill-in,
   group move, deep copy, buy / make BOM. Linked instances are not built.
3. **Real CAD kernel** (brief 20, 21; section 2b) — *a to d done 2026-11-13*:
   a. ✔ Open CASCADE through `replicad`, in a worker thread behind `KernelApi`;
   b. ✔ geometry as a feature list, templates re-expressed on it;
   c. ✔ STEP import (geometry only);
   d. ✔ STEP and STL export — 3MF still open;
   e. ✔ volume, centre of mass, mass and inertia tensor come from the solids; real
      interference on the solids replaced the bounding boxes — a clearance (minimum
      distance) check is still open (`measureDistanceBetween` exists in the kernel);
   f. ◐ faces and edges are measured by the kernel and given to agents (`get_faces`);
      faces of made parts are picked in the 3D view and become mounting points —
      **still open:** edge picking in the window, picking on catalog parts, mating
      straight from two picked faces, sketching on a picked face;
   g. ☐ a feature editor for people (sketch → extrude, fillet … in the UI), and STEP
      models for the standard-part catalog.
4. **Joints and Motion Studio** (brief 13, 22, 24) on MuJoCo (section 2b):
   a. ✔ joints with limits and actuators on top of mates, forward kinematics, the joint
      travel test, the MuJoCo spike;
   b. ◐ MJCF generation from the project, the `SimEngine`, the standing analysis in
      diagnostics and `export_mjcf` are done — **still open:** meshes from the kernel in
      place of boxes, part-to-part contact, the engine in a worker thread, a stepper
      actuator (a position actuator with a quantised, rate-limited set-point);
   c. ◐ a slider per joint with live preview, and motions as data (keyframes, checks,
      collision test, inverse kinematics, the hexapod's walk — all over MCP) are done —
      and the **Motion place** (play, time line, edit a moment, record a pose, test for
      collisions) are done — **still open:** playback in the simulator, a gait run in
      the simulator before it is flashed, curves per joint on the time line.
   The reference hexapod (section 6c) is the test case for every step.
**The unattended run of the night of 2026-11-13 (briefs 29–34) — order of work.** If
you pick this up half-way, continue from the first item not ticked; tick items here as
they are finished and verified.

   N1. ✔ Mates hold and joints constrain dragging (brief 32) — `core/constraints.ts`,
       `features/robot/{mover,JointMover,useBodyDrag,bodyTravel,JointHandle,GroupMover}`.
       Verified by tests and in a sandbox: dragging a lower leg by its body, and by the
       knee's ring, turned only that joint; a Shift-drag of the foot moved coxa, femur
       and tibia together; the camera stayed still.
   N2. ✔ `core/commands.ts` (556 → 105 lines) and `server/mcp.ts` (692 → 130) split by
       domain; the tool list is byte-identical before and after.
   N3. ✔ UI redesign (brief 31): the mock-up is `docs/ui-mockup.html` (the shell); the
       new shell is built (section 5b), the renderer reorganised, and the Wiring, Board
       and Motion places rebuilt in small files — `docs/wiring.jpg`, `docs/board.jpg`,
       `docs/motion.jpg` show them as built. They were built without a mock-up of their
       own; the owner has not reviewed them yet.
   N4. ✔ Code editor on Monaco, VS Code's editor: `features/code/{monaco.ts,Editor.tsx}`;
       CodeMirror removed.
   N5. ✔ Schematic and PCB on an open-source EDA core (briefs 29, 33): evaluated and
       spiked (section 2b); the **PCB is on tscircuit** — autoroute, design-rule check,
       Gerber / drill / KiCad export, vias in the model, the Board place rebuilt in
       small files, the hexapod's carrier board routed and exportable. The **Wiring
       place is rebuilt** in small files (connected-pins view, connection list with
       highlight, tidy up) and stays home-grown: tscircuit's schematic renderer draws a
       static picture, and a sheet people wire by clicking pins has to be interactive.
       Added 2026-11-14: native KiCad schematic export, standard passive/connector
       vectors and sourced catalog entries, independent board sheets/layouts and
       the system connection overview. Native fabrication still requires review.
   N6. ✔ Verified 2026-11-14: 91 tests, the production build, the read-only smoke
       test, every new place looked at in a sandbox, the owner's window looked at after
       the last restart; committed and pushed.

   What the night did **not** do, in the owner's order of importance: a feature
   editor for people and the rest of face / edge picking (roadmap 3f, 3g); motions in the
   physics engine; several PCBs and the system flow view (briefs 14, 15); a review of
   the Gerbers by a person. (The ESP32 build of the sample's firmware was run the next
   morning, once the owner allowed the board package to be downloaded: it compiles.)

5. **Code structure pass** (brief 18): what is left under "Known debt" in section 8.
   Do it piecewise, with each feature that touches a file.
6. **Multiple PCBs** (brief 14): implemented 2026-11-14 with named board sheets,
   independent layouts, shared cable-net overview and board-scoped native exports.
   Real footprint libraries and physical cable routing remain follow-on work.
   The **system firmware flow view** (brief 15) remains a separate ticket.
7. **Code editor** — *done 2026-11-13*: Monaco. **The Code place as a JetBrains-style IDE**
   (brief 116, `docs/code-ide-plan.md`) — *2026-11-15:* ✔ C1 clangd's protocol and MCP,
   ✔ C2 the frame, ✔ C3 keymap and navigation, ◐ C4 colour (semantic tokens; TextMate
   grammars open), ◐ C5 run (serial monitor; terminal open), ✔ C6 the robot and the agent in
   the code. **Still open:** C7 Python (basedpyright), TextMate grammars, a terminal, split
   editor, call / type hierarchy, Replace in Files, the serial monitor on a real board.
8. **UI pass** (brief 9, 17): minimal, hierarchy-first layout.
10. **Wires that behave like wires** (briefs 56, 58) — *built 2026-11-14:* a wire as a
    chain of points (position-based dynamics) with its own length, pinned at its ties,
    stiff against bending below its bend radius, under gravity, pushed out of the solids
    through a distance grid per shape; laid by the server for the pose the window shows
    and for the diagnostics, which now also say "too short"; laid once per wire for what
    its shape depends on (brief 69), and drawn solid, all wires as one mesh (brief 72).
    **Still open:** joint travel checked for the wires after every change (the solver runs in worker threads,
    a portion of wires at a time, since 2026-11-19);
    wire against wire and against the ground; weight and drag in the MuJoCo model; flat
    cable as a kind ("from these pins to those, this long" already is all `add_wire`
    needs); a cut list of wire in the parts list; laying a route in the window.
9. **Second redesign** (briefs 35–41): mock-up and build both 2026-11-14 (section 5c) —
   ✔ two themes, ✔ the frame, ✔ the part card and its details, ✔ input links and the
   Controls place, ✔ motions as flows. **Still open** (see "Not built yet"): the inner
   layout of Schematic / PCB / Code / Parts, panels that fold in a narrow window, the
   list of motions as a card, an editor for links and flows in the window, Test drive
   on a real robot over Wi-Fi.
11. **Manufacturing drawings** (brief 86) — *first version built 2026-11-14:* typed
    tolerances on a made part (ISO 2768-1 class, ISO 286 fits or limits on holes and
    shafts found by what they are, roughness, finish, revision), views and a section
    from the kernel's hidden-line removal, one A3 sheet per made part with overall sizes,
    a hole table and a title block, written as SVG / PDF / DXF, the flat DXF outline of a
    sheet part, the checks, the MCP tools and the look at the sheet in the part card.
    **Still open**, roughly in the order a workshop would miss them: dimensions of every
    feature (radii, chamfers, slots, distances, threads) placed without overlap;
    tolerances on lengths and geometric tolerances with datums (ISO 1101); detail and
    auxiliary views, a choice of section; fits checked across a mate and tolerance
    stack-up; a check that the process can hold what is asked; 3MF with print settings,
    flat patterns, turning profiles, kerf; assembly drawings with balloons and a parts
    table; an editor for tolerances in the window; a part made from a sheet by a real
    workshop.

12. **The Build place** (briefs 94–99) — *mock-up and first version 2026-11-14:* ✔ the
    plan read from the design, ✔ the build folder and Export all, ✔ make files, ✔ board
    files, ✔ shopping list as PDF / CSV / print, ✔ how each controller is programmed, with
    the guided flow. *2026-11-19 (brief 174):* ✔ the five steps in the order of building, ✔ Make by
    shop with routes and bench work, ✔ the rules of each shop for agents and four checks, ✔ every
    board through order / assemble / test / program, ✔ assembly steps and kits, ✔ apps by platform.
    **Still open**, in the order a builder would miss them: the printer (item 21); prices and
    shops; a house's own assembly templates; what has been done, ticked off; assembly steps with
    pictures. (The Project place, briefs 90–93, was merged beside it on 2026-11-14.)

13. **The PCB on KiCad** (brief 107) — *planned 2026-11-14; IMP0 passed 2026-11-15:*
    `docs/pcb-kicad-plan.md`. In order: ✔ IMP0 the lossless reader (the generic tree of
    `spikes/kicad-import`, also on two Altium and two Eagle boards; Eagle conversions need a
    layer mapping, which KiCad's CLI cannot take), PCB1 the board
    model mirroring KiCad's objects (after brief 105 is in `main`), IMP1 opening KiCad
    boards and schematics, IMP2 Altium / Eagle / PADS … through `kicad-cli pcb import`,
    LIB1 KiCad's official libraries (SMT), ✔ ZONE1 copper pours filled by KiCad
    (with rule-area keepouts, briefs 117–119; `docs/verification/2026-11-15-pcb-zones.md`), ✔ TD1 KiCad's teardrops and
    ✔ STITCH1 via stitching on KiCad's fill (brief 151), ✔ SILK1 silkscreen and mask openings as native board graphics (brief 155), ✔ STACK1 the stack layer by layer, 1–10 copper layers, a mask and ink per side (brief 156; the rest of the way to Altium is `docs/pcb-altium-plan.md`), ✔ DRC1 KiCad's rule check as a panel and marks on the board, ✔ REPOUR1 regions rebuilt when asked, ✔ OUT1 ODB++, IPC-2581, IPC-D-356, drill map, assembly PDFs (brief 158), ✔ SHAPE1 the board's own outline and cutouts, ✔ MEAS1 a measure tool, ✔ PICK1 regions picked by area, adding by right-click, ✔ TP1 test points, ✔ PAD1 a pad's own mask and paste, ✔ FAB1 the fabrication drawing, ✔ RULE1 scoped rules, ✔ ARR1 arranging components (brief 159), KRT1 "Open
    in KiCad" for its professional editor, PKG1 boards stored as `.kicad_pcb` (owner's call).

14. **The schematic on KiCad** (brief 114) — *audited 2026-11-15:* `docs/schematic-core-audit.md`.
    ✔ wires dragged and stored, hops, pictures on symbols (our sheet, with MCP parity);
    ✔ the drawn wires, junctions and pictures exported to `.kicad_sch` in place of labels at
    every pin, with hop-overs on, and the system sheets plotted to PDF with `--draw-hop-over` in the
    fabrication package (2026-11-15). ✔ KiCad's symbol libraries and reading a `.kicad_sch` (brief 166,
    S3d, 2026-11-18: through KiCad's own netlist, not IMP1's tree). Not started: labels of each kind in
    our model; "Open in KiCad".

15. **Details where the card was** (brief 129) — *2026-11-15:* ✔ Robot and Motion, ✔ Schematic (a part, a
    connection; the sheet no longer jumps on a click), ✔ the PCB's Properties asked for and floating,
    ✔ the old card deleted; *2026-11-17:* ✔ the PCB's Properties told as a part's Details, with tabs and
    pictures (brief 153). **Still open:** details of a board in the System Overview, and `set_ui_state details` so an agent
    can show a person a part's details.

16. **Apps & tools: extensions of a project** (brief 133) — *first version built 2026-11-15:* ✔ the
    model and its commands, ✔ the files in the package (`extensions/`), ✔ taking files in over MCP
    (texts, files, a folder, a zip), ✔ running — hosted, asked once, stoppable —, ✔ the cards in
    Build, ✔ the Project place's view, ✔ one on the reference hexapod. **Still open**, in the order
    they would be missed: an extension's files in the Code place (listed, edited, run there);
    several jobs at once, so a control panel can stay open; making and editing one in the window;
    the MCP address handed to a running extension, so a panel can read the robot it drives; the
    extensions in the build folder; a web page of an extension shown inside the studio.

16. **How the robot is drawn** (brief 135) — *2026-11-15:* ✔ perspective / isometric, ✔ shaded with edges, shaded,
    wireframe, ✔ realistic (studio light, soft shadows, ambient occlusion), ✔ shared window state with MCP parity.
    **Still open:** a hidden-line style, standard views (corner, top, front, side) as buttons, exact models for the
    catalogue so realistic has something to show, the realistic display measured on a large robot, a picture
    exported from it at a chosen size.
17. **The standard library** (brief 134; its mechanical side and the packages are item 20) — *first version 2026-11-15:* ✓ resistors, capacitors, inductors as data with
    converted KiCad footprints, values, pictures, symbols; ✓ surface-mount lands through the PCB pipeline; ✓ MCP tools and
    the picker. **Still open**, in the order a board designer would miss them: LEDs, diodes, transistors and the common
    ICs' packages (SOT-23, SOIC, QFN — footprints with more than two pads), connectors; KiCad's STEP models on the 3D
    board; availability by size (which value exists in which case); re-valuing a part in place; the mechanical library
    (bearings, fasteners) in the same form; a check of rated voltage against the net.
18. **The schematic as an editor** (brief 136) — *2026-11-15:* ✓ touching connects (pin on pin, pin on wire, a wire
    clicked while connecting), ✓ a new symbol never lands touching, ✓ a two-terminal symbol turns in quarter turns
    (brief 138); *2026-11-16 (brief 150):* ✓ a box that selects, several symbols moved together, ✓ copy / paste /
    duplicate with the connections among the copies, ✓ mirror, ✓ no-connect flags, ✓ a net drawn with labels by
    choice, ✓ what the sheet shows that it is not marked on it, with the checks, ✓ Show on the PCB; *2026-11-18 (brief
    166, step S1 of `docs/schematic-feature-plan.md`):* ✓ the right-click adds at the point, ✓ a wire through corners
    clicked, ✓ a pin joined to a supply or a net by name, ✓ notes, ✓ align and distribute, ✓ a standard part's value
    changed in place, ✓ Find, ✓ pages and boards deleted and renamed from the menus; *the same day (step S2):* ✓ KiCad's
    ERC on the sheet, ✓ a page's frame and title block, ✓ lines, arrows and rectangles, ✓ a bend dragged by itself and a
    wire broken into one, ✓ a net's class from its wire, ✓ pages in order; *"Start S3", the same day, in batches — S3a:* ✓ the
    rule check's severities and pin map, ✓ a differential pair and a length set from a wire and written on it, ✓ a circuit
    repeated as channels; *S3b:* ✓ buses, ✓ 45° wires; *S3c:* ✓ the symbol editor with pins on four sides of a box, ✓ turned connectors; *S3d:* ✓ KiCad's symbol
    libraries, ✓ several units of a chip as one box, ✓ opening a `.kicad_sch`; *"continue", 2026-11-19 — S3e:* ✓ a component defined from
    nothing and changed whole; *S3f:* ✓ design blocks kept on this computer and placed in any project; *S3g (brief 179):* ✓ a chip's
    sub-components in a bundle, the footprint in Details; *brief 196:* ✓ the agent's loop, step A of `docs/schematic-agent-plan.md`
    (a page in one call, placement by connections, the page's review as rule modules); ✓ B, the electrical review (eight rules on
    the rails' voltages followed from their supplies). **Still open**: A4 (a page as a picture), C suggestions, D what any board needs (semiconductor symbols, manufacturing data, linked channels, SPICE);
    KiCad's design block libraries, KiCad's own units in the export.

20. **Mechanical libraries, as packages** (brief 148) — *first version 2026-11-16:* ✓ rolling bearings as tables (2,460
    from 1,418 rows), ✓ found by designation and by the room there is, ✓ libraries as packages in one published format, the
    built-in ones included, ✓ sources and adding a package with one click, with MCP parity after the person's yes;
    ✓ fasteners as tables, the same day (1,607 from 393 rows: screws ISO 4762 / 7380-1 / 10642 / 4017, set screws, nuts, lock
    nuts, washers, retaining rings DIN 471 / 472, pins ISO 2338 / 8734) under the catalogue's existing ids — converted from
    bd_warehouse and the FreeCAD Fasteners Workbench and held against the standards' own tables;
    ✓ the libraries looked through in the Add dialog, a part's dimension drawing from its data, and the libraries listed,
    paged and searched over MCP (brief 149).
    **Still open**, in the order a robot designer would miss them: the libraries published at an address (the owner's to
    name) and that address built in; a screw joint as one step — the hole, counterbore or countersink a screw needs, the
    length for what it clamps, its washer and nut — with a check of thread engagement and of a screw that is too long;
    property classes, and a screw's strength against the load on it; keys, E-clips, spring pins, heat-set inserts and
    standoffs as tables; other heads and drives (pan, Torx, low head, flanged); belts, pulleys and gears; a fit proposed for
    a bearing's seat and checked across the mate; bearing life from the load a simulation finds; exact models (balls, cages,
    threads, hexagon sockets) for the realistic view; filter fields in the Add dialog (bore and type; thread and length); the
    rest of the third reading of the fastener tables (the sizes it does not cover, the newest editions); signatures for
    packages once anybody but the owner publishes.

21. **The printer, and the workshop's machines** (brief 174) — *machines and calibration built 2026-11-19, after the Build UI.*
    In order: ✔ machines as profiles of the person's workshop (a printer's bed, nozzle and materials; a laser's bed and
    kerf; a mill's travel) kept per computer, with MCP parity, and every made part checked against the machine it is
    for; ✔ calibration — a gauge part made by the kernel (holes and pegs of standard sizes), printed, measured with a
    caliper and entered per material; a first estimate by the agent from what is known of the printer, marked as
    estimated until measured; hole compensation then a number the Make sheet shows (a check of toleranced holes against
    it is still open); ✔ a slicer core behind
    an interface — PrusaSlicer, the owner's choice (brief 183): a pinned, verified download, run as a job in the
    background, with the part's print settings as numbers as its input; ✔ sending the sliced part to the printer
    (a folder, PrusaLink, OctoPrint, Klipper / Moonraker) after the person's approval, as a job — against a stand-in,
    not yet a real printer. ✔ any printer sliced for without a question, with a generic profile where it names no
    maker's profiles (brief 185). **Still open**, in the order they would be missed: a real printer at the other end;
    ✔ a printer's maker profiles found by themselves from its name and bed, and the printers of the network that announce
    themselves found by multicast DNS (brief 185); further maker profiles fetched from PrusaSlicer's online repository;
    ✔ PrusaLink found, and a Bambu Lab printer found and linked — FTP to its card, a print through its own broker — against
    stand-ins (brief 185); reading a Bambu Lab printer's reports back (did it start, an error, progress, what is in its AMS); several pieces on one plate; ✔ OrcaSlicer as a second core, for Bambu Lab printers and for two compensation numbers (brief 185); ✔ the bed plate said by the person and sliced for, ✔ the AMS's slots on a Bambu Lab printer's link, in its add-on (briefs 185, 200); OrcaSlicer's own project file sent to a Bambu Lab printer; a layer preview; the sliced mass and time back
    into the parts list; watching a print; ☐ the same for a laser's and a mill's files (kerf, nesting, CAM hand-off).

19. **A robot that can really be made** (brief 137) — the six gaps named to the owner on 2026-11-15, in order:
    ◐ **1 every feature says how it is made** — *first version 2026-11-15:* material grades, stock, the route as
    typed steps with their holes, threads, the checks for what is unsaid, on the drawing and in the build folder.
    ☐ **2 manufacturability checks per process** — what a print, a laser, a mill, a drill can and cannot make
    (walls, overhangs, bed size; hole against sheet thickness, bend radius; corner radius against the tool, deep
    pockets, tool access; a fit against the step that makes it), screws (length, thread engagement, tool access),
    fits across a mate and tolerance stack-up, and the strength of the part itself.
    ☐ **3 drawings a workshop can work from alone** (item 11's open list; assembly drawings).
    ☐ **4 modelling depth for agents** — sketches with arcs and slots (the constrained sketches of the
    `mechanical-design-modeling` branch), patterns, mirror, sheet metal with its flat pattern, parameters shared
    by mating parts, linked copies, closed loops and couplings.
    ☐ **5 complete outputs** — 3MF with print settings, kerf and nesting for a laser, assembly instructions,
    suppliers and prices on the buy list.
    ☐ **6 a real standard-part library** — exact models, more kinds (pins, rings, inserts, belts, gearboxes).
    The measure of all six: the hexapod made from this output.

21. **A fluid Robot place** (brief 175) — *2026-11-19:* ✓ parts drawn once and moved by transform, ✓ structural sharing of
    the project in the window and on the server, ✓ wires and the standing analysis off the server's thread, ✓ a
    sub-assembly or a part edited in a window of its own from its hierarchy, ✓ identical parts drawn as instances, their
    edges too, measured on a robot of 4,366 parts, ✓ a pose that costs what moved: the kinematics on an index and worked
    out from the pose before, the wires' mesh in bunches with boxes, only what moved sent, a ray tried stretch by stretch.
    ✓ the server's wire laying on a robot of hundreds of long wires: a queue of wires, a portion at a time on up to four
    threads, the window given what is laid so far.
    **Still open**, in the order they would be felt: the joint-travel analysis off the server's thread (ten seconds of it
    on that robot at start); laid wires kept across restarts; every joint at once on such a robot
    (the physics drive: every tube built and sent again); only what changed sent to the windows after a command; the design rules and the autosave's packing off
    the server's thread; face picking on batches (it draws every part by itself); different shapes of one material drawn
    together (`BatchedMesh`) for robots with few copies; wires that follow the gizmo while it moves; a feature editor in the
    part's window (item 3g); the same measurements in the owner's window and on a weak GPU.

22. **Settings** (brief 180) — *2026-11-19:* ✓ one table of settings with the person's own and a project's over them, ✓ the
    Settings place behind the gear with pictures of what a choice does, ✓ the Workshop, Agents, Programs and Libraries under the
    line. **Still open**, in the order they would be missed: the person's settings kept on their account once people sign in
    (scope `user` only); settings of Motion and Parts; a printer's settings for slicing when the slicer comes (item 21); paths
        of KiCad and the other programs chosen here; search across the settings.

23. **Add-ons** (brief 200) — *first version 2026-11-19:* ✓ the standard (manifest, index, declared `provides`, host contract 1),
    ✓ offered beside the app and from added addresses, installed with every file held to its checksum, loaded, updated, taken
    out, ✓ the window's page and the link form drawn from what is declared, ✓ agents: list, install after the person's yes,
    remove, ✓ the Bambu Lab printer link as the first add-on. **Still open**, in the order they would be missed: a published
    address and add-ons fetched from it for real; the next kinds an add-on can bring, as the machines come — a mill's or a
    laser's controller, a resin printer's file format, a slicer adapter; heavy add-ons streamed to disk, with binaries; a
    signature, once anybody but the owner publishes; an add-on's own settings and its own page; the OrcaSlicer adapter moved
    out, if the owner wants the app lighter still; updates announced by themselves.

---

## 6c. The reference robot (brief 23, 25)

**Hexapod H1** is the sample a fresh install opens on, and the project the software is
debugged against. It is not a saved file: `src/core/samples/hexapod` builds it through
ordinary commands (`buildHexapod`), its made parts through the kernel, and
`src/server/samples/hexapod.test.ts` rebuilds it and checks it whole on every test run.

- `dims.ts` holds every dimension, with the sources of the proportions; `parts.ts` the
  eleven made parts as feature lists with their ports; `mechanics.ts` the body, the six
  legs, every fastener and the 18 joints; `covers.ts` the top cover on its standoffs; `electronics.ts` the boards, the wiring and
  the board layout; `firmware/` the two programs, written from the same numbers;
  `extensions.ts` what was made for it to run on a computer — its remote control — with the
  text of its files (`hexapodFiles`, which the generator writes beside the project: an
  extension's files are not in the project document).
- What it is: 18 × DS3218 servos, three joints per leg (coxa 40, femur 80, tibia 125 mm),
  every joint held on both sides (horn on one, an F693ZZ bearing on the other), two
  printed body plates on standoffs, a carrier board above them, a 2S pack between them,
  a printed cover over the electronics on four standoffs of its own (brief 83),
  ESP32 for the gait and Wi-Fi, Pi Zero 2 W with a camera for vision. About 2.5 kg.
- What must stay true (the tests assert it): no two parts share volume; every joint is
  free over its declared travel (coxa ±45°, femur ±90°, tibia −60 … +90°, found with
  `check_joint_travel`); no leg touches the cover with the joints of all legs moved
  together; the wires are clear and reach, standing and walking; the design rules pass;
  the feet stand on z = 0; the firmware's geometry, travel and channel table match the
  model; every board and every unit drawn as a box has a picture, and the computers'
  page has IMU_INT and the UART pair drawn by hand, through no symbol, crossing once
  (`shipped.test.ts`, brief 114); its remote control is for the gait controller and sends
  what that firmware reads — the same UDP port, `V` and `S` (brief 133).
- Changing it: edit the numbers or features, run `npm test`, then look at it in a
  sandbox (a fresh sandbox opens it). Do not hand-edit a saved copy and call it the
  sample. **The code comes first** (brief 82): what the robot gains is written into
  `src/core/samples/hexapod` and tested there; the owner's open project is brought up to
  it afterwards through MCP, never the other way round.
- It is meant to grow with the software — routing its board, simulating its gait, more
  covers than the one over its top, none of them limiting a joint (brief 25): each new capability

- **Its board is the one its PCB makes** (brief 181): there is no hand-made carrier among its made parts. `buildBody` says the
  PCB's outline, stack and chassis holes and places the board; `buildElectronics` adds every module and test pad where the PCB
  has it and syncs the board, which seats and holds them — the build stops if a pose and a placement disagree. A new thing on the
  board is a part added at its pose and a `pcb.place`; a new mounting point is a mounting hole of the PCB.
- **It is opened from its package** (brief 92): `samples/hexapod` is the robot as a project package, and
  that is what the app opens — as a copy, through the same reader as any project. `npm run samples`
  writes the package from the code; `src/server/samples/shipped.test.ts` fails when the two differ (the
  copper excepted: the router's answer is only promised to be good, not to be the same on every machine).
  **After changing the robot's code, run `npm run samples` and commit what it wrote.**
- It is meant to grow with the software — routing its board, simulating its gait,
  covers that make it beautiful without limiting a joint (brief 25): each new capability
  is tried on it first, and what it cannot do yet is listed under "Not built yet".

---

## 6d. The project package (briefs 90–93)

The standard is `docs/project-format.md`; read it before touching how a project is saved.
What was decided, and what has to stay true:

- **One model, told in files.** The project in memory is still one document (principle 1).
  `packProject` (`src/core/package/pack.ts`) tells it as the files of the package and
  `unpackProject` reads them back; `unpack(pack(p))` is `p`. A part is listed once, in
  `mechanical/assembly.json`; what belongs to another concern (its symbol, its route as a
  wire, its build target) is kept in that concern's folder **by part id**, never as a second
  copy of the part.
- **The manifest names every file, and a reader goes by it alone.** Each entry says what the
  file `holds` (project keys, fields of parts, a motion, a module, a source file, an asset).
  The reader needs no table of paths, so the layout can grow: a new key gets a new file in
  `pack.ts` and older packages still open. A key nobody gave a file is kept in the manifest's
  `settings` — nothing is ever dropped by the package layer; `normalizeProject` remains the
  one gate for what a project may contain.
- **Nothing outside the folder.** Imported STEP files are in `assets/models` (they used to be
  in the app's data folder), and `library/` carries a copy of every standard part in use.
- **Two kinds of file the project only names.** An imported model (`holds: "asset"`) and a file
  of an extension (`holds: "file"`, brief 133) are bytes on disk that the project document does
  not carry: it lists them, a save never rewrites them, and they are not in the undo history. A
  file of an extension keeps its own path under `extensions/<id>/` and is written only by
  `ExtensionService`; `ProjectStore.adopt` takes such files for a project built in memory (the
  sample's generator), and `openCopy` and the archive carry them like the rest.
- **The library is live.** The app uses its own definition of a standard part when it has one
  of that id and the package's copy when it has not (`ProjectStore.carry`); every save
  refreshes the copies. Pinning a project to its own copies is an open question for the
  owner — it would make a project independent of the app's version, and would also mean a
  catalog fix no longer reaches open projects by itself.
- **Samples are packages** in `samples/`, found by listing that folder; the app has no list
  of them. They are opened as copies with an identity of their own.
- **Never lose a project to a bad read.** A package that fails to load is refused whole and
  the folder is left exactly as it was; an empty project is never saved into it.
- **Merging with work that changes the schema** (section 7, the shared checkout): new keys of
  `Project` and new fields of `PartInstance` need nothing to be saved — give them their file
  in `pack.ts` when they belong to a folder. `store.ts`, `http.ts` (`FileKind`, the
  `project.*` methods) and `SolidService.assetsFor` / `importStep` were rewritten for the
  package: keep the package's version of the load / save path when resolving a conflict.

---

## 7. Working rules for agents

- Run `npm run typecheck` before you say something is done. Run the app and look at it
  (or call the MCP tool `capture_view` and look at the image it returns) before you say
  a UI change works — and before you say the owner's window is showing anything.
- `npm test` runs the headless tests (core logic and an MCP end-to-end run on a private
  server). New logic gets a test there. `npm run mcp:smoke` checks the *running* app;
  keep both passing.
- Do not add a dependency for something that is 30 lines of code.
- Do not rename part ids, command types, or MCP tool names without the owner's say-so —
  saved projects and agents depend on them.
- Never commit, push, or delete user data unless the owner asks. That includes every
  file in the app's `projects` folder — **also demo projects a test created**: the owner
  may have opened and edited one. (An agent deleted a superseded demo file on
  2026-11-13 that had been modified after the test wrote it. Do not repeat this.)
- `npm run mcp:smoke -- --demo` switches the running app to a new project. Do not run
  it while the owner may be working in the window; the read-only `npm run mcp:smoke` is
  always safe.
- When the owner states a new requirement or preference, record it in section 1.
- **"Evaluate" means: bring `docs/progress-report.html` up to date** (brief 87). The
  page works out every percentage from the milestones in its `REPORT` data — a number
  is never typed in. Re-score each milestone against the code and the tests as they are
  (run the tests, count, look — not from memory, and never upward without evidence);
  when the goal needs something the list does not hold, add the milestone rather than
  let the list flatter the number; update the facts; append a snapshot to `history`
  (date, commit, the overall figure and each area's) and keep the old ones; then look
  at the page in both themes. Tell the owner what moved and why.

- After changing `src/core/samples`, the catalog parts a sample uses, or the package layout, run
  `npm run samples` — the app opens the samples from `samples/`, not from the code.
- **The checkout is shared, a commit is not.** Several agents work in this one folder,
  and their uncommitted work sits in the same files. Asked to commit, commit your own
  work only: add your own files, and for a file you share stage `HEAD` plus your lines
  (write that content as a blob: `git hash-object -w --path=<file>`, then
  `git update-index --cacheinfo`) — the working tree is never touched. Check what you
  staged on its own before committing: `git checkout-index -a --prefix=<scratch>/`,
  link `node_modules` and `eda/node_modules` into it, type-check and run the tests
  there. Remove those links as links (never `rm -rf` a folder that holds one: it
  empties the real `node_modules`). Commit 25d300f was made this way.
  Where two agents add at the same place of a file (the briefs in section 1 are such a
  place) one hunk holds both: read the headings of what is staged before committing —
  on 2026-11-14 the other agent's briefs 73–75 had been written right under 71 and 72.
- **Finished work in a worktree goes to `main` and into the main checkout** (brief 103).
  Commit it on the worktree's branch, rebase it onto the local `main` (other agents commit
  there too) and type-check and test it there. Check that a fresh clone of that commit
  builds: `git clone` it into a scratch folder, `npm ci`, type-check, test. Then bring it
  into `D:\Robot-Studio` without touching the other agents' uncommitted work. For each file
  the commit changes, three-way merge the working file, `main`'s version and the commit's
  (`git merge-file -p`), write the result to a temporary file and rename it over the
  working file. Then set those paths in the index to the commit's blobs
  (`git update-index --cacheinfo`) and move `main` with
  `git update-ref refs/heads/main <commit> <old>`. A worktree session cannot edit
  `D:\Robot-Studio` with the editor (a guard refuses), which is why these steps are git
  commands. Push when the owner asks (brief 26).
  Check that `main` is still the commit you merged against **right before writing the
  files**, not only at `update-ref`. Other agents merge into the same checkout. On
  2026-11-15 `main` moved between a dry run and the write: `update-ref` refused, as it
  should, but the files written from the stale dry run had already replaced two files the
  other merge had just brought in. The repair: rebase, merge each working file with the
  stale commit's blob as base and the rebased blob as theirs, and set the index again.

---

## 8. Code standard

The owner's rule: **strongly hierarchical, small classes and files, light, very clean.**
The coding skill is **Ponytail** — read `.claude/skills/ponytail/SKILL.md` before any
coding task and apply it (agents without skill support: read that file directly). Use
`ponytail-review` on a change before calling it done, and `ponytail-audit` for the repo.

How the two fit together here:

- **One job per file, one job per class.** Split by job, never by line count. A file
  that mixes jobs gets split even if it is short; a long table of catalog data does not.
- **A folder per domain**, small files inside it, e.g. `src/server/firmware/` holds one
  class per responsibility (locating the tool, installing it, running it, writing the
  sketch, orchestrating a job). New domains follow that shape.
- **No god objects.** A service orchestrates; it does not also parse, download and
  render. Pure logic goes to `src/core` as functions; I/O stays in `src/server`.
- **The smallest complete change** (Ponytail): reuse what the codebase has, no
  speculative options or wrappers, no dependency for a few lines. Where the owner asked
  for a capability, build all of it; where nobody asked, build none of it.
- **Checks travel with logic.** New non-trivial logic (a parser, geometry, a state
  machine) ships with a test or an assert in `npm run mcp:smoke`.
- **Comments say why**, in one line. A deliberate shortcut is marked
  `// shortcut: <the limit>, <when to upgrade>`.
- Never cut: validation of MCP / file input, anything that could lose the user's
  project, anything that moves real hardware (uploads, motion) without the user knowing.

### Extra features are modules (brief 196)

The owner's rule for every feature, and above all for the extra ones that keep being added (checks, reviews, analyses): **a list
of small modules behind one interface**. Each module does one thing in its own file; one list names them; what runs them, the MCP
tools and the window read only the interface — so a new one is a file and a line, and nothing that exists is edited to make room
for it. A list of checks runs on `core/rules.ts` (`Rule`: id, title, what, check; `runRules`). The models to follow:
`core/sheetReview` (`SheetRule`, `SHEET_RULES`), `core/electricalReview` (`ElectricalRule`, `ELECTRICAL_RULES`), the diagnostics'
analyzers (`server/diagnostics`, `Analyzer`), the electrical rule severities (`ERC_RULES`). No long classes, no switch over kinds in a central function. A runner
keeps one module's failure from stopping the others, and says which could not run.

### Known debt (written before this standard — split these by job, roadmap item 5)

- `core/build/pdf.ts` (2026-11-14, this branch) and `core/drawing/pdf.ts` (the main
  checkout's drawings) are two small Helvetica PDF writers written apart: once both are
  merged, keep one writer (pages, text, rules, arcs) and let both use it.

- Done 2026-11-13: `core/commands.ts` and `server/mcp.ts` are split by domain; the
  inspector is one file per kind of selection.
- `src/renderer/src/styles/app.css` — one long sheet; move rules next to the feature
  they style when a feature is touched.
- `mcp/assemblyTools.ts` and `mcp/solidTools.ts` still define their own `vec3` /
  `categories`; they should import `mcp/schemas.ts`.
