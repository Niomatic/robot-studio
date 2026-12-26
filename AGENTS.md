# Robot Studio — AI Agent Guideline

Read this file before editing. Open the relevant references from the [guidance index](docs/agent-guidance/README.md) for the work at hand. The index preserves the original section numbers, owner briefs, design decisions and verification evidence.

## 0. The goal (read this first)

Robot Studio's goal is to let AI agents design any robot, through humanoids and complex machines. One design covers mechanics, electronics, firmware and software, along with the manufacturing package. People can follow changes live, inspect, edit and control the design in the desktop app. Technical drawings specify materials, tolerances and the needs of each manufacturing process.

Use the [progress report](docs/progress-report.html) before choosing the next work. The [robot building plan](docs/robot-building-plan.md) maps the remaining work to packages with owners, dependencies and acceptance gates.

## 1. Owner's brief (what the product must be)

Reply to the owner in Persian. Keep code, identifiers, UI strings and repository guidance in English. Record each new owner requirement here in the same change. Keep this file within the budget in section 8 by moving older entries intact to the indexed brief files.

### 1.1 Requirements, as stated by the owner

[Owner briefs 1–264](docs/agent-guidance/README.md#owners-requirements-and-original-messages) include the original first-launch requirement in [brief 262](docs/agent-guidance/briefs-217-262.md).

265. **Commit and push every change you make.** Every repository change, including small fixes and documentation edits, must be committed and pushed to `origin/main` as part of completing the task. This brief is the owner's standing authorization for those commits and pushes.

266. **Design working machines such as a CNC table over MCP.** An agent runs the Studio, creates a new project and builds a real part from the owner's photos so that it moves and works. The first case is a two-stepper belt drive block for a CNC table. Model belt and lead-screw drives from motor rotation to slide travel, and machines fastened to a bench.

267. **Release Robot Studio publicly under AGPL-3.0.** Make `Niomatic/robot-studio` public, with a complete wiki whose editing is limited to collaborators. Update Niomatic's GitHub homepage and niomatic.com to link the repository and show the install commands and a first prompt.

268. **Publish Robot Studio projects in the public `robot-studio-projects` GitHub organization.** Give each project its own repository with renders, the Studio project, the build package and licences: CERN-OHL-S-2.0 for hardware and MIT for firmware. The first is the CNC table of brief 266, completed into a real machine with a moving table, clamps and linear carriages.

269. **Build the Original Prusa i3 from its open-source repository.** Run the Studio and build `prusa3d/Original-Prusa-i3` over MCP in detail, accurately and ready to build. Work from the project's drawings, printed-part models and other published sources, and state what Prusa does not publish.

270. **Mark projects built on others' designs as Robot Studio's.** Where the source design shows its maker's name or logo, in parts, drawings, schematics or boards, show Robot Studio's name, badge and part numbers instead. Keep crediting the source in the README with its links, sources and licence.

271. **Show the project's Git in the top bar and in a Source Control window.** A Git button beside the theme and Settings shows the last commit, the remote with its host, what is left to push or pull, and uncommitted changes with their lines by area: Mechanical, Schematic & PCB and Code. It opens a Source Control window with changes by area and a commit graph of the branches.

272. **Open robot design to children, engineers and researchers.** Provide an illustrated [grant brief](docs/grant-brief.md) for reuse.

### 1.2 Original wording (Persian, verbatim)

Find the original messages by date or brief number in the [indexed references](docs/agent-guidance/README.md#owners-requirements-and-original-messages).

## 2. Product principles (do not drift from these)

- One typed project model drives Robot, Parts, Motion, Schematic, PCB, Code, AI, Build and Project. Place connected mechanical and electrical modules with typed geometry, ports, pins and specifications. Derive views and manufacturing outputs from the shared model.
- Agent access is a first-class path. UI and MCP share validated commands, checks and Undo/Redo. Use stable identifiers. Tell agents about mechanical and electrical faults with the affected elements and measurements.
- Catalog and manufacturing data must come from standards, datasheets or measurable geometry. State missing information and distinguish simulation, verification and real-world testing.
- Keep Windows development live, with an immediate path from a fresh clone through `npm install` to the normal launch command. Restore the most recently open project and supply the generated Hexapod H1 reference project.
- Keep universal, light capabilities in the app. Use separately installed programs for established engines and add-ons for heavy or maker-specific behavior. AI models and their training live in the AI place and the robot's code uses their published interfaces.

See [product principles](docs/agent-guidance/product-principles.md) for detailed decisions.

## 2b. Open-source foundations (principle 7 in practice)

Build on established open-source cores. Use Open CASCADE for solid modeling, MuJoCo for real physics, KiCad for native EDA, and Monaco for the editor. For native validation, model conversion, robotics training and added engine decisions, read the [foundation reference](docs/agent-guidance/open-source-foundations.md).

## 3. Architecture

- `src/core` owns the pure typed model, commands, checks and engineering logic. Three.js imports there are limited to math. `src/server` owns the project, persistence, runtime jobs and I/O. `src/main` hosts the Windows desktop. `src/renderer` is the React client.
- The renderer sends commands over WebSocket through `src/renderer/src/state/api.ts` and re-renders on the server's update. Keep optimistic state local to live gestures. Use the renderer's `@/` alias for imports across folders.
- Every window uses the same page and tells the server its view. Shared UI state belongs on the server. Use the shell's server-mediated open-window path on desktop.
- MCP uses stateless Streamable HTTP on loopback, with Host and Origin checks. Keep `/mcp` as the full compatibility endpoint and use `/mcp/compact` for context-limited clients.
- Dimensions are in millimetres, angles in degrees, and world coordinates are right-handed and Z-up. Rotations are Euler XYZ. Reference designators are stable, and pins and ports use `PART.PIN` and `PART.PORT`.

See the [architecture map](docs/agent-guidance/architecture.md) for paths, window rules and conventions, and the [format specification](docs/project-format.md) for persistent data.

## 4. How to add things (follow the path, do not invent a new one)

For a capability, follow its existing domain from model and backwards-compatible normalization through the validated command, MCP, window and diagnostics. Wire persistence into the project package. Keep expensive work in cancellable background jobs. Add verification and record results in section 6's references.

The [implementation paths](docs/agent-guidance/feature-integration.md) cover catalog and library entries, exports, models, runtimes, settings, manufacturing and extensions.

## 5. UI standards ("modern UI")

Use the studio's compact hierarchy, English labels, shared components and theme tokens. Keep workspace labels visible. Selection shows what was picked, and details open on request. Follow the relevant approved mock-up and verify light and dark modes and sizing in the real app. Keep heavy work off interactive threads and report progress close to the task.

See the [workspace standards](docs/agent-guidance/ui-workspaces.md), [mock-ups and window rules](docs/agent-guidance/ui-windows-and-mockups.md), and [background work and general UI standards](docs/agent-guidance/ui-background-work.md).

## 6. Status

Use [status and verification](docs/agent-guidance/status.md) to find current plans, record evidence and look up previous decisions. Test before claiming support or completeness. The old guide's built and verified features, gaps and debugging lessons are in the [status index](docs/agent-guidance/README.md#progress-and-verification).

## 6b. Roadmap (owner's brief → work, in order)

Use the [robot building plan](docs/robot-building-plan.md) for work packages and [implementation plan](docs/implementation-plan.md) for coordination. The [detailed roadmap](docs/agent-guidance/roadmap.md) preserves the earlier work and rationale.

## 6c. The reference robot (brief 23, 25)

Hexapod H1 and Tripod T2 are generated projects. Edit the sample source and run `npm run samples` after sample, dependent catalog or packaging changes. See [sample engineering and verification](docs/agent-guidance/sample-robots.md).

## 6d. The project package (briefs 90–93)

Store project files in its `project.rsproj` package and export as `.robotstudio`. The single layout writer is `src/core/package/pack.ts`. See the [package rules](docs/agent-guidance/project-package.md) and [format specification](docs/project-format.md).

## 7. Working rules for agents

- Use `npm run typecheck`, affected headless tests and a read-only `npm run mcp:smoke` against a running app when relevant. Non-trivial logic needs a regression check. Exercise UI changes in an isolated background browser or via MCP using disposable project data. Keep the owner's desktop and project available.
- Preserve other agents' edits and coordinate shared paths. Commit your changes, integrate them into `main` and verify they are published on `origin/main` before reporting completion (brief 265).
- Deleting user data requires the owner's explicit request. The demo MCP smoke command changes the active project, so use it only with an isolated instance. Keep saved project identifiers and existing MCP tool names stable.
- When the owner asks to evaluate, re-score the milestones of [progress-report.html](docs/progress-report.html) against current code and tests. Append a dated snapshot, preserve earlier snapshots and inspect the report in both themes.
- Follow the [detailed working rules](docs/agent-guidance/working-rules.md) for parallel changes and integration. Brief 265 governs commits and pushes.

## 8. Code standard

Use [Ponytail](.claude/skills/ponytail/SKILL.md) before coding and [Ponytail Review](.claude/skills/ponytail-review/SKILL.md) before handing off. Use `ponytail-audit` for repo-wide audits. Keep files and classes focused, organized by domain and small enough to follow. Reuse the existing implementation paths, keep validation at trust boundaries and preserve hardware approval. Add domain checks and reviews as modules behind a shared interface. See the [full code standard](docs/agent-guidance/code-standard.md).

### Context efficiency (brief 263)

- Keep `AGENTS.md` at or under 12 KiB UTF-8, with a combined limit of 16 KiB for `AGENTS.md` and `CLAUDE.md`. Auto-load only the root guidance. Link detailed decisions, evidence and examples for targeted reading. Keep MCP initialization independent of the repository guide and historical files.
- Keep the compact endpoint's first tool list and instructions within the enforced budgets. Let agents discover task-relevant tools, read their schemas on demand and invoke the same handlers available to the full endpoint. Reuse the canonical registry so validation, diagnostics, permissions and results survive both access paths.
- Show concise summaries first when a new feature produces potentially large results. Let the agent fetch detail by resource, identifier, query or page as appropriate. Preserve existing response contracts.
- Run the context-budget and MCP compatibility checks when changing agent guidance, discovery or tools. Cover a complete task through the compact endpoint and confirm access to all canonical tools. The [agent context plan](docs/agent-context-plan.md) describes the budgets and verification.
