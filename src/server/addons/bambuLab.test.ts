import { randomBytes } from 'node:crypto';
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer as createTlsServer, type TLSSocket } from 'node:tls';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addonManifest } from '@core/addons';
import type { FoundPrinter } from '@core/discovery';
import { normalizePrinterLink, setAddonLinks, type PrinterLink } from '@core/printerLink';
import type { SliceResult } from '@core/slicing';
import { Jobs } from '../jobs/Jobs';
import { localKernel } from '../kernel/Kernel';
import { unzip } from '../package/archive';
import { PrinterService } from '../printer/PrinterService';
import { STAND_IN_CERT, STAND_IN_KEY } from '../printer/standInCert';
import { WorkshopService } from '../workshop/WorkshopService';
import type { PrinterLinkDriver } from './host';

/** What the tests use of the add-on's module, which is plain JavaScript loaded by its path — as the studio loads it. */
type Open = (host: string, port: number, like?: Socket) => Socket;
interface BambuLab {
  ftpStore(job: { host: string; port: number; user: string; password: string; path: string; data: Uint8Array; signal?: AbortSignal; dataWaitMs?: number }, open?: Open): Promise<void>;
  mqttPublish(job: { host: string; port: number; user: string; password: string; topic: string; payload: string; signal?: AbortSignal }, open?: Open): Promise<void>;
  plain: Open;
  found(notice: string): FoundPrinter | undefined;
  trayOf(link: PrinterLink, material?: string): number | undefined;
  createDriver(wiring?: { ftp?: number; mqtt?: number; open?: Open }): PrinterLinkDriver;
}
const ADDON = join(process.cwd(), 'addons', 'bambu-lab');
const { ftpStore, mqttPublish, plain, found, trayOf, createDriver } = (await import(/* @vite-ignore */ pathToFileURL(join(ADDON, 'index.mjs')).href)) as BambuLab;
const MANIFEST = addonManifest(JSON.parse(readFileSync(join(ADDON, 'addon.json'), 'utf8')));

/**
 * The Bambu Lab add-on (addons/bambu-lab): its two wire clients against stand-ins on this computer that speak FTP
 * and MQTT as the standards say — over plain sockets, where the conversation is checked, and over TLS with a
 * certificate of their own, where the data connection has to resume the session of the sign-in, as a printer's
 * FTP server insists —, the notice a printer sends of itself, and a sliced file handed over through the studio's
 * own printer service with the add-on's driver. No real printer.
 */

/** Makes a server of either kind: plain, or over TLS. */
type Make = (onSocket: (socket: Socket) => void) => Server;
const overNet: Make = (onSocket) => createServer(onSocket);

const stored: { path: string; data: Buffer }[] = [];
const published: { user: string; password: string; topic: string; payload: string }[] = [];
/** Every command the FTP stand-ins were given, in order. */
const heard: string[] = [];
/** While set, a protected data connection cannot be reached: what a printer whose one hangs looks like. */
let protectedHangs = false;
const port = (server: Server) => (server.address() as AddressInfo).port;
const files = (from = 0) => stored.slice(from).map((f) => ({ path: f.path, data: f.data.toString() }));
const listening = (...servers: Server[]) => Promise.all(servers.map((server) => new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))));

/** An FTP server as a printer's: it takes one file over a data connection it opens when asked — if `welcome` lets that connection in. */
const ftpStandIn = (make: Make, welcome: (data: Socket) => boolean = () => true): Server =>
  make((control) => {
    let path = '';
    let taking = false;
    let protection = '';
    let data: Server | undefined;
    control.write('220-A printer\r\n220 ready\r\n');
    control.on('data', (chunk) => {
      for (const line of chunk.toString().split('\r\n').filter(Boolean)) {
        const [verb, arg = ''] = [line.slice(0, line.indexOf(' ') < 0 ? line.length : line.indexOf(' ')), line.slice(line.indexOf(' ') + 1)];
        heard.push(verb === 'PASS' ? 'PASS' : line);
        if (verb === 'USER') control.write('331 password\r\n');
        else if (verb === 'PASS') control.write(arg === 'right' ? '230 in\r\n' : '530 Login incorrect\r\n');
        else if (verb === 'PROT') {
          protection = arg;
          control.write('200 ok\r\n');
        } else if (verb === 'PBSZ' || verb === 'TYPE') control.write('200 ok\r\n');
        else if (verb === 'PASV') {
          data = make((socket) => {
            if (!welcome(socket)) {
              control.write('522 SSL connection failed: session reuse required\r\n');
              socket.destroy();
              data?.close();
              return;
            }
            const parts: Buffer[] = [];
            socket.on('error', () => undefined);
            socket.on('data', (d: Buffer) => parts.push(d)).on('end', () => {
              // Only a file it agreed to take is kept.
              if (taking) {
                stored.push({ path, data: Buffer.concat(parts) });
                control.write('226 stored\r\n');
              }
              data?.close();
            });
          }).listen(0, '127.0.0.1', () => {
            const at = port(data!);
            // A protected data connection that hangs: the port it names is one nobody answers on.
            if (protectedHangs && protection === 'P') data!.close();
            control.write(`227 Entering Passive Mode (10,0,0,9,${at >> 8},${at & 255})\r\n`);
          });
        } else if (verb === 'STOR') {
          path = arg;
          taking = !arg.includes('refused');
          control.write(taking ? '150 send it\r\n' : '553 Could not create file\r\n');
        } else if (verb === 'QUIT') control.end('221 bye\r\n');
      }
    });
    control.on('error', () => undefined);
  });

/** An MQTT broker as a printer's: it lets in who knows the code, and keeps what is published. */
const mqttStandIn = (make: Make): Server =>
  make((socket) => {
    let buffer = Buffer.alloc(0);
    let who = { user: '', password: '' };
    const text = (at: number): [string, number] => [buffer.subarray(at + 2, at + 2 + buffer.readUInt16BE(at)).toString(), at + 2 + buffer.readUInt16BE(at)];
    socket.on('data', (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 2) {
        const kind = buffer[0] >> 4;
        // The length of the rest: seven bits to a byte, the eighth says another byte follows.
        let length = 0, head = 1;
        for (let shift = 0; ; shift += 7) {
          if (head >= buffer.length) return;
          const byte = buffer[head++];
          length += (byte & 127) << shift;
          if (!(byte & 128)) break;
        }
        if (buffer.length < head + length) return;
        if (kind === 1) {
          let at = head + 10; // the protocol's name, level, flags and keep-alive
          let user: string, password: string;
          [, at] = text(at);
          [user, at] = text(at);
          [password, at] = text(at);
          who = { user, password };
          socket.write(Buffer.from([0x20, 2, 0, password === 'right' ? 0 : 5]));
        } else if (kind === 3) {
          const [topic, at] = text(head);
          published.push({ ...who, topic, payload: buffer.subarray(at, head + length).toString() });
        }
        buffer = buffer.subarray(head + length);
      }
    });
    socket.on('error', () => undefined);
  });

let ftp: Server;
let mqtt: Server;
beforeAll(async () => {
  ftp = ftpStandIn(overNet);
  mqtt = mqttStandIn(overNet);
  await listening(ftp, mqtt);
});
afterAll(() => {
  ftp.close();
  mqtt.close();
});

describe('a file put onto a printer by FTP', () => {
  it('signs in, stores the file over the data connection it is given, and waits for the printer to say it has it', async () => {
    const data = new TextEncoder().encode('G28\nG1 X10\n');
    await ftpStore({ host: '127.0.0.1', port: port(ftp), user: 'bblp', password: 'right', path: '/tibia.gcode', data }, plain);
    // The data connection goes to the address the printer was reached by, whatever address it names.
    expect(files()).toEqual([{ path: '/tibia.gcode', data: 'G28\nG1 X10\n' }]);
    // The data connection is asked to be protected, and the file is binary.
    expect(heard.slice(0, 7)).toEqual(['USER bblp', 'PASS', 'PBSZ 0', 'PROT P', 'TYPE I', 'PASV', 'STOR /tibia.gcode']);
  });

  it('says so when the access code is not taken, when the printer does not take the file, and when nobody answers', async () => {
    await expect(ftpStore({ host: '127.0.0.1', port: port(ftp), user: 'bblp', password: 'wrong', path: '/x.gcode', data: new Uint8Array(1) }, plain)).rejects.toThrow(/did not accept the access code: 530 Login incorrect/);
    // What the printer says of the file is heard before anything is made of its data connection.
    await expect(ftpStore({ host: '127.0.0.1', port: port(ftp), user: 'bblp', password: 'right', path: '/refused.gcode', data: new Uint8Array(1) }, plain)).rejects.toThrow(/did not take the file: 553 Could not create file/);
    await expect(ftpStore({ host: '127.0.0.1', port: 9, user: 'bblp', password: 'right', path: '/x.gcode', data: new Uint8Array(1) }, plain)).rejects.toThrow();
    expect(stored).toHaveLength(1);
  });

  it('tries a plain data connection once when the protected one hangs, signing in again', async () => {
    const before = { stored: stored.length, heard: heard.length };
    protectedHangs = true;
    try {
      await ftpStore({ host: '127.0.0.1', port: port(ftp), user: 'bblp', password: 'right', path: '/foot.gcode', data: new TextEncoder().encode('G28\n'), dataWaitMs: 400 }, plain);
    } finally {
      protectedHangs = false;
    }
    expect(files(before.stored)).toEqual([{ path: '/foot.gcode', data: 'G28\n' }]);
    const said = heard.slice(before.heard);
    expect(said.filter((line) => line.startsWith('PROT'))).toEqual(['PROT P', 'PROT C']);
    expect(said.filter((line) => line.startsWith('USER'))).toHaveLength(2);
  });
});

describe('a message published to a printer\'s broker', () => {
  it('connects with the name and the code, and publishes once it is let in', async () => {
    await mqttPublish({ host: '127.0.0.1', port: port(mqtt), user: 'bblp', password: 'right', topic: 'device/01S00C123456789/request', payload: '{"print":{"command":"project_file"}}' }, plain);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(published).toEqual([{ user: 'bblp', password: 'right', topic: 'device/01S00C123456789/request', payload: '{"print":{"command":"project_file"}}' }]);
  });

  it('publishes nothing when the code is refused', async () => {
    await expect(mqttPublish({ host: '127.0.0.1', port: port(mqtt), user: 'bblp', password: 'wrong', topic: 't', payload: 'p' }, plain)).rejects.toThrow(/did not accept the access code/);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(published).toHaveLength(1);
  });
});

describe('over TLS, as a printer speaks', () => {
  // One set of ticket keys for the control and the data servers, as one FTP server has: a session of the first resumes on the second.
  const ticketKeys = randomBytes(48);
  const overTls: Make = (onSocket) => createTlsServer({ key: STAND_IN_KEY, cert: STAND_IN_CERT, ticketKeys }, onSocket);
  const resumed: boolean[] = [];
  let secureFtp: Server;
  let secureMqtt: Server;
  beforeAll(async () => {
    // As a printer's FTP server: a data connection that does not resume the session of the sign-in is turned away.
    secureFtp = ftpStandIn(overTls, (data) => {
      const reused = (data as TLSSocket).isSessionReused();
      resumed.push(reused);
      return reused;
    });
    secureMqtt = mqttStandIn(overTls);
    await listening(secureFtp, secureMqtt);
  });
  afterAll(() => {
    secureFtp.close();
    secureMqtt.close();
  });

  it('puts a file there over implicit TLS with a certificate nobody signed, its data connection resuming the session of the sign-in', async () => {
    const before = stored.length;
    await ftpStore({ host: '127.0.0.1', port: port(secureFtp), user: 'bblp', password: 'right', path: '/tls.gcode', data: new TextEncoder().encode('G28\nG1 Z5\n') });
    expect(files(before)).toEqual([{ path: '/tls.gcode', data: 'G28\nG1 Z5\n' }]);
    expect(resumed).toEqual([true]);
  });

  it('publishes to a broker over TLS', async () => {
    const before = published.length;
    await mqttPublish({ host: '127.0.0.1', port: port(secureMqtt), user: 'bblp', password: 'right', topic: 'device/01P00A123456789/request', payload: '{"print":{}}' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(published.slice(before)).toEqual([{ user: 'bblp', password: 'right', topic: 'device/01P00A123456789/request', payload: '{"print":{}}' }]);
  });
});

describe('a Bambu Lab printer found on the network', () => {
  it('reads the notice it sends of itself: its name, its address and its serial number, which its link takes', () => {
    const notice = ['NOTIFY * HTTP/1.1', 'HOST: 239.255.255.250:1900', 'Server: UPnP/1.0', 'Location: 192.168.1.60', 'NT: urn:bambulab-com:device:3dprinter:1', 'USN: 01S00C123456789', 'Cache-Control: max-age=1800', 'DevModel.bambu.com: C12', 'DevName.bambu.com: Workshop P1S', 'DevConnect.bambu.com: lan', 'DevBind.bambu.com: free', ''].join('\r\n');
    expect(found(notice)).toEqual({ kind: 'bambu', name: 'Workshop P1S', address: '192.168.1.60', fields: { serial: '01S00C123456789' }, says: 'model=P1S, mode=lan' });
    // The X1 Carbon names itself in words.
    expect(found(notice.replace('DevModel.bambu.com: C12', 'DevModel.bambu.com: 3DPrinter-X1-Carbon').replace('DevConnect.bambu.com: lan', 'DevConnect.bambu.com: cloud'))).toMatchObject({ says: 'model=X1 Carbon, mode=cloud' });
    // A model whose code is not known is said by its code; a notice of anything else is nobody's.
    expect(found(notice.replace('DevModel.bambu.com: C12', 'DevModel.bambu.com: Z9').replace('DevName.bambu.com: Workshop P1S', 'DevName.bambu.com:'))).toMatchObject({ name: 'Z9', says: 'model=Z9, mode=lan' });
    expect(found('NOTIFY * HTTP/1.1\r\nNT: upnp:rootdevice\r\nLocation: http://192.168.1.1:80/x.xml\r\nUSN: uuid:1\r\n')).toBeUndefined();
    expect(found('NOTIFY * HTTP/1.1\r\nNT: urn:bambulab-com:device:3dprinter:1\r\n')).toBeUndefined();
  });
});

describe('a sliced file handed to a Bambu Lab printer', () => {
  it('puts the G-code onto its card as it is; to start a print, wraps it as the plate of a project file and tells its broker — by its serial number', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'robot-studio-bambu-'));
    // The kind of link the add-on declares is in effect, as it is once the add-on is installed.
    setAddonLinks(MANIFEST.provides.printerLinks ?? []);
    try {
      const gcode = join(dir, 'foot.gcode');
      writeFileSync(gcode, 'G28\n');
      const slice: SliceResult = { moduleId: 'hexapod.foot', machine: 'p1s', printer: 'P', print: 'Q', filament: 'F', path: gcode, at: 'now', key: 'k', options: [], warnings: [], material: 'PETG' };
      const workshop = new WorkshopService(dir, localKernel, join(dir, 'exports'));
      workshop.setMachine({ id: 'p1s', name: 'P1S', kind: 'printer', size: [256, 256, 256], link: { kind: 'bambu', address: '127.0.0.1' } });
      const driver = createDriver({ ftp: port(ftp), mqtt: port(mqtt), open: plain });
      const printers = new PrinterService(workshop, () => slice, new Jobs(), dir, (kind) => (kind === 'bambu' ? driver : undefined));
      await expect(printers.send('hexapod.foot')).rejects.toThrow(/asks for an access code, and none is kept for P1S/);
      printers.setKey('p1s', 'right');
      const before = { stored: stored.length, published: published.length };
      // Without a start the G-code goes as it is, to be started at the printer's screen: nothing is said to its broker.
      const put = await printers.send('hexapod.foot');
      expect(put).toMatchObject({ file: 'foot.gcode', started: false });
      expect(put.note).toBeUndefined();
      expect(files(before.stored)).toEqual([{ path: '/foot.gcode', data: 'G28\n' }]);
      // Without its serial number a print cannot be started.
      await expect(printers.send('hexapod.foot', { start: true })).rejects.toThrow(/its serial number is needed/);
      workshop.setMachine({ id: 'p1s', link: { kind: 'bambu', address: '127.0.0.1', fields: { serial: '01P00A123456789' } } });
      const started = await printers.send('hexapod.foot', { start: true });
      // It was told to print; whether it does, its broker does not say — and the person is told so, and where the filament comes from.
      expect(started).toMatchObject({ file: 'foot.gcode.3mf', started: true });
      expect(started.note).toMatch(/was told to print it.*Developer Mode.*It is fed from the spool holder\./);
      // What went onto its card is a project file: the G-code as its first plate.
      const project = stored[stored.length - 1];
      expect(project.path).toBe('/foot.gcode.3mf');
      expect(Object.entries(unzip(project.data)).map(([name, data]) => [name, data.toString()])).toEqual([['Metadata/plate_1.gcode', 'G28\n']]);
      await new Promise((resolve) => setTimeout(resolve, 50));
      const sent = published.slice(before.published);
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ user: 'bblp', topic: 'device/01P00A123456789/request' });
      expect(JSON.parse(sent[0].payload).print).toMatchObject({ command: 'project_file', param: 'Metadata/plate_1.gcode', file: 'foot.gcode.3mf', url: 'ftp:///foot.gcode.3mf', subtask_name: 'foot', use_ams: false, ams_mapping: [0] });
      // A code the printer does not take is said as that.
      printers.setKey('p1s', 'wrong');
      await expect(printers.send('hexapod.foot')).rejects.toThrow(/P1S did not take the file at 127\.0\.0\.1: It did not accept the access code/);
    } finally {
      setAddonLinks([]);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('feeds the print from the slot of the AMS that holds the part\'s material, and says where the filament comes from', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'robot-studio-bambu-'));
    setAddonLinks(MANIFEST.provides.printerLinks ?? []);
    try {
      const gcode = join(dir, 'foot.gcode');
      writeFileSync(gcode, 'G28\n');
      const slice: SliceResult = { moduleId: 'hexapod.foot', machine: 'p1s', printer: 'P', print: 'Q', filament: 'F', path: gcode, at: 'now', key: 'k', options: [], warnings: [], material: 'PETG', core: 'orcaslicer' };
      const workshop = new WorkshopService(dir, localKernel, join(dir, 'exports'));
      // Slot 1 holds PLA, slot 2 is empty, slot 3 holds PETG: entered as the person reads them off the AMS.
      const link = workshop.setMachine({ id: 'p1s', name: 'P1S', kind: 'printer', size: [256, 256, 256], link: { kind: 'bambu', address: '127.0.0.1', fields: { serial: '01P00A123456789', ams: ['PLA', '', 'petg', ''] } } }).link!;
      expect(link.fields).toEqual({ serial: '01P00A123456789', ams: ['PLA', '', 'petg'] });
      expect(trayOf(link, 'PETG')).toBe(2);
      expect(trayOf(link, 'TPU')).toBeUndefined();
      const driver = createDriver({ ftp: port(ftp), mqtt: port(mqtt), open: plain });
      const printers = new PrinterService(workshop, () => slice, new Jobs(), dir, (kind) => (kind === 'bambu' ? driver : undefined));
      printers.setKey('p1s', 'right');
      // What an agent's send is asked with: where the print takes its filament.
      expect(printers.describe('hexapod.foot', { start: true })).toMatchObject({ label: 'Bambu Lab (LAN)', says: 'It is fed from slot 3 of its AMS (petg).' });
      expect(printers.describe('hexapod.foot').says).toBeUndefined();
      const before = published.length;
      const started = await printers.send('hexapod.foot', { start: true });
      expect(started.note).toMatch(/It is fed from slot 3 of its AMS \(petg\)\.$/);
      await new Promise((resolve) => setTimeout(resolve, 50));
      // The file's one filament is mapped to the third tray, counted from 0 as the printer counts.
      expect(JSON.parse(published[before].payload).print).toMatchObject({ use_ams: true, ams_mapping: [2] });
      // A material that is in no slot is printed from the spool holder, and the person is told why.
      slice.material = 'TPU';
      expect(printers.describe('hexapod.foot', { start: true }).says).toBe('It is fed from the spool holder: TPU is in no slot of its AMS as the slots are entered.');
      // A generic profile's G-code does not ask the AMS for filament: said, not hidden.
      slice.material = 'PLA';
      slice.generic = true;
      expect(printers.describe('hexapod.foot', { start: true }).says).toMatch(/fed from slot 1 of its AMS \(PLA\)\. This file was sliced with a generic profile, whose G-code does not ask the AMS/);
    } finally {
      setAddonLinks([]);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('holds its link to what its manifest declares: a bare host of the local network, a serial number, the slots of its AMS', () => {
    setAddonLinks(MANIFEST.provides.printerLinks ?? []);
    try {
      expect(normalizePrinterLink({ kind: 'bambu', address: 'http://192.168.1.60:80/x', fields: { serial: ' 01S00C123456789 ' } })).toEqual({ kind: 'bambu', address: '192.168.1.60', fields: { serial: '01S00C123456789' } });
      expect(() => normalizePrinterLink({ kind: 'bambu', address: '192.168.1.60', fields: { serial: 'no!' } })).toThrow(/link\.fields\.serial is not a serial number/);
      expect(() => normalizePrinterLink({ kind: 'bambu', address: '192.168.1.60', fields: { ams: Array(17).fill('PLA') } })).toThrow(/link\.fields\.ams is a list of at most 16/);
      expect(() => normalizePrinterLink({ kind: 'bambu', address: '192.168.1.60', fields: { cloud: 'yes' } })).toThrow(/link\.fields\.cloud is not something a Bambu Lab \(LAN\) link holds: it holds serial, ams/);
      expect(() => normalizePrinterLink({ kind: 'bambu', address: 'printer.example.com' })).toThrow(/not an address of the local network/);
    } finally {
      setAddonLinks([]);
    }
  });
});
