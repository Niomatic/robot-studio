# Debugging lessons, part 2

<!-- Original text follows. -->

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

