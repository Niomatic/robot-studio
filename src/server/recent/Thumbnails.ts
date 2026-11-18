import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathKey } from './pathKey';

const TYPES = ['webp', 'png', 'jpeg'] as const;
const MAX_BYTES = 1024 * 1024;

/** Pictures of robots as they were left, one per project file, kept in the data folder (never inside the project). */
export class Thumbnails {
  constructor(private dir: string) {}

  /** Stores a picture sent by the window as a data URL; anything but a small image is refused. */
  save(projectPath: string, dataUrl: string): void {
    const m = /^data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
    if (!m) throw new Error('A thumbnail must be a WebP, PNG or JPEG data URL.');
    const bytes = Buffer.from(m[2], 'base64');
    if (bytes.length > MAX_BYTES) throw new Error('The thumbnail is too large.');
    mkdirSync(this.dir, { recursive: true });
    this.remove(projectPath);
    const file = this.file(projectPath, m[1] as (typeof TYPES)[number]);
    writeFileSync(`${file}.tmp`, bytes);
    renameSync(`${file}.tmp`, file);
  }

  read(projectPath: string): string | null {
    for (const type of TYPES) {
      const file = this.file(projectPath, type);
      if (existsSync(file)) return `data:image/${type};base64,${readFileSync(file).toString('base64')}`;
    }
    return null;
  }

  /** Gives a project's picture to the same project under another path (its manifest renamed). A picture already kept there stays. */
  move(from: string, to: string): void {
    try {
      if (TYPES.some((type) => existsSync(this.file(to, type)))) return this.remove(from);
      for (const type of TYPES) if (existsSync(this.file(from, type))) renameSync(this.file(from, type), this.file(to, type));
    } catch {
      /* a picture is not worth more than that: the project is listed without it */
    }
  }

  remove(projectPath: string): void {
    for (const type of TYPES) rmSync(this.file(projectPath, type), { force: true });
  }

  private file(projectPath: string, type: (typeof TYPES)[number]): string {
    return join(this.dir, `${createHash('sha1').update(pathKey(projectPath)).digest('hex').slice(0, 20)}.${type}`);
  }
}
