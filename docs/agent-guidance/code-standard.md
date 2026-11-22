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
