import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ArduinoCli } from './ArduinoCli';

export interface LocatedCli {
  cli: ArduinoCli;
  version: string;
  /** True when it is the copy Robot Studio installed itself. */
  managed: boolean;
}

const EXE = process.platform === 'win32' ? 'arduino-cli.exe' : 'arduino-cli';

/** Where Robot Studio keeps its own copy of the tool. */
export const managedCliPath = (toolsDir: string): string => join(toolsDir, 'arduino-cli', EXE);

function candidates(toolsDir: string): { path: string; managed: boolean }[] {
  const env = process.env;
  const list = [
    { path: env.ROBOT_STUDIO_ARDUINO_CLI ?? '', managed: false },
    { path: managedCliPath(toolsDir), managed: true },
    { path: 'arduino-cli', managed: false }, // resolved through PATH
  ];
  if (process.platform === 'win32') {
    const ide = join('resources', 'app', 'lib', 'backend', 'resources', EXE);
    list.push(
      { path: join(env.ProgramFiles ?? 'C:\\Program Files', 'Arduino CLI', EXE), managed: false },
      { path: join(env.LOCALAPPDATA ?? '', 'Programs', 'Arduino IDE', ide), managed: false },
      { path: join(env.ProgramFiles ?? 'C:\\Program Files', 'Arduino IDE', ide), managed: false },
    );
  }
  return list.filter((c) => c.path && (c.path === 'arduino-cli' || existsSync(c.path)));
}

/** Finds a working arduino-cli: an explicit override, our own copy, PATH, then known install folders. */
export async function locateCli(toolsDir: string): Promise<LocatedCli | null> {
  for (const c of candidates(toolsDir)) {
    const cli = new ArduinoCli(c.path);
    const version = await cli.version();
    if (version) return { cli, version, managed: c.managed };
  }
  return null;
}
