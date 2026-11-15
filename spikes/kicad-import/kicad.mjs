// What the spike asks of KiCad itself: its own saved form of a board or a schematic (the oracle),
// its statistics, its DRC counts and its IPC-D-356 pad list. Every call works on a copy.
import { copyFileSync, mkdirSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';

export function kicad(cli) {
  const run = (args, timeout = 600000) => {
    const t0 = performance.now();
    try {
      execFileSync(cli, args, { stdio: 'pipe', timeout, maxBuffer: 1 << 26 });
      return { ok: true, ms: Math.round(performance.now() - t0) };
    } catch (error) {
      return { ok: false, ms: Math.round(performance.now() - t0), error: String(error.stderr || error.stdout || error.message).trim().slice(0, 300) };
    }
  };
  return {
    /** KiCad loads the file and saves it again: two files with the same content give the same text. */
    canonical(file, folder, kind = 'pcb') {
      mkdirSync(folder, { recursive: true });
      const copy = join(folder, basename(file));
      copyFileSync(file, copy);
      const result = run([kind, 'upgrade', '--force', copy]);
      return { ...result, file: copy };
    },
    /** The same for a copy that may be overwritten: a footprint library folder, or a symbol library. */
    resave(path, kind) {
      return run([kind, 'upgrade', '--force', path]);
    },
    stats(file, out) {
      mkdirSync(dirname(out), { recursive: true });
      const result = run(['pcb', 'export', 'stats', '--format', 'json', '-o', out, file]);
      if (!result.ok) return { error: result.error };
      const data = JSON.parse(readFileSync(out, 'utf8'));
      delete data.date; delete data.source; delete data.file;
      return data;
    },
    drc(file, out) {
      mkdirSync(dirname(out), { recursive: true });
      if (existsSync(out)) rmSync(out);
      const result = run(['pcb', 'drc', '--format', 'json', '--severity-all', '-o', out, file], 1200000);
      if (!existsSync(out)) return { error: result.error ?? 'no report' };
      const data = JSON.parse(readFileSync(out, 'utf8'));
      const kinds = {};
      for (const v of data.violations ?? []) kinds[v.type] = (kinds[v.type] ?? 0) + 1;
      return { violations: data.violations?.length ?? 0, unconnected: data.unconnected_items?.length ?? 0, kinds, ms: result.ms };
    },
    ipcd356(file, out) {
      mkdirSync(dirname(out), { recursive: true });
      const result = run(['pcb', 'export', 'ipcd356', '-o', out, file]);
      if (!result.ok) return { error: result.error };
      return { text: readFileSync(out, 'latin1') };
    },
  };
}
