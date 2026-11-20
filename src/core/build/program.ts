import { generatedNames } from '../codegen/names';
import { pinMapFileName } from '../pinmap';
import { coreOfFqbn } from '../sketch';
import type { ModuleLookup, Project } from '../types';

/**
 * How each controller's program gets onto it (brief 97). Robot Studio does not write
 * programmers of its own: where the whole way is open source it runs those tools itself,
 * a Linux computer is given files, and anything else is handed to its maker's tool.
 */

/**
 * built-in — arduino-cli compiles it and the uploader in its board package writes it, all open source.
 * copy     — a computer running Linux: the files are copied onto it, nothing is flashed.
 * vendor   — Robot Studio cannot write it (no board name for arduino-cli, or an external programmer it does not
 *            drive yet): the sources are exported for the tool its maker provides.
 */
export type ProgramRoute = 'built-in' | 'copy' | 'vendor';

export const ROUTE_LABEL: Record<ProgramRoute, string> = {
  'built-in': 'Built in · open source',
  copy: 'Copied onto it',
  vendor: "The maker's tool",
};

/** The open-source tool each board package writes a chip with (installed with the package). */
const UPLOADER: Record<string, string> = {
  'arduino:avr': 'avrdude',
  'arduino:samd': 'bossac',
  'esp32:esp32': 'esptool',
  'rp2040:rp2040': 'picotool',
};

export interface ProgramItem {
  partId: string;
  /** What the part is called in the robot, and what it is. */
  name: string;
  board: string;
  platform: string;
  fqbn?: string;
  route: ProgramRoute;
  /** The tool that writes it, when it is known. */
  uploader?: string;
  /** How its program gets onto it, in words. */
  how: string;
  /** Its source files, and the pin map made from the wiring. */
  files: string[];
  pinMap: string;
  /** Every file written from the design for this controller, the pin map among them. */
  generated: string[];
  /** Its folder in the build: designator and board. */
  folder: string;
  /** For a compiled program, the folder its sources go in inside that: named after its main .ino, as Arduino requires. */
  sketch?: string;
}

const folderSlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function programItems(project: Project, lookup: ModuleLookup): ProgramItem[] {
  const out: ProgramItem[] = [];
  for (const part of project.parts) {
    const def = lookup(part.moduleId);
    const prog = def?.programmable;
    if (!def || !prog) continue;
    const fqbn = part.build?.fqbn ?? prog.fqbn;
    const external = prog.upload?.via === 'programmer';
    const route: ProgramRoute = prog.platform === 'linux' || prog.upload?.via === 'on-device' ? 'copy' : fqbn && !external ? 'built-in' : 'vendor';
    const uploader = route === 'built-in' && fqbn ? UPLOADER[coreOfFqbn(fqbn)] : undefined;
    const files = project.firmware.filter((f) => f.partId === part.id).map((f) => f.path);
    const inos = files.filter((f) => !f.includes('/') && f.toLowerCase().endsWith('.ino'));
    const main = inos.includes('main.ino') ? 'main.ino' : inos[0];
    out.push({
      partId: part.id,
      name: part.name,
      board: def.name,
      platform: prog.platform,
      ...(fqbn ? { fqbn } : {}),
      route,
      ...(uploader ? { uploader } : {}),
      how: howText(route, fqbn, uploader),
      files,
      pinMap: pinMapFileName(def),
      generated: generatedNames(def).map((g) => g.path),
      folder: `${part.id}-${folderSlug(def.name)}`,
      ...(route === 'built-in' && main ? { sketch: main.slice(0, -4) } : {}),
    });
  }
  return out;
}

function howText(route: ProgramRoute, fqbn: string | undefined, uploader: string | undefined): string {
  if (route === 'copy') return 'It runs Linux: nothing is flashed. Put its operating system on the SD card with Raspberry Pi Imager (open source), then copy these files onto it — over SSH or onto the card — and start the main file.';
  if (route === 'vendor' && fqbn) return "It is written through an external programmer, which Robot Studio does not drive yet. Its sources are exported: build them with arduino-cli and write them with the programmer's own software.";
  if (route === 'vendor') return 'arduino-cli has no board name for this chip, so Robot Studio cannot build or write it. Its sources are exported: build and write them with the tool its maker provides.';
  const writer = uploader ? `${uploader}, which comes with the ${coreOfFqbn(fqbn!)} board package,` : `the uploader of the ${coreOfFqbn(fqbn!)} board package`;
  return `arduino-cli compiles it and ${writer} writes it over the USB cable. Both are open source and Robot Studio runs them itself — no other program is needed.`;
}
