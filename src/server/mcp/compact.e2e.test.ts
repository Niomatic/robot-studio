import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MCP_COMPACT_PATH } from '@core/protocol';
import { startServer, type StudioServer } from '../http';

const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

async function callJson(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as { type: string; text?: string }[];
  const text = content[0]?.text ?? '';
  if (result.isError) throw new Error(`${name}: ${text}`);
  return JSON.parse(text);
}

it('keeps the automatically loaded repository instructions within budget', () => {
  const agents = readFileSync(new URL('../../../AGENTS.md', import.meta.url));
  const claude = readFileSync(new URL('../../../CLAUDE.md', import.meta.url));
  expect(agents.byteLength).toBeLessThanOrEqual(12 * 1024);
  expect(agents.byteLength + claude.byteLength).toBeLessThanOrEqual(16 * 1024);
  const imports = [...`${agents}\n${claude}`.matchAll(/(?:^|\s)(@[\w./~][^\s]*)/g)];
  expect(imports.map(([, entry]) => entry)).toEqual(['@AGENTS.md']);
  const config = JSON.parse(readFileSync(new URL('../../../.mcp.json', import.meta.url), 'utf8'));
  expect(new URL(config.mcpServers['robot-studio'].url).pathname).toBe(MCP_COMPACT_PATH);
});

describe('compact MCP over Streamable HTTP', () => {
  const full = new Client({ name: 'full-test', version: '1' });
  const compact = new Client({ name: 'compact-test', version: '1' });
  const image = Buffer.from('screenshot fixture');
  let dataDir: string;
  let server: StudioServer;

  beforeAll(async () => {
    dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-compact-test-'));
    server = await startServer({
      dataDir,
      port: 0,
      version: 'test',
      hooks: { captureScreenshot: async () => ({ data: image, mimeType: 'image/png' }) },
    });
    await Promise.all([
      full.connect(new StreamableHTTPClientTransport(new URL(server.info.mcpUrl))),
      compact.connect(new StreamableHTTPClientTransport(new URL(server.info.mcpCompactUrl))),
    ]);
  });

  afterAll(async () => {
    await Promise.all([full.close(), compact.close()]);
    await server?.close();
    if (dataDir) rmSync(dataDir, { recursive: true, force: true, maxRetries: 3 });
  });

  it('publishes four small tools and discovers the same enabled tools as the full endpoint', async () => {
    const [compactList, fullList] = await Promise.all([compact.listTools(), full.listTools()]);
    const instructions = compact.getInstructions() ?? '';
    expect(instructions).toContain('get_project_summary');
    expect(Buffer.byteLength(instructions)).toBeLessThanOrEqual(2 * 1024);
    expect(bytes({ instructions, ...compactList })).toBeLessThanOrEqual(8 * 1024);
    expect(compactList.tools.map((tool) => tool.name).sort()).toEqual(['describe_tool', 'execute_tool', 'read_guide', 'search_tools']);
    const fullNames = fullList.tools.map((tool) => tool.name);
    expect(fullNames).toEqual(server.info.tools.map((tool) => tool.name));

    const discovered: string[] = [];
    do {
      const page = await callJson(compact, 'search_tools', { query: '', limit: 12, offset: discovered.length });
      expect(page.tools.length).toBeGreaterThan(0);
      expect(page.tools.length).toBeLessThanOrEqual(12);
      expect(bytes(page)).toBeLessThanOrEqual(4 * 1024);
      expect(page.total).toBe(fullNames.length);
      discovered.push(...page.tools.map((tool: { name: string }) => tool.name));
      expect(page.nextOffset).toBe(discovered.length < fullNames.length ? discovered.length : null);
    } while (discovered.length < fullNames.length);
    expect(discovered).toEqual(fullNames);

    const match = await callJson(compact, 'search_tools', { query: 'create_assembly' });
    expect(match.tools[0]).toMatchObject({ name: 'create_assembly', write: true });
    for (const name of ['create_assembly', 'set_pcb_configuration']) {
      const spec = await callJson(compact, 'describe_tool', { name });
      const native = fullList.tools.find((tool) => tool.name === name)!;
      expect(spec).toEqual({ name, description: native.description, inputSchema: native.inputSchema, annotations: native.annotations });
    }
  });

  it('retrieves task guidance in bounded pages', async () => {
    const first = await callJson(compact, 'read_guide');
    expect(first.topics.length).toBeLessThanOrEqual(12);
    expect(bytes(first)).toBeLessThanOrEqual(4 * 1024);
    expect(first.nextOffset).toBe(first.topics.length);
    const continued = await callJson(compact, 'read_guide', { offset: first.nextOffset });
    expect(continued.topics[0].id).not.toBe(first.topics[0].id);
    const topic = 'workflow';
    const page = await callJson(compact, 'read_guide', { topic });
    expect(page).toMatchObject({ topic, title: expect.any(String) });
    expect(page.text.length).toBeGreaterThan(0);
    expect(page.text.length).toBeLessThanOrEqual(1800);
    expect(page.nextOffset).toBe(page.text.length);
    const next = await callJson(compact, 'read_guide', { topic, offset: page.nextOffset });
    expect(next.text.length).toBeGreaterThan(0);
    expect(next.text.length).toBeLessThanOrEqual(1800);
    expect(next.text).not.toBe(page.text);
  });

  it('shares project changes and keeps validation, approvals, images and notes', async () => {
    const execute = (name: string, args: Record<string, unknown> = {}) => compact.callTool({ name: 'execute_tool', arguments: { name, arguments: args } });
    const original = await callJson(full, 'get_project_summary');
    const description = 'x'.repeat(600);
    expect((await execute('set_project_info', { name: 'Ignored', unexpected: true })).isError).toBe(true);
    expect((await execute('set_project_info', { name: 'Ignored', ['__proto__']: {} })).isError).toBe(true);
    expect((await execute('set_pcb_configuration', { configuration: { rules: { unexpected: true } } })).isError).toBe(true);
    expect((await callJson(full, 'get_project_summary')).name).toBe(original.name);
    expect((await execute('set_project_info', { name: 'Compact test', description })).isError).toBeFalsy();
    expect(await callJson(full, 'get_project_summary')).toMatchObject({ name: 'Compact test', description: description.slice(0, 500), descriptionTruncated: true });
    expect(await callJson(compact, 'execute_tool', { name: 'get_project' })).toMatchObject({ name: 'Compact test', description });
    expect((await execute('unknown_tool')).isError).toBe(true);
    const blocked = await execute('install_addon', { source: 'own', id: 'robotstudio.bambu-lab' });
    expect(blocked.isError).toBe(true);
    expect(blocked.content).toEqual([expect.objectContaining({ text: expect.stringContaining("needs the user's approval") })]);
    expect(await callJson(full, 'undo')).toMatchObject({ undone: true });
    expect((await callJson(full, 'get_project_summary')).name).toBe(original.name);

    const cover = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/AFcAAAAASUVORK5CYII=';
    expect((await execute('set_project_cover', { imageDataUrl: cover })).isError).toBeFalsy();
    expect(server.store.activity.at(-1)).toMatchObject({ tool: 'set_project_cover', summary: '', ok: true });
    expect(await callJson(full, 'get_project_cover', { includeImageData: true })).toMatchObject({ imageDataUrl: cover });

    server.store.dispatch({ type: 'annotation.add', place: 'assembly', text: 'Check the bearings', target: { kind: 'place', label: 'Robot' } }, 'ui');
    const screenshot = await execute('capture_view');
    expect(screenshot.content).toEqual([
      { type: 'image', data: image.toString('base64'), mimeType: 'image/png' },
      { type: 'text', text: expect.stringContaining('Check the bearings') },
    ]);
    expect(server.store.activity.at(-1)).toMatchObject({ tool: 'capture_view', ok: true });
  });
});
