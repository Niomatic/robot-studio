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
- **A made part's drawing is a window too** (brief 212): "drawing:<moduleId>", opened from the part or by an agent (`open_window
  {"drawing": …}`). It is no place: it takes nothing out of the main window, and its changes are kept in the drawing's own history
  (`edit:drawing:<moduleId>`). Closed, nothing changes in the main window.
- **A part design opens from Parts** (brief 222): "design:<moduleId>", opened by double-click, Edit design or
  `open_window {"design": …}`. The window edits the shared definition, even before an instance is placed.
  Saving rebuilds the solid and updates every instance. Its history is `edit:design:<moduleId>`.
- **Source Control is a window too** (brief 271): "source-control", opened from the top bar's Git button or by an agent
  (`open_window {"sourceControl": true}`). It shows the Project place's Git tab by itself and takes no place out of the main
  window; "Back into the main window" shows the Project place.
- **So is a circuit board as it is made** (brief 214): "board:<boardId>", opened from Make or by an agent (`open_window {"board": …}`),
  to keep beside the bench. It is no place either; "Back into the main window" shows Build.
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

