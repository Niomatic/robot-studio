import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RouteRequest, RouteResult } from '@core/boardCircuit';
import { processFailure, runKicad } from '../../kicad/process';
import { writeFootprintBundle } from '../../kicad/footprintBundle';
import { locateAutorouter } from './locator';
import { requestBoard } from './requestBoard';
import { PYTHON_BRIDGE } from './pythonBridge';
import { validateNativeDrc, validateRoute } from './validate';

export async function routeNative(request: RouteRequest, toolsDir?: string): Promise<RouteResult> {
  const runtime = await locateAutorouter(toolsDir);
  if (!runtime.available) throw new Error(runtime.error);
  const started = performance.now(), folder = await mkdtemp(join(tmpdir(), 'robot-studio-routing-'));
  try {
    const native = await requestBoard(request);
    writeFootprintBundle(folder, native.files);
    await Promise.all([
      writeFile(join(folder, 'robot.kicad_pcb'), native.board), writeFile(join(folder, 'robot.kicad_pro'), native.project),
      writeFile(join(folder, 'robot.kicad_dru'), native.rules), writeFile(join(folder, 'bridge.py'), PYTHON_BRIDGE),
      writeFile(join(folder, 'request.json'), JSON.stringify({ origin: native.origin, keepouts: native.keepouts })),
    ]);
    const invoke = async (file: string, args: string[], timeoutMs = 120000) => {
      const result = await runKicad(file, args, { timeoutMs, cwd: folder });
      if (result.code !== 0 || result.error || result.timedOut || result.cancelled) throw new Error(`Native routing failed: ${processFailure(result)}`);
    };
    await invoke(runtime.python!, [join(folder, 'bridge.py'), 'export']);
    // Upstream always starts a release-check HTTP client. Keep it on a closed local
    // proxy rather than contacting GitHub; the router/GUI/API/analytics are separate.
    await invoke(runtime.java!, ['-Djava.awt.headless=true', '-Dhttp.proxyHost=127.0.0.1', '-Dhttp.proxyPort=9', '-Dhttps.proxyHost=127.0.0.1', '-Dhttps.proxyPort=9', '-Xmx768m', '-jar', runtime.jar!, '--gui.enabled=false', '--api_server.enabled=false', '--mcp_server.enabled=false', '--network.no_proxy=localhost,127.0.0.1', '-da', `--user_data_path=${join(folder, 'runtime')}`, '-de', join(folder, 'board.dsn'), '-do', join(folder, 'routed.ses'), '--router.autorouter.max_passes=30', '--router.automatic_neckdown=false', '--router.neck_width_um=0', '--router.strict_drc=true', '-mt', '2'], 180000);
    await invoke(runtime.python!, [join(folder, 'bridge.py'), 'import']);
    await invoke(runtime.kicad!, ['pcb', 'drc', '--severity-all', '--format', 'json', '--units', 'mm', '--output', join(folder, 'drc.json'), join(folder, 'robot.kicad_pcb')]);
    validateNativeDrc(await readFile(join(folder, 'drc.json'), 'utf8'));
    return validateRoute(JSON.parse(await readFile(join(folder, 'routes.json'), 'utf8')), request, performance.now() - started);
  } finally { await rm(folder, { recursive: true, force: true }); }
}
