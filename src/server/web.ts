import { startServer } from './http';

/** Test-only web host: the same engines and MCP, with no desktop shell hooks. */
async function main() {
  const dataDir = process.env.ROBOT_STUDIO_DATA_DIR;
  const port = Number(process.env.ROBOT_STUDIO_PORT);
  if (!dataDir || !Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('An isolated data directory and a valid sandbox port are required.');
  const server = await startServer({ dataDir, port, version: 'web-sandbox', firstRunSample: false });
  console.log(`Web sandbox: http://localhost:5173/?port=${server.port}`);
  console.log(`Sandbox MCP: http://127.0.0.1:${server.port}/mcp`);
  console.log(`Sandbox data: ${dataDir}`);
  let closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    await server.close();
    process.exit(0);
  };
  process.once('SIGINT', () => { void close(); });
  process.once('SIGTERM', () => { void close(); });
}

void main().catch((error) => { console.error(error); process.exitCode = 1; });
