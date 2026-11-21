import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { printerLinkSpec, type PrinterLink, type PrinterLinkSpec, type SendResult } from '@core/printerLink';
import type { SliceResult } from '@core/slicing';
import { machineFor, type Machine } from '@core/workshop';
import type { LinkSlice, PrinterLinkDriver } from '../addons/host';
import type { Jobs } from '../jobs/Jobs';
import type { WorkshopService } from '../workshop/WorkshopService';

const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`;

function requireFolder(folder: string): void {
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`The folder ${folder} is not there: put the card or the stick in, or name another folder in Workshop.`);
}

/** What a printer said when it refused, short enough to show. */
async function refusal(res: Response): Promise<string> {
  const text = (await res.text().catch(() => '')).replace(/\s+/g, ' ').trim().slice(0, 200);
  const why = res.status === 401 || res.status === 403 ? ' — the printer did not accept the key: check it in Workshop' : res.status === 409 ? ' — the printer is busy, or a file of that name is being printed' : '';
  return `HTTP ${res.status} ${res.statusText}${why}${text ? `: ${text}` : ''}`;
}

/** What a link's add-on is told of the file: what it was sliced as. */
const sliceOf = (slice: SliceResult): LinkSlice => ({ ...(slice.material ? { material: slice.material } : {}), ...(slice.generic ? { generic: true } : {}), slicer: slice.generic ? 'prusaslicer' : (slice.core ?? 'prusaslicer'), ...(slice.plate ? { plate: slice.plate } : {}) });

/**
 * Hands a sliced file to a printer (brief 174): copied into a folder (an SD card, a USB stick), or uploaded to the
 * printer's own web interface on the local network — PrusaLink, OctoPrint or Klipper's Moonraker; those are the
 * app's own. A printer reached its maker's own way is handed to the driver its add-on brings (brief 200). Each
 * may be told to start printing the file. The key such a printer asks for is kept here, in the data folder, apart
 * from the workshop: it is never sent to a window or an agent. Only a file sliced for that printer, as the part
 * is now, is sent.
 */
export class PrinterService {
  private readonly file: string;
  private keys: Record<string, string> = {};

  /** `driver` gives the driver of a kind of link an added add-on brings. */
  constructor(private readonly workshop: WorkshopService, private readonly currentSlice: (moduleId: string, machine: Machine) => SliceResult | undefined, private readonly jobs: Jobs, dataDir: string, private readonly driver: (kind: string) => PrinterLinkDriver | undefined = () => undefined) {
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

  /** What a link's kind is — refused, with where it comes from, when its add-on is not added here. */
  private spec(machine: Machine, link: PrinterLink): PrinterLinkSpec {
    const spec = printerLinkSpec(link.kind);
    if (!spec) throw new Error(`Files reach ${machine.name} by "${link.kind}", which comes with an add-on that is not added on this computer. The person adds it in Settings → Add-ons (agents: list_addons, install_addon).`);
    return spec;
  }

  /** The key kept for a printer — refused, with where the person enters it, when its link asks for one and none is kept. */
  private keyOf(machine: Machine, info: PrinterLinkSpec): string | undefined {
    const key = this.keys[machine.id];
    if (info.key?.required && !key) throw new Error(`${info.label} asks for ${/^[aeiou]/i.test(info.key.label) ? 'an' : 'a'} ${info.key.label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()).replace(/ \(.*$/, '')}, and none is kept for ${machine.name}. The person enters it in Build → Workshop → ${machine.name} (${info.key.hint.replace(/^As /, 'as ')}).`);
    return key;
  }

  /** How a send would go, in words: where to, and what the link's own driver says of it. For the question an agent's send waits on. */
  describe(moduleId: string, opts: { machine?: string; start?: boolean } = {}): { machine: Machine; link: PrinterLink; slice: SliceResult; label: string; says?: string } {
    const plan = this.plan(moduleId, opts.machine);
    const spec = this.spec(plan.machine, plan.link);
    // What would refuse the send is said before the person is asked.
    if (opts.start === true && !spec.canStart) throw new Error(`${spec.label} cannot start a print: the file is copied, and the print is started at the printer.`);
    this.keyOf(plan.machine, spec);
    let says: string | undefined;
    try {
      says = this.driver(plan.link.kind)?.says?.(plan.link, { start: opts.start === true, slice: sliceOf(plan.slice) }) || undefined;
    } catch {
      /* a driver that cannot say it says nothing */
    }
    return { ...plan, label: spec.label, ...(says ? { says: String(says).slice(0, 600) } : {}) };
  }

  /** Only the printer's configured folder may be opened, while it still matches the completed copy. */
  folderToReveal(ref: string, expected: string): string {
    const machine = this.workshop.machine(ref);
    if (machine.kind !== 'printer' || machine.link?.kind !== 'folder') throw new Error(`${machine.name} is not set up to receive G-code in a folder.`);
    const folder = resolve(machine.link.address);
    if (!isAbsolute(expected) || resolve(expected) !== folder) throw new Error(`${machine.name}'s destination folder no longer matches the folder the G-code was copied to.`);
    requireFolder(folder);
    return folder;
  }

  /** Sends the current slice of a part to its printer. `start` also tells the printer to print it. */
  async send(moduleId: string, opts: { machine?: string; start?: boolean } = {}): Promise<SendResult> {
    const { machine, link, slice } = this.plan(moduleId, opts.machine);
    const info = this.spec(machine, link);
    const start = opts.start === true;
    if (start && !info.canStart) throw new Error(`${info.label} cannot start a print: the file is copied, and the print is started at the printer.`);
    const key = this.keyOf(machine, info);
    const name = basename(slice.path);
    const size = statSync(slice.path).size;

    return this.jobs.run({ key: `printer.send:${machine.id}`, label: `Sending ${name} to ${machine.name}`, place: 'build', cancellable: true, mode: 'queue' }, async (job) => {
      job.progress(null, `${megabytes(size)}${start ? ', then printing' : ''}`);
      const done = (file: string, note?: string): SendResult => ({ moduleId, machine: machine.id, file, started: start, at: new Date().toISOString(), ...(note ? { note } : {}) });
      if (link.kind === 'folder') {
        const folder = resolve(link.address);
        requireFolder(folder);
        const target = join(folder, name);
        copyFileSync(slice.path, target);
        return { ...done(target), folder };
      }
      const signal = AbortSignal.any([job.signal, AbortSignal.timeout(180_000)]);
      const headers: Record<string, string> = key ? { 'X-Api-Key': key } : {};
      const body = readFileSync(slice.path);
      const driver = this.driver(link.kind);
      if (driver) {
        // A link of an add-on: its own driver hands the file over, and says what the person has to know of it.
        const sent = await driver.send({ link, ...(key ? { key } : {}), printer: machine.name, name, data: body, start, slice: sliceOf(slice), signal });
        job.check();
        if (!sent || typeof sent.file !== 'string') throw new Error(`${info.label} did not say what became of the file.`);
        return done(sent.file, typeof sent.note === 'string' ? sent.note.slice(0, 1000) : undefined);
      }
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
