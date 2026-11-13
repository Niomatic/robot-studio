import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import type { Sketch } from '@core/sketch';

export interface SketchPaths {
  /** Folder handed to the compiler; named after the main .ino file. */
  dir: string;
  /** Compiler output; kept between builds so rebuilds are incremental. */
  buildPath: string;
}

const safe = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, '_');

/** Writes a controller's sketch to disk, replacing whatever the previous build left there. */
export function writeSketch(buildRoot: string, projectId: string, sketch: Sketch): SketchPaths {
  const base = join(buildRoot, safe(projectId), safe(sketch.partId));
  const dir = join(base, 'sketch', sketch.name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const file of sketch.files) {
    const target = resolve(dir, file.path);
    if (!target.startsWith(dir + sep)) throw new Error(`File path "${file.path}" would be written outside the sketch folder.`);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content, 'utf8');
  }
  return { dir, buildPath: join(base, 'out') };
}
