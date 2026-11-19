import { randomBytes } from 'node:crypto';
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer as createTlsServer, type TLSSocket } from 'node:tls';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SliceResult } from '@core/slicing';
import { Jobs } from '../jobs/Jobs';
import { localKernel } from '../kernel/Kernel';
import { unzip } from '../package/archive';
import { WorkshopService } from '../workshop/WorkshopService';
import { PrinterService } from './PrinterService';
import { STAND_IN_CERT, STAND_IN_KEY } from './standInCert';
import { ftpStore, mqttPublish, plain } from './wire';

/**
 * The two wire clients against stand-ins on this computer that speak FTP and MQTT as the standards say: over
 * plain sockets, where the conversation is checked, and over TLS with a certificate of their own, where the
 * data connection has to resume the session of the sign-in, as a printer's FTP server insists. No real printer.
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

describe('a sliced file handed to a Bambu Lab printer', () => {
  it('puts the G-code onto its card as it is; to start a print, wraps it as the plate of a project file and tells its broker — by its serial number', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'robot-studio-bambu-'));
    try {
      const gcode = join(dir, 'foot.gcode');
      writeFileSync(gcode, 'G28\n');
      const slice: SliceResult = { moduleId: 'hexapod.foot', machine: 'p1s', printer: 'P', print: 'Q', filament: 'F', path: gcode, at: 'now', key: 'k', options: [], warnings: [] };
      const workshop = new WorkshopService(dir, localKernel, join(dir, 'exports'));
      workshop.setMachine({ id: 'p1s', name: 'P1S', kind: 'printer', size: [256, 256, 256], link: { kind: 'bambu', address: '127.0.0.1' } });
      const printers = new PrinterService(workshop, () => slice, new Jobs(), dir);
      printers.bambu = { ftp: port(ftp), mqtt: port(mqtt), open: plain };
      await expect(printers.send('hexapod.foot')).rejects.toThrow(/asks for an API key|access code/);
      printers.setKey('p1s', 'right');
      const before = { stored: stored.length, published: published.length };
      // Without a start the G-code goes as it is, to be started at the printer's screen: nothing is said to its broker.
      const put = await printers.send('hexapod.foot');
      expect(put).toMatchObject({ file: 'foot.gcode', started: false });
      expect(put.note).toBeUndefined();
      expect(files(before.stored)).toEqual([{ path: '/foot.gcode', data: 'G28\n' }]);
      // Without its serial number a print cannot be started.
      await expect(printers.send('hexapod.foot', { start: true })).rejects.toThrow(/its serial number is needed/);
      workshop.setMachine({ id: 'p1s', link: { kind: 'bambu', address: '127.0.0.1', serial: '01P00A123456789' } });
      const started = await printers.send('hexapod.foot', { start: true });
      // It was told to print; whether it does, its broker does not say — and the person is told so.
      expect(started).toMatchObject({ file: 'foot.gcode.3mf', started: true });
      expect(started.note).toMatch(/was told to print it.*Developer Mode/);
      // What went onto its card is a project file: the G-code as its first plate.
      const project = stored[stored.length - 1];
      expect(project.path).toBe('/foot.gcode.3mf');
      expect(Object.entries(unzip(project.data)).map(([name, data]) => [name, data.toString()])).toEqual([['Metadata/plate_1.gcode', 'G28\n']]);
      await new Promise((resolve) => setTimeout(resolve, 50));
      const sent = published.slice(before.published);
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ user: 'bblp', topic: 'device/01P00A123456789/request' });
      expect(JSON.parse(sent[0].payload).print).toMatchObject({ command: 'project_file', param: 'Metadata/plate_1.gcode', file: 'foot.gcode.3mf', url: 'ftp:///foot.gcode.3mf', subtask_name: 'foot', use_ams: false });
      // A code the printer does not take is said as that.
      printers.setKey('p1s', 'wrong');
      await expect(printers.send('hexapod.foot')).rejects.toThrow(/P1S did not take the file at 127\.0\.0\.1: It did not accept the access code/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
