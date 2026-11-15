# The Code place as a full IDE — plan (brief 116)

The owner's reference for a well-made programming environment is JetBrains' — PhpStorm,
PyCharm, and for C/C++ CLion. The Code place follows it in **structure** and in **keyboard
shortcuts**; its light and dark come from the app. Agents write most of the code, so the
place is first of all for *reading and following* code, and strong enough that robotics
features can be built on it later. The mock-up is `docs/code-ide-mockup.html` (open it in
a browser, or start the `mockup` entry of `.claude/launch.json`).

## 1. Where it stands (2026-11-15)

| Piece | Built on | What it does now |
| --- | --- | --- |
| Editor | **Monaco** 0.57.0, VS Code's editor | One file at a time; find / replace, folding, multi-cursor, command palette (F1) |
| C++ intelligence | **clangd** 23.1.0 over `vscode-jsonrpc` (VS Code's JSON-RPC) | Completion, go to definition, hover, live diagnostics — 4 of the language server's ~20 features |
| Build / upload | **arduino-cli** 1.6.0 | The guided Program flow; compiler errors linked to file and line |
| Syntax colour | Monaco's Monarch tokenizer | Simpler than VS Code's or CLion's colouring |
| The place | Our React | A list of files per controller, one editor, the program steps, the build output |

So the answer to "is it VS Code?": it is VS Code's **editor** and the language server
protocol VS Code speaks, not VS Code's **workbench** — no tabs, no project tree to speak of,
no search across files, no structure view, no run / serial tool windows, no keymap of its own.

## 2. The decision: VS Code's engines, JetBrains' structure

There are two ways to get "the rest of VS Code":

1. **`@codingame/monaco-vscode-api`** (MIT) — VS Code's real service layer on top of Monaco:
   keybindings service, TextMate grammars, search, explorer, problems, terminal, even VS Code
   extensions. It replaces the `monaco-editor` package, ships as dozens of packages that must
   move together (the core was at 34.x in June 2026, the service overrides at 36.x), and it is
   maintained by a small team.
2. **code-server / OpenVSCode Server** — the whole VS Code in a separate server process.

Neither gives the structure the owner asked for: both bring **VS Code's** layout (activity bar,
side bar, panel), VS Code's settings and theme system and an extension host — a second
application inside ours, outside our command layer (principle 2), our two themes and our MCP
parity. So the decision is:

- **Keep the engines VS Code itself is built from**, each behind our own interface:
  - **Monaco** — the editor (as now);
  - **clangd** — C/C++ intelligence, extended to the whole protocol (section 5, C1);
  - **`vscode-textmate` + `vscode-oniguruma`** (Microsoft, MIT) with VS Code's own C++ and
    Python grammars — the colouring of VS Code, plus clangd's **semantic tokens** on top
    (a macro, a parameter, a member, a constant each coloured as what it is);
  - **xterm.js** (MIT, VS Code's terminal) — the serial monitor and the terminal;
  - **clang-format** through clangd — Reformat Code (Ctrl+Alt+L);
  - later, for the Raspberry Pi's Python: **basedpyright** (MIT) over the same bridge.
- **Build JetBrains' structure ourselves**, in React, from the design tokens: tool windows,
  tabs, popups, the status line. This is UI we would write with any engine underneath.
- **The keymap is data**: JetBrains' default Windows keymap (IntelliJ IDEA 2026.3,
  <https://www.jetbrains.com/help/idea/reference-keymap-win-default.html>) as one table,
  bound to Monaco's commands and to our actions.

`monaco-vscode-api` is worth looking at again only if running VS Code *extensions* ever
becomes a goal. Section 2b of AGENTS.md records the engines as they are adopted.

## 3. The structure — JetBrains → the Code place

```
┌ top bar of the window (the places) ───────────────────────────────────────────────────┐
├ main toolbar: [▣ U1 · ESP32 DevKit ▾ · COM4]  🔨 Build  ▶ Upload  ■ Stop   ⌕ Search ┤
│ ▌Project │ tabs: main.ino  gait.h ●  kinematics.h  pins.h 🔒                  ⚠1 ✓ │R│
│ ▌Struct. │ ┌───────────────────────────────────────────────────────────────────┐ │o│
│ ▌Bookm.  │ │ gutter │ code, with inlay hints and code vision                    │ │b│
│          │ └───────────────────────────────────────────────────────────────────┘ │o│
│          │ breadcrumbs: gait.h › gait › update(float)                             │t│
│ ▌Problems├ Problems │ Build │ Serial monitor │ Terminal ─────────────────────────┤A│
│ ▌Build   │ …                                                                     │g│
│ ▌Serial  │                                                                       │.│
├ status: U1/gait.h · 34:12 · LF · UTF-8 · 2 spaces · C++ (clangd ✓) · ESP32 COM4 ─┘
```

| JetBrains | In the Code place | Key |
| --- | --- | --- |
| Main toolbar, run widget | The **target widget** — controller, board, port — with Build, Upload, Stop, Search | Ctrl+F9, Shift+F10, Ctrl+F2, Double Shift |
| Tool window stripes | Icons with names on hover, left, bottom and right; a click or its key opens and closes a tool window; sizes remembered | Alt+number |
| Project (Alt+1) | Controllers → their files; `pins.h` generated and locked; **External headers** (the toolchain's, read only) | Alt+1 |
| Structure (Alt+7) | What the file holds — namespaces, types, functions, constants — from clangd's document symbols | Alt+7, popup Ctrl+F12 |
| Bookmarks (Alt+2) | Lines marked with F11 / Ctrl+Shift+digit | Alt+2 |
| Find (Alt+3) | Results of Find in Files and Find Usages | Alt+3 |
| Run (Alt+4) | **Serial monitor** of the selected controller: baud, line ending, send a line, timestamps | Alt+4 |
| Problems (Alt+6) | clangd's and the compiler's messages for this file and the whole controller | Alt+6, F2 / Shift+F2 |
| Build | The compiler's output (today's BuildOutput) | — |
| Terminal (Alt+F12) | A shell in the controller's folder (the person's only — never an MCP tool) | Alt+F12 |
| Editor tabs | Tabs with file icons, modified dot, **agent-changed** mark, pin, close; split right / down | Ctrl+F4, Ctrl+Tab |
| Breadcrumbs | At the foot of the editor: file › namespace › function | Alt+Home |
| Gutter | Line numbers, folding, bookmarks, **Upload** beside `setup()`, change bars: blue mine, **teal the agent's** | — |
| Inspection widget | Errors / warnings counts at the editor's top right; a click steps through them | F2 |
| Status line | Path, line:col, line ending, encoding, indent, the language server, target and port | — |
| Right stripe | **Robot** (what the code touches: pins, motions, controls) and **Agent** (what an agent changed, with its diff) | — |

Popups, each a small floating list that filters as one types: **Search Everywhere** (All /
Files / Symbols / Actions), **Find Action**, **Go to File**, **Go to Symbol**, **Recent Files**,
**Switcher**, **File Structure**, **Find in Files**, **Show Usages**, **Quick Documentation**,
**Parameter Info**, **Context actions** (Alt+Enter), **Rename**.

What section 5b of AGENTS.md asks of every place still holds: one row of tools (the main
toolbar), nothing always open that is not needed (every tool window closes; Ctrl+Shift+F12
hides them all), both themes from the tokens, and a place that says what to do next.

## 4. The keymap

JetBrains' default Windows keymap. "Editor" keys are bound in Monaco; the rest are actions of
the place. Taken from IntelliJ IDEA 2026.3's page; rows marked † are not on that page and come
from JetBrains' long-standing defaults — check them against a JetBrains IDE before release.

| Action | Key |
| --- | --- |
| Search Everywhere | Double Shift |
| Find Action | Ctrl+Shift+A |
| Go to File | Ctrl+Shift+N |
| Go to Symbol | Ctrl+Alt+Shift+N |
| Go to Class † | Ctrl+N |
| Recent Files / Recent Locations † | Ctrl+E / Ctrl+Shift+E |
| Switcher | Ctrl+Tab |
| File Structure | Ctrl+F12 |
| Go to Line:Column | Ctrl+G |
| Go to Declaration or Usages | Ctrl+B, Ctrl+Click |
| Go to Implementation / Type Declaration | Ctrl+Alt+B / Ctrl+Shift+B |
| Go to Related Symbol (header ↔ source) † | Ctrl+Alt+Home |
| Quick Definition † | Ctrl+Shift+I |
| Quick Documentation / Parameter Info | Ctrl+Q / Ctrl+P |
| Find Usages / Show Usages / Highlight Usages | Alt+F7 / Ctrl+Alt+F7 / Ctrl+Shift+F7 |
| Rename / Refactor This | Shift+F6 / Ctrl+Alt+Shift+T |
| Reformat Code | Ctrl+Alt+L |
| Show Context Actions | Alt+Enter |
| Next / Previous problem | F2 / Shift+F2 |
| Line / Block comment | Ctrl+/ / Ctrl+Shift+/ |
| Duplicate line / Delete line / Join lines | Ctrl+D / Ctrl+Y / Ctrl+Shift+J |
| Move statement / Move line | Ctrl+Shift+Up/Down / Alt+Shift+Up/Down |
| Extend / Shrink selection | Ctrl+W / Ctrl+Shift+W |
| Add next occurrence / Select all occurrences | Alt+J / Ctrl+Alt+Shift+J |
| Clone caret above / below | Double Ctrl + Up / Down |
| Expand / Collapse block, all | Ctrl+NumPad+ / Ctrl+NumPad− , with Shift for all |
| Basic / Type-matching completion | Ctrl+Space / Ctrl+Shift+Space |
| Complete current statement | Ctrl+Shift+Enter |
| Surround with / Generate | Ctrl+Alt+T / Alt+Insert |
| Find / Replace | Ctrl+F / Ctrl+R |
| Find / Replace in Files | Ctrl+Shift+F / Ctrl+Shift+R |
| Back / Forward | Ctrl+Alt+Left / Ctrl+Alt+Right |
| Last edit location | Ctrl+Shift+Backspace |
| Toggle bookmark / Show bookmarks | F11 / Shift+F11 |
| Close tab † | Ctrl+F4 |
| Build / Upload (Run) / Stop | Ctrl+F9 / Shift+F10 / Ctrl+F2 |
| Settings | Ctrl+Alt+S |
| Tool windows | Alt+1 Project, Alt+2 Bookmarks, Alt+3 Find, Alt+4 Run (serial), Alt+6 Problems, Alt+7 Structure, Alt+F12 Terminal |
| Hide all tool windows / Last tool window | Ctrl+Shift+F12 / F12 |
| Select In | Alt+F1 |

Conflicts and limits:

- **Inside the Code place JetBrains wins.** Ctrl+Y deletes a line there (the window's Ctrl+Y
  is Redo); Ctrl+D duplicates a line, not a part. The project's Undo / Redo stay Ctrl+Z /
  Ctrl+Shift+Z, as in JetBrains. The number keys still change places outside the editor.
- **In a browser tab** Chrome keeps Ctrl+W, Ctrl+N, Ctrl+T, Ctrl+Tab and Ctrl+Shift+N for
  itself; in the desktop window (Electron, no application menu) every key reaches the page.
- Monaco's own bindings that JetBrains gives to something else (Ctrl+D = add next occurrence,
  Ctrl+Shift+K = delete line, F1 = command palette …) are removed, so one key does one thing.
- Later: a choice of keymap (JetBrains / VS Code) in the place's settings.

## 5. Phases — each one finished, tested and looked at

The order follows principle 2: the language and the commands first, MCP with them, then the UI.

**C1 · Language depth (server, MCP).** clangd's whole protocol behind `LanguageService`:
references, document and workspace symbols, rename (a project command that writes every
touched file in one Undo step), formatting, signature help, document highlights, code actions /
quick fixes, semantic tokens, inlay hints, folding ranges, type and call hierarchy. MCP:
`code_references`, `code_symbols`, `code_rename`, `code_format`, `code_actions`, `code_search`
(text across a controller's files). *Done when:* each answered on the hexapod's U1 in tests,
and a rename through MCP is undone in one step.

**C2 · The frame.** Main toolbar with the target widget; tool window stripes and the tool
windows Project, Structure, Problems, Build; editor tabs and split; breadcrumbs; the inspection
widget; the status line; layout remembered in `UiState` and settable by `set_ui_state`
(open a file at a line, open a tool window). *Done when:* the hexapod reads well in both themes,
wide and narrow, in an isolated web sandbox, and today's features (Program flow, build output,
"Open in Code" from a motion step) all still work.

**C3 · Keymap and navigation.** The keymap of section 4 as one table; Search Everywhere, Find
Action, Go to File / Symbol, Recent Files, Switcher, File Structure, Back / Forward, bookmarks,
Find / Replace in Files, Show Usages, Rename dialog, Quick Documentation. *Done when:* every
row of section 4 is tested by a key event on the page (unit tests for the table, a sandbox pass
for the popups).

**C4 · Colour.** TextMate grammars (C++, Python, JSON) and clangd's semantic tokens; a colour
scheme in JetBrains' spirit defined as tokens for both themes (`--syn-*` in `tokens.css`).
*Done when:* the same file reads the same in the editor, the Project place's source view and the
flow's code peek.

**C5 · Run.** Serial monitor (xterm.js; the port opened by the server, never guessed — the
rule of section 6 "Things that bit us"), Terminal (the person's only), the Build tool window
with the Program flow. *Done when:* the serial monitor is tried against a real board — until
then it is labelled untried.

**C6 · The robot in the code.** Hover on a `PIN_…` constant says what it is wired to and opens
it in the Schematic; code vision above a function a motion step or a control points at
("Walk forward · step 2"); the Robot tool window; the Agent tool window with what an agent
changed in each file, its diff, and Undo. *Done when:* every link in the hexapod's code leads
where it says.

**C7 · Python.** basedpyright for the Raspberry Pi's code over the same bridge, with C1's
features. *Done when:* the hexapod's `U2/main.py` and `planner.py` get completion, definitions,
symbols and diagnostics.

## 6. What stays as it is

The Program flow (guided build and upload), the approvals for anything that touches hardware,
`pins.h` generated from the wiring, the source files saved into the project's package
(`code/<controller>/`), the Project place's own source view (it takes the same editor set-up,
keymap and colours), and every MCP tool that exists today.

## 7. Built (2026-11-15, the owner's "Yes, build it")

| Phase | State |
| --- | --- |
| C1 Language depth | ✔ clangd's protocol behind `LanguageService` (`requests.ts`, `results.ts`), `firmware.writeMany`, MCP `code_references`, `code_symbols`, `code_rename`, `code_format`, `code_actions`, `search_code` — tested against clangd 23.1.0 |
| C2 The frame | ✔ main toolbar, nine tool windows on named stripes, tabs, breadcrumbs, inspection widget, status line; `set_ui_state.code` |
| C3 Keymap and navigation | ✔ the keymap of section 4 (one table, tested), Search Everywhere, Recent Files, File Structure, Find in Files, Find / Show Usages, Rename, Back / Forward, bookmarks, the Keymap sheet. Not built: Switcher (Ctrl+Tab opens Recent Files), Replace in Files, Last Edit Location across sessions |
| C4 Colour | ◐ clangd's semantic tokens over Monaco's Monarch grammar, a JetBrains-like scheme from `--syn-*` tokens. Open: VS Code's TextMate grammars |
| C5 Run | ◐ serial monitor on arduino-cli's `monitor` (`read_serial` for agents), the Build window with the Program flow. Open: the terminal, a real board |
| C6 The robot in the code | ✔ pin hovers, motion-step marks, code vision for motions and controls, the Robot and Agent windows, teal / blue line marks |
| C7 Python | ☐ |
