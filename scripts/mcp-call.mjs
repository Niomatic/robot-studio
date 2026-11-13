// Call one Robot Studio MCP tool from the shell. The app must be running.
//
//   node scripts/mcp-call.mjs get_project
//   node scripts/mcp-call.mjs search_catalog "{\"query\":\"608\"}"
//   node scripts/mcp-call.mjs capture_view "{\"workspace\":\"schematic\"}" --out shot.jpg
import { writeFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const out = outIndex >= 0 ? args.splice(outIndex, 2)[1] : null;
const [tool, json] = args;
if (!tool) {
  console.error('usage: node scripts/mcp-call.mjs <tool> [json-arguments] [--out image-file]');
  process.exit(2);
}

const client = new Client({ name: 'robot-studio-cli', version: '1.0.0' });
await client.connect(new StreamableHTTPClientTransport(new URL(process.env.ROBOT_STUDIO_MCP ?? 'http://127.0.0.1:7801/mcp')));
const result = await client.callTool({ name: tool, arguments: json ? JSON.parse(json) : {} });
for (const item of result.content) {
  if (item.type === 'text') {
    try {
      console.log(JSON.stringify(JSON.parse(item.text), null, 2));
    } catch {
      console.log(item.text);
    }
  } else if (item.type === 'image') {
    if (out) {
      writeFileSync(out, Buffer.from(item.data, 'base64'));
      console.log(`image saved to ${out}`);
    } else console.log(`[image ${item.mimeType}, ${Math.round((item.data.length * 3) / 4 / 1024)} kB — pass --out <file> to save it]`);
  }
}
await client.close();
process.exit(result.isError ? 1 : 0);
