# Robot Studio agent context plan

Robot Studio should work with agents whose models have small context windows and with
clients that load every tool schema at connection time. Agents need the same project
capabilities, validation, approval prompts and design feedback through both MCP profiles.

## Connect and work

| Profile | Default address | Use it for |
| --- | --- | --- |
| Full | `http://127.0.0.1:7801/mcp` | Existing scripts, native tool names and clients applying permission rules to individual tools |
| Compact | `http://127.0.0.1:7801/mcp/compact` | Claude Code and other local Streamable HTTP clients that benefit from a small tool list |

Run Robot Studio on the same computer as the MCP client. **Connect an AI agent** opens
with **Full** selected. Select **Compact** to switch the endpoint address, Claude Code
command and JSON configuration to the lighter profile. The dialog uses the app's actual
port. Configure one profile per agent session. Both profiles operate on the open project.

| First actions in Compact | MCP tool arguments |
| --- | --- |
| Read project counts and issues | `execute_tool` with `{"name":"get_project_summary"}` |
| Find relevant tools | `search_tools` with `{"query":"assembly","limit":6}` |
| Read one tool schema | `describe_tool` with `{"name":"list_assemblies"}` |
| Call it with its documented arguments | `execute_tool` with `{"name":"list_assemblies","arguments":{}}` |
| Find studio guidance | `read_guide` with `{}`, then with `{"topic":"<id from the result>"}` |

Pass `nextOffset` back as `offset` when the next page is relevant. An empty search query
browses the catalog in registration order. An already known tool can be called directly
through `execute_tool`. Search results identify tools that write. Robot Studio applies
the original operation's approval checks in both profiles. A client's own per-tool
permission rules see the four compact tool names, so retain the full profile when you
rely on client rules for specific native tool names.
Clients that convert MCP schemas to model function definitions need to support the
dynamic keys in the `execute_tool` arguments object.

The repository `.mcp.json` selects compact. In Claude Code, check `claude mcp list` or
`/mcp` if a server registered in another scope still targets `/mcp`. Start a fresh
session to load the revised repository instructions and connection. The warning
`Remote managed settings failed to load` concerns the Claude profile credential used to
fetch managed settings. Check `/status` for that warning. A managed account's credentials
and policy are handled by Claude Code and its organization. [Claude Code MCP scopes](https://code.claude.com/docs/en/mcp#scope-hierarchy-and-precedence) · [Claude Code managed settings](https://code.claude.com/docs/en/server-managed-settings)

## Implementation and acceptance

| Work | Design | Acceptance |
| --- | --- | --- |
| Repository instructions | Keep `AGENTS.md` the short entry point. Claude imports that file. Read detailed owner briefs and engineering guidance through ordinary links as needed. | Repository instructions pass the byte budget test. Prior requirements and wording remain available by reference. |
| MCP initialization | Keep `/mcp` for native calls. Select compact by URL on the same HTTP server and project store. Register four public tools in compact. | Standard MCP clients discover compact without client-specific tool deferral. The same enabled tools remain available on both profiles. |
| On-demand discovery | Return small pages of one-line search matches or guidance. Describe one schema at a time. Use a counts-only project summary for orientation. | Bound discovery size and demonstrate that pagination visits the complete catalog. Verify the described input schema against native `tools/list`. |
| Execution | Reuse each native call's schema, handler and result path. | Verify edits and Undo across profiles, invalid inputs, Studio approval, image output, user annotations and activity logs on a disposable server. |
| Ongoing maintenance | Put large references in task guides and detailed project data behind targeted queries. Apply these rules when adding new features and tools. | Keep the budget tests passing. For large result sets offer filters, paging or a summary and retain access to the full result. |

## Context budgets

- `AGENTS.md` uses at most 12 KiB UTF-8. `AGENTS.md` and `CLAUDE.md` together use at
  most 16 KiB. Automatic imports stop at the root guide.
- Compact MCP initialization instructions use at most 2 KiB. Those instructions and
  the serialized `tools/list` payload together use at most 8 KiB. Maintain four public
  entry tools and keep new operations discoverable through the existing catalog.
- Search returns up to 12 short results. Each guide text page has at most 1,800 UTF-16
  code units. Return only the requested schema when describing an operation.
- Large explicit results, such as full project data and images, remain available.
  Measurements refer to the corresponding UTF-8 text or JSON payloads. Token count
  depends on the model and client.

Measured on the local web sandbox on 2026-11-22, with 372 enabled native operations,
the full initialization instructions and catalog occupied 571,114 bytes in one JSON
object. The compact profile used 3,248 bytes in the same format, a 99.4% reduction.

Run `npm test -- src/server/mcp/compact.e2e.test.ts` and `npm run typecheck` after
changes to these entry points. For client-specific behavior, Claude Code's own tool
deferral is documented separately. [Claude Code tool search](https://code.claude.com/docs/en/mcp#scale-with-mcp-tool-search)
