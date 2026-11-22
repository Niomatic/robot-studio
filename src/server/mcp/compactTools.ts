import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ToolRegistrar, ToolResult } from '../mcp';
import { GUIDE_TOPICS } from './instructions';

export const COMPACT_INSTRUCTIONS = `Robot Studio operates the user's live CAD/EDA project. Changes appear in the window immediately.
Start with execute_tool {"name":"get_project_summary"}. Use get_project through execute_tool when you need full project details.
Use search_tools with a few English keywords or an exact operation name (empty query browses all). Use describe_tool for one operation's input schema, then execute_tool with its exact name and arguments object. Use the returned nextOffset to continue a page. All project operations are available this way.
Use read_guide to list workflow topics and read one when needed. Units are millimetres and degrees, Z-up, Euler XYZ. Pins use PART.PIN, mechanical ports use PART.PORT.
Tool answers may also carry user_annotations from the window. When you take a note, call acknowledge_annotations through execute_tool with its ids and status "received" or "working". When finished, acknowledge "done" with a short reply. Use the annotations guide for details.
Inspect the current design, prefer small changes, check design_feedback, and use run_checks before presenting a design as finished. Follow the target operation's approval requirements.`;

export interface CatalogTool {
  name: string;
  description: string;
  inputSchema: z.ZodObject;
  annotations: { readOnlyHint: boolean; openWorldHint: boolean };
  invoke: (args: Record<string, unknown>) => Promise<ToolResult>;
}

const MAX_RESULTS = 12;
const GUIDE_PAGE_LENGTH = 1_800;
const nameInput = z.string().min(1).max(128);
const offsetInput = z.number().int().min(0).optional();
// Preserve the raw object so only the target schema can accept or reject its keys.
const operationArguments = z.unknown()
  .refine((value) => value !== null && typeof value === 'object' && !Array.isArray(value), 'Expected an arguments object.')
  .meta({ type: 'object', additionalProperties: true });

function page<T>(items: T[], offset: number, limit: number) {
  const end = offset + limit;
  return { items: items.slice(offset, end), total: items.length, nextOffset: end < items.length ? end : null };
}

function matchingTools(catalog: ReadonlyMap<string, CatalogTool>, query: string): CatalogTool[] {
  const term = query.trim().toLowerCase();
  if (!term) return [...catalog.values()];
  const exact = catalog.get(term);
  if (exact) return [exact];
  const words = term.match(/[a-z0-9]+/g);
  if (!words) return [];
  const matches: { tool: CatalogTool; score: number }[] = [];
  for (const tool of catalog.values()) {
    const parts = tool.name.split('_');
    const description = tool.description.toLowerCase();
    const scores = words.map((word) => parts.includes(word) ? 4 : tool.name.includes(word) ? 2 : description.includes(word) ? 1 : 0);
    if (scores.every((score) => score > 0)) matches.push({ tool, score: scores.reduce<number>((sum, score) => sum + score, 0) });
  }
  return matches.sort((a, b) => b.score - a.score).map(({ tool }) => tool);
}

function readGuide(topic: string | undefined, offset: number) {
  if (topic === undefined) {
    const { items, total, nextOffset } = page(GUIDE_TOPICS.map(({ id, title }) => ({ id, title })), offset, MAX_RESULTS);
    return { topics: items, total, nextOffset };
  }
  const guide = GUIDE_TOPICS.find(({ id }) => id === topic);
  if (!guide) throw new Error(`Unknown guide topic "${topic}". Call read_guide without a topic to list them.`);
  const end = Math.min(guide.text.length, offset + GUIDE_PAGE_LENGTH);
  const breakAt = guide.text.lastIndexOf(' ', end - 1);
  const next = end < guide.text.length && breakAt > offset + GUIDE_PAGE_LENGTH / 2 ? breakAt + 1 : end;
  return { topic, title: guide.title, text: guide.text.slice(offset, next), nextOffset: next < guide.text.length ? next : null };
}

export function registerCompactTools(server: McpServer, exposeTool: ToolRegistrar, catalog: ReadonlyMap<string, CatalogTool>): void {
  const getTool = (name: string): CatalogTool => {
    const tool = catalog.get(name);
    if (!tool) throw new Error(`Unknown operation "${name}". Use search_tools to find its exact name.`);
    return tool;
  };

  exposeTool('search_tools', {
    description: 'Find operations by exact name or a few English keywords. Use an empty query to browse. Returns short descriptions and a nextOffset.',
    input: { query: z.string().max(160), limit: z.number().int().min(1).max(MAX_RESULTS).optional(), offset: offsetInput },
  }, ({ query, limit = 8, offset = 0 }) => {
    const { items, total, nextOffset } = page(matchingTools(catalog, query), offset, limit);
    const tools = items.map((tool) => ({
      name: tool.name,
      description: tool.description.split('\n', 1)[0].trim().slice(0, 148),
      write: !tool.annotations.readOnlyHint,
    }));
    return { tools, total, nextOffset };
  });

  exposeTool('describe_tool', {
    description: 'Read one operation’s complete input schema, description and effect hints. Pass its exact name.',
    input: { name: nameInput },
  }, ({ name }) => {
    const { description, inputSchema, annotations } = getTool(name);
    return { name, description, inputSchema: z.toJSONSchema(inputSchema, { target: 'draft-07', io: 'input' }), annotations };
  });

  exposeTool('read_guide', {
    description: 'Read one Robot Studio workflow guide in short pages. Omit topic to list topic IDs. Continue with nextOffset.',
    input: { topic: nameInput.optional(), offset: offsetInput },
  }, ({ topic, offset = 0 }) => readGuide(topic, offset));

  server.registerTool('execute_tool', {
    description: 'Run one Robot Studio operation with its exact name and arguments object. Use describe_tool for its input schema and effect hints.',
    inputSchema: z.strictObject({ name: nameInput, arguments: operationArguments.optional() }),
    annotations: { readOnlyHint: false, openWorldHint: true },
  }, async ({ name, arguments: args }) => {
    const tool = getTool(name);
    const validated = await tool.inputSchema.safeParseAsync(args ?? {});
    if (!validated.success) throw new Error(`Invalid arguments for tool ${name}: ${z.prettifyError(validated.error)}`);
    return tool.invoke(validated.data);
  });
}
