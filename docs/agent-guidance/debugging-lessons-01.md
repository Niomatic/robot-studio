### Things that bit us (read before you repeat them)

- **In this three a matrix set by hand reaches the world only when it is told to.** The pictures of sub-assemblies came out
  empty: each part was placed with `matrixAutoUpdate = false` and `matrix.copy(...)`, and `Box3.setFromObject` framed them at the
  origin — three r18x's `updateWorldMatrix` carries `matrix` into `matrixWorld` only while `matrixWorldNeedsUpdate` is set, which
  only `updateMatrix()` sets. The render placed them right, the camera looked elsewhere. Set a part's place as a position and a
  quaternion (`poseMatrix(...).decompose(object.position, object.quaternion, object.scale)`), or set `matrixWorldNeedsUpdate`.
- **Slack told as longer links folds.** A wire's spare length was put into its loose stretch by making the links there longer:
  between two ties 20 mm apart a wire with 22 mm to spare was five links of 8 mm, which can only fold at 100° a point. Whatever is
  discretised keeps its step: more of it is more points. And a held point beside a tie has to stand a link's length from it,
  not where the (closer) points of a slack stretch lie — else the chain is asked to be shorter than itself there.
- **Clamping a direction at both ends of a short slack stretch forces a fold.** Holding the wire's direction fast at every tie
  made things worse than not holding it: two ties that face each other across a joint, with more wire between them than a loop
  of the allowed radius needs room for, leave no shape without a tight bend — and a held point inside a loose stretch uses up
  wire in a direction the joint then turns away from ("too short" in poses that reach). Fast where the wire cannot move against
  the next tie, loosely toward a joint.
- **vitest hides `console.log` of a passing test here.** A lab test that printed its numbers printed nothing; it writes them to
  a file now. And a here-document that holds a backtick or an odd quote breaks in this shell: an edit script goes into a file.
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
- **A layout that chooses again moves what nobody touched.** The drawing places its call-outs one after another where there is
  room; when a person dragged call-out B away, call-out C took B's old place on the next drawing, and jumped. Whatever is placed
  automatically after a person moved something keeps the place it would have had: the moved one's old room stays taken
  (`choose` in `core/drawing/annotate.ts`).
- **A field that saves on blur never saves in an offscreen window.** The drawing panel's fields saved when they lost focus; in an
  offscreen window (and in a window that is not in front) nothing ever loses focus, so a tolerance typed and confirmed with Enter
  was never stored. A field saves on Enter too.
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
- Electron 45 defers the binary download. electron-vite reads Electron's `path.txt`
  directly, so the root `postinstall` runs Electron's bundled `install-electron` command
  before installing the EDA and ONNX runtimes.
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
