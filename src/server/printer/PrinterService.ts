import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { PRINTER_LINK, type PrinterLink, type SendResult } from '@core/printerLink';
import type { SliceResult } from '@core/slicing';
import { machineFor, type Machine } from '@core/workshop';
import type { Jobs } from '../jobs/Jobs';
import type { WorkshopService } from '../workshop/WorkshopService';

const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`;

/** What a printer said when it refused, short enough to show. */
async function refusal(res: Response): Promise<string> {
  const text = (await res.text().catch(() => '')).replace(/\s+/g, ' ').trim().slice(0, 200);
  const why = res.status === 401 || res.status === 403 ? ' — the printer did not accept the key: check it in Workshop' : res.status === 409 ? ' — the printer is busy, or a file of that name is being printed' : '';
  return `HTTP ${res.status} ${res.statusText}${why}${text ? `: ${text}` : ''}`;
}

/**
 * Hands a sliced file to a printer (brief 174): copied into a folder (an SD card, a USB stick), or uploaded to the
 * printer's own web interface on the local network — PrusaLink, OctoPrint or Klipper's Moonraker — which may be told
 * to start printing it. The key such an interface asks for is kept here, in the data folder, apart from the
 * workshop: it is never sent to a window or an agent. Only a file sliced for that printer, as the part is now, is sent.
 */
export class PrinterService {
  private readonly file: string;
  private keys: Record<string, string> = {};

  constructor(private readonly workshop: WorkshopService, private readonly currentSlice: (moduleId: string, machine: Machine) => SliceResult | undefined, private readonly jobs: Jobs, dataDir: string) {
    this.file = join(dataDir, 'printer-keys.json');
    try {
      if (existsSync(this.file)) this.keys = JSON.parse(readFileSync(this.file, 'utf8'));
    } catch {
      /* a file that cannot be read holds no key: the person enters it again */
    }
  }

  /** The printers a key is kept for: that one is there, never what it is. */
  get withKey(): string[] {
    return Object.keys(this.keys);
  }

  /** Keeps the key a printer's web interface asks for, or forgets it (null). Entered by the person, in the window. */
  setKey(ref: string, key: string | null): { machine: string; hasKey: boolean } {
    const machine = this.workshop.machine(ref);
    const next = { ...this.keys };
    if (key === null || !key.trim()) delete next[machine.id];
    else if (key.length > 200 || /[\x00-\x1f]/.test(key)) throw new Error('That is not a key a printer gives.');
    else next[machine.id] = key.trim();
    this.keys = next;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, JSON.stringify(next));
    renameSync(`${this.file}.tmp`, this.file);
    return { machine: machine.id, hasKey: machine.id in next };
  }

  /** The printer a part is sent to, its link, and the slice that is sent: refused with what to do when one is missing. */
  plan(moduleId: string, ref?: string): { machine: Machine; link: PrinterLink; slice: SliceResult } {
    const machine = ref ? this.workshop.machine(ref) : machineFor(this.workshop.state, '3d-print');
    if (!machine || machine.kind !== 'printer') throw new Error('This workshop has no 3D printer to send it to.');
    const link = machine.link;
    if (!link) throw new Error(`Nothing says how files reach ${machine.name}. Say it in Build → Workshop → ${machine.name} (agents: set_machine with "link"): a folder, or its address on the local network.`);
    const slice = this.currentSlice(moduleId, machine);
    if (!slice) throw new Error(`There is no slice of this part for ${machine.name} as the part is now: slice it first (slice_part).`);
    if (!existsSync(slice.path)) throw new Error(`The sliced file is gone (${slice.path}): slice the part again.`);
    return { machine, link, slice };
  }

  /** Sends the current slice of a part to its printer. `start` also tells the printer to print it. */
  async send(moduleId: string, opts: { machine?: string; start?: boolean } = {}): Promise<SendResult> {
    const { machine, link, slice } = this.plan(moduleId, opts.machine);
    const info = PRINTER_LINK[link.kind];
    const start = opts.start === true;
    if (start && !info.canStart) throw new Error(`${info.label} cannot start a print: the file is copied, and the print is started at the printer.`);
    const key = this.keys[machine.id];
    if (info.key === 'required' && !key) throw new Error(`${info.label} asks for an API key, and none is kept for ${machine.name}. The person enters it in Build → Workshop → ${machine.name}: it is shown in the printer's own settings.`);
    const name = basename(slice.path);
    const size = statSync(slice.path).size;

    return this.jobs.run({ key: `printer.send:${machine.id}`, label: `Sending ${name} to ${machine.name}`, place: 'build', cancellable: true, mode: 'queue' }, async (job) => {
      job.progress(null, `${megabytes(size)}${start ? ', then printing' : ''}`);
      const done = (file: string): SendResult => ({ moduleId, machine: machine.id, file, started: start, at: new Date().toISOString() });
      if (link.kind === 'folder') {
        if (!existsSync(link.address) || !statSync(link.address).isDirectory()) throw new Error(`The folder ${link.address} is not there: put the card or the stick in, or name another folder in Workshop.`);
        const target = join(link.address, name);
        copyFileSync(slice.path, target);
        return done(target);
      }
      const signal = AbortSignal.any([job.signal, AbortSignal.timeout(180_000)]);
      const headers: Record<string, string> = key ? { 'X-Api-Key': key } : {};
      const body = readFileSync(slice.path);
      let res: Response;
      try {
        if (link.kind === 'prusalink') {
          // The storage the printer writes to: the first it says is there and not read-only; a printer that does not say has "usb".
          const storages = await fetch(`${link.address}/api/v1/storage`, { headers, signal }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
          const storage = String((storages?.storage_list ?? []).find((s: any) => s?.available !== false && !s?.read_only)?.path ?? '/usb').replace(/^\/+|\/+$/g, '');
          res = await fetch(`${link.address}/api/v1/files/${encodeURIComponent(storage)}/${encodeURIComponent(name)}`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/octet-stream', 'Print-After-Upload': start ? '?1' : '?0', Overwrite: '?1' }, body, signal });
        } else {
          const form = new FormData();
          form.set('file', new Blob([body]), name);
          if (link.kind === 'moonraker') form.set('root', 'gcodes');
          form.set('print', start ? 'true' : 'false');
          res = await fetch(`${link.address}${link.kind === 'octoprint' ? '/api/files/local' : '/server/files/upload'}`, { method: 'POST', headers, body: form, signal });
        }
      } catch (error) {
        job.check();
        throw new Error(`${machine.name} did not answer at ${link.address}: ${(error as Error).message}. Is it on, and on this network?`);
      }
      if (!res.ok) throw new Error(`${machine.name} refused the file: ${await refusal(res)}`);
      return done(name);
    });
  }
}
