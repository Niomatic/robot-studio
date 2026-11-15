# Apps & tools (extensions) — first version, 2026-11-15

Brief 133. Looked at in an isolated web sandbox (its own server, data folder and ports; the
owner's app was not touched), on a copy of the Hexapod H1 sample, at the browser pane's own
size (1024 × 768).

| Picture | What it shows |
| --- | --- |
| `build-apps-and-tools-dark.jpg`, `…-light.jpg` | Build → Apps & tools in both themes: the sample's "Remote control" and a second extension added while the window was open, through the MCP tool `set_extension` (inline files, a picture, three kinds of button). |
| `first-run-question.jpg` | The first press of an extension of a project on this computer: what would start, where, and the person's yes or no. |
| `running-with-console.jpg` | A program running (Node.js): its card lit, the other buttons off, Stop, its output under the cards and a line to type into it. |
| `program-made-for-this-board.jpg` | Build → Program: an extension made for a board is named with that controller and leads to its card. |
| `project-place.jpg` | The Project place: the `extensions/` folder with its own icon, each extension's folder by its title, and what each is and does. |

"Vision computer image" in these pictures is a demonstration made in the sandbox: its script
only counts to sixty. It is not part of the sample.

What was run for real there: `python remote.py --check` from the sample's extension folder
(output in the first console picture of the session), the Node.js script started, typed into
and stopped, a controller's Python file run from its button, an extension removed and brought
back with Undo. What was not: the remote's own window (a tkinter window on the owner's desktop,
brief 46), "open" (needs the desktop app), and any real robot.

Measured outside the sandbox, with windows placed far off every screen: started with Node's
`windowsHide`, a native window stays hidden (`IsWindowVisible` false); started through the
hidden `cmd.exe` host (`src/server/python/hosted.ts`) it shows. Electron 45.3.2 runs a script
as Node 24 through the same host (`ELECTRON_RUN_AS_NODE`).
