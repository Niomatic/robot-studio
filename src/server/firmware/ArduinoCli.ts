import type { ToolchainPort } from '@core/protocol';
import { runProcess, type RunOptions, type RunResult } from './process';

type Log = (text: string) => void;

const MINUTE = 60_000;

/** Parses the JSON a command printed; null when it is not JSON. */
function parseJson(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** A typed, minimal wrapper around one arduino-cli binary. It knows the CLI, nothing about projects. */
export class ArduinoCli {
  constructor(readonly path: string) {}

  private run(args: string[], opts: RunOptions): Promise<RunResult> {
    return runProcess(this.path, [...args, '--no-color'], opts);
  }

  /** Version string, or null when this binary does not behave like arduino-cli. */
  async version(): Promise<string | null> {
    const r = await this.run(['version', '--json'], { timeoutMs: 10_000 });
    if (r.code !== 0) return null;
    const v = parseJson(r.stdout)?.VersionString;
    return typeof v === 'string' ? v : (/\b(\d+\.\d+\.\d+)\b/.exec(r.stdout)?.[1] ?? null);
  }

  async cores(): Promise<{ id: string; version: string }[]> {
    const r = await this.run(['core', 'list', '--json'], { timeoutMs: 30_000 });
    const list = parseJson(r.stdout)?.platforms;
    if (!Array.isArray(list)) return [];
    return list.filter((p) => p?.id && p.installed_version).map((p) => ({ id: String(p.id), version: String(p.installed_version) }));
  }

  async ports(): Promise<ToolchainPort[]> {
    const r = await this.run(['board', 'list', '--json'], { timeoutMs: 20_000 });
    const list = parseJson(r.stdout)?.detected_ports;
    if (!Array.isArray(list)) return [];
    return list
      .filter((d) => d?.port?.address)
      .map((d) => {
        const board = Array.isArray(d.matching_boards) ? d.matching_boards[0] : undefined;
        return {
          address: String(d.port.address),
          label: String(d.port.label ?? d.port.address),
          ...(d.port.protocol ? { protocol: String(d.port.protocol) } : {}),
          ...(board?.name ? { board: String(board.name) } : {}),
          ...(board?.fqbn ? { fqbn: String(board.fqbn) } : {}),
        };
      });
  }

  /** Compiles a sketch folder. The result is JSON on stdout (see CompileOutput). */
  compile(sketchDir: string, fqbn: string, buildPath: string, index: string[]): Promise<RunResult> {
    return this.run(['compile', '--fqbn', fqbn, '--build-path', buildPath, '--warnings', 'default', '--json', ...index, sketchDir], { timeoutMs: 10 * MINUTE });
  }

  /** Flashes the binaries already built in `buildPath`. Does not compile. */
  upload(sketchDir: string, fqbn: string, port: string, buildPath: string, index: string[], onOutput: Log): Promise<RunResult> {
    return this.run(['upload', '--fqbn', fqbn, '--port', port, '--build-path', buildPath, ...index, sketchDir], { timeoutMs: 5 * MINUTE, onOutput });
  }

  updateIndex(index: string[], onOutput: Log): Promise<RunResult> {
    return this.run(['core', 'update-index', ...index], { timeoutMs: 5 * MINUTE, onOutput });
  }

  installCore(core: string, index: string[], onOutput: Log): Promise<RunResult> {
    return this.run(['core', 'install', core, ...index], { timeoutMs: 45 * MINUTE, onOutput });
  }
}
