# Robot Studio agent guidance

[AGENTS.md](../../AGENTS.md) contains the rules loaded for every repository task. Use this index to find the reference for the area you are changing. The detailed files are ordinary documentation and are loaded on demand. Search by the brief number, tool name, file path or feature before opening a long reference.

```powershell
rg -n '^170\.' docs/agent-guidance --glob 'briefs-*.md'
rg -n 'tools/list|MCP server' docs/agent-guidance --glob '*.md' -o
```

## Owner's requirements and original messages

| Section | Reference |
| --- | --- |
| 0 | [Original goal and preface](preface.md) |
| 1.1 | [Briefs 1–132](briefs-01-132.md), [133–184](briefs-133-184.md), [185–216](briefs-185-216.md), [217–262](briefs-217-262.md), [263–264](briefs-263-264.md), and [new briefs](../../AGENTS.md#1-owners-brief-what-the-product-must-be) |
| 1.2 | Verbatim Persian messages in their original order, [part 1](owner-wording-01.md), [part 2](owner-wording-02.md), [part 3](owner-wording-03.md), [part 4](owner-wording-04.md) |

## Design and implementation

| Section | Reference |
| --- | --- |
| 2 | [Product principles](product-principles.md) |
| 2b | [Open-source foundations, licensing and evaluations](open-source-foundations.md) |
| 3 | [Repository map, architecture rules and engineering conventions](architecture.md) |
| 4 | [Implementation paths for new capabilities, catalog items, formats, runtimes, add-ons and settings](feature-integration.md) |
| 5 and 5b | [Workspace design and interaction standards](ui-workspaces.md) |
| 5c and 5d | [Mock-ups and multiple windows](ui-windows-and-mockups.md) |
| 5e and 5a | [Background jobs and general UI standards](ui-background-work.md) |
| 6b | [Roadmap and its historical completion notes](roadmap.md) |
| 6c and 6c.1 | [Hexapod H1 and Tripod T2 reference projects](sample-robots.md) |
| 6d | [Project package rules](project-package.md) |
| 7 | [Detailed verification and shared-checkout procedures](working-rules.md) |
| 8 | [Detailed code standard and known debt](code-standard.md), [current standards](../../AGENTS.md#8-code-standard) and the [agent context plan](../agent-context-plan.md) |

## Progress and verification

[Current status and where to update it](status.md) leads to the progress report and active plans. The references below preserve earlier evidence. Verify behavior and gaps against the current code and tests before relying on an older entry.

- [Status change history](status-history.md)
- Verified features by area across [project and Robot](verified-project-and-robot.md), [Schematic](verified-schematic.md), [component libraries](verified-component-libraries.md), [PCB](verified-pcb.md), [Code, AI and Motion](verified-code-and-motion.md), [Build and add-ons](verified-build.md), and [studio, performance and MCP](verified-studio-and-mcp.md)
- [Verification evidence and conditions](verification-notes.md)
- Historical gaps in [part 1](known-gaps-01.md), [part 2](known-gaps-02.md), [part 3](known-gaps-03.md) and [part 4](known-gaps-04.md)
- Debugging lessons in [part 1](debugging-lessons-01.md) and [part 2](debugging-lessons-02.md)

## Preservation of the former guide

The split reference files preserve the previous `AGENTS.md`, including its dated reports, wording, original section numbers and the parallel first-launch brief 262. References to old section numbers resolve through the table above. The original 1,422,789 bytes were reconstructed and verified with SHA-256 `4909f51cca8a7b5f0ec6ffb86b936badaa476e58a9df0a6b56dc70627f49cf24`. Continued sections have a heading and, for tables, column labels for Markdown rendering.
