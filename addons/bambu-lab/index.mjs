// Bambu Lab printers on the local network: an add-on of Robot Studio (host contract 1).
//
// A Bambu Lab printer has no web interface. A file is put onto its card by FTP over TLS, a print is started by one
// message to its own MQTT broker, and it announces itself by SSDP notices. Its maker publishes no specification:
// all of it is what open programs for these printers do (OpenBambuAPI, bambulabs_api, ha-bambulab, bambuddy), and
// it was tried here against stand-ins only — never against a printer.
//
// Plain JavaScript on Node's own modules: an add-on is loaded as it is installed, with nothing to build.

import { createSocket } from 'node:dgram';
import { connect as netConnect } from 'node:net';
import { networkInterfaces } from 'node:os';
import { connect as tlsConnect } from 'node:tls';
import { crc32, deflateRawSync } from 'node:zlib';

// ───────────── connections ─────────────

/**
 * Opens a connection; `like` is one already open to the same peer, whose TLS session the new one resumes.
 * @typedef {(host: string, port: number, like?: import('node:net').Socket) => import('node:net').Socket} Open
 */

/**
 * TLS without checking the certificate: a printer signs its own, and it is on the local network. A second
 * connection resumes the session of the first — the printer's FTP server refuses a data connection that does not.
 * No newer than TLS 1.2: the P2S and H2C take nothing newer on a resumed data connection, and every model speaks 1.2.
 * @type {Open}
 */
export const overTls = (host, port, like) => tlsConnect({ host, port, rejectUnauthorized: false, maxVersion: 'TLSv1.2', ...(like && 'getSession' in like ? { session: like.getSession() } : {}) });
/** @type {Open} */
export const plain = (host, port) => netConnect({ host, port });

const opened = (socket, signal, waitMs = 30_000) =>
  new Promise((resolve, reject) => {
    const stop = () => socket.destroy(new Error('stopped'));
    if (signal?.aborted) stop();
    signal?.addEventListener('abort', stop, { once: true });
    socket.once('error', reject);
    // An error after it is open is found by whoever reads or writes next: it must not go unheard.
    socket.on('error', () => undefined);
    socket.once('secureConnect', resolve);
    socket.once('connect', () => {
      // A TLS socket is ready at its handshake, a plain one when it connects.
      if (!('encrypted' in socket)) resolve();
    });
    socket.setTimeout(waitMs, () => socket.destroy(new Error('the printer stopped answering')));
  });

// ───────────── a file stored by FTP ─────────────

/** The data connection did not open, or stood still. */
class DataStalled extends Error {}

/**
 * Puts one file onto an FTP server: signs in, asks for a passive data connection, stores the file, and waits for
 * the server to say it has it. The protected data connection of the A1 and A1 mini hangs: when it does, the file
 * is tried once more over a plain data connection — the sign-in, with the access code, stays protected.
 * @param {{ host: string, port: number, user: string, password: string, path: string, data: Uint8Array, signal?: AbortSignal, dataWaitMs?: number }} job
 * @param {Open} [open]
 */
export async function ftpStore(job, open = overTls) {
  try {
    await store(job, open, false);
  } catch (error) {
    if (!(error instanceof DataStalled) || job.signal?.aborted) throw error;
    await store(job, open, true);
  }
}

async function store(job, open, clear) {
  let data;
  const control = open(job.host, job.port);
  await opened(control, job.signal);
  let pending = '';
  const waiting = [];
  const replies = [];
  let failed;
  const fail = (error) => {
    failed = error;
    for (const next of waiting.splice(0)) next({ code: 0, text: error.message });
  };
  control.on('data', (chunk) => {
    pending += chunk.toString('utf8');
    for (;;) {
      const end = pending.indexOf('\n');
      if (end < 0) break;
      const line = pending.slice(0, end).replace(/\r$/, '');
      pending = pending.slice(end + 1);
      // A reply ends with the line "123 text"; "123-text" lines before it belong to it.
      const last = /^(\d{3}) (.*)$/.exec(line);
      if (!last) continue;
      const reply = { code: Number(last[1]), text: last[2] };
      const next = waiting.shift();
      if (next) next(reply);
      else replies.push(reply);
    }
  });
  control.on('error', fail);
  control.on('close', () => fail(new Error('the printer closed the connection')));
  const reply = () => {
    const ready = replies.shift();
    if (ready) return Promise.resolve(ready);
    if (failed) return Promise.resolve({ code: 0, text: failed.message });
    return new Promise((resolve) => waiting.push(resolve));
  };
  const expect = async (what, ...codes) => {
    const got = await reply();
    if (!codes.includes(got.code)) throw new Error(`${what}: ${got.code ? `${got.code} ${got.text}` : got.text}`);
    return got;
  };
  const say = (line) => control.write(`${line}\r\n`);

  try {
    await expect('It did not greet', 220);
    say(`USER ${job.user}`);
    const user = await expect('It did not take the user name', 230, 331);
    if (user.code === 331) {
      say(`PASS ${job.password}`);
      await expect('It did not accept the access code', 230);
    }
    // Over TLS the data connection is protected too; a plain server answers these with an error, which is fine.
    say('PBSZ 0');
    await reply();
    say(clear ? 'PROT C' : 'PROT P');
    await reply();
    say('TYPE I');
    await expect('It did not take a binary transfer', 200);
    say('PASV');
    const passive = await expect('It gave no data connection', 227);
    const numbers = /(\d+),(\d+),(\d+),(\d+),(\d+),(\d+)/.exec(passive.text);
    if (!numbers) throw new Error(`It gave no data connection: ${passive.text}`);
    // The port it names, at the address it was reached by: the address it names may be one of another network.
    const port = Number(numbers[5]) * 256 + Number(numbers[6]);
    const link = (data = clear ? plain(job.host, port) : open(job.host, port, control));
    const ready = opened(link, job.signal, job.dataWaitMs ?? 15_000);
    // Heard below, after the printer has said whether it takes the file at all.
    ready.catch(() => undefined);
    say(`STOR ${job.path}`);
    await expect('It did not take the file', 125, 150);
    try {
      // The printer protects the data connection once it has agreed to the file: only now can it be ready.
      await ready;
      await new Promise((resolve, reject) => {
        link.once('error', reject);
        // Ending it says so to the other side properly: a printer waits for that before it says it has the file.
        link.end(Buffer.from(job.data), () => resolve());
      });
    } catch (error) {
      throw job.signal?.aborted ? error : new DataStalled(`Its data connection hung: ${error.message}`);
    }
    // A printer may take half a minute and more to say it has the file.
    control.setTimeout(150_000);
    await expect('The file did not arrive whole', 226, 250);
    say('QUIT');
  } finally {
    data?.destroy();
    control.destroy();
  }
}

// ───────────── a message published by MQTT ─────────────

const utf8 = (text) => {
  const bytes = [...Buffer.from(text, 'utf8')];
  return [bytes.length >> 8, bytes.length & 255, ...bytes];
};
/** The length of what follows, as MQTT writes it: seven bits to a byte, the eighth says another byte follows. */
const remaining = (length) => {
  const out = [];
  do {
    const byte = length % 128;
    length = Math.floor(length / 128);
    out.push(length > 0 ? byte | 0x80 : byte);
  } while (length > 0);
  return out;
};

/**
 * Publishes one message (MQTT 3.1.1, at most once): connects with a name and a password, waits to be let in, publishes, and leaves.
 * @param {{ host: string, port: number, user: string, password: string, topic: string, payload: string, signal?: AbortSignal }} job
 * @param {Open} [open]
 */
export async function mqttPublish(job, open = overTls) {
  const socket = open(job.host, job.port);
  await opened(socket, job.signal);
  try {
    const letIn = new Promise((resolve, reject) => {
      socket.once('data', (chunk) => (chunk[0] === 0x20 && chunk.length >= 4 ? resolve(chunk[3]) : reject(new Error('It did not answer as an MQTT broker.'))));
      socket.once('error', reject);
      socket.once('close', () => reject(new Error('the printer closed the connection')));
    });
    // CONNECT: protocol "MQTT" level 4, a clean session with user name and password, keep-alive 60 s.
    const connect = [...utf8('MQTT'), 4, 0xc2, 0, 60, ...utf8(`robot-studio-${Date.now().toString(36)}`), ...utf8(job.user), ...utf8(job.password)];
    socket.write(Buffer.from([0x10, ...remaining(connect.length), ...connect]));
    const code = await letIn;
    if (code !== 0) throw new Error(code === 4 || code === 5 ? 'It did not accept the access code.' : `Its broker refused the connection (${code}).`);
    const publish = [...utf8(job.topic), ...Buffer.from(job.payload, 'utf8')];
    await new Promise((resolve, reject) => socket.write(Buffer.from([0x30, ...remaining(publish.length), ...publish, 0xe0, 0]), (error) => (error ? reject(error) : resolve())));
  } finally {
    socket.end();
  }
}

// ───────────── a project file ─────────────

/**
 * A zip of a few files, deflated: what a 3MF is.
 * @param {Record<string, Uint8Array>} files
 */
export function zip(files) {
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [name, bytes] of Object.entries(files)) {
    const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const packed = deflateRawSync(data);
    const file = Buffer.from(name, 'utf8');
    // version 2.0, UTF-8 names, deflate, no timestamp (1980-01-01), crc, sizes, name length
    const meta = Buffer.alloc(26);
    meta.writeUInt16LE(20, 0);
    meta.writeUInt16LE(0x0800, 2);
    meta.writeUInt16LE(8, 4);
    meta.writeUInt16LE(0x21, 8);
    meta.writeUInt32LE(crc32(data), 10);
    meta.writeUInt32LE(packed.length, 14);
    meta.writeUInt32LE(data.length, 18);
    meta.writeUInt16LE(file.length, 22);
    const head = Buffer.alloc(4);
    head.writeUInt32LE(0x04034b50, 0);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    meta.copy(central, 6);
    central.writeUInt32LE(offset, 42);
    directory.push(central, file);
    parts.push(head, meta, file, packed);
    offset += 30 + file.length + packed.length;
  }
  const index = Buffer.concat(directory);
  const count = Object.keys(files).length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, index, end]);
}

/** Where the printer looks for the G-code of a project file: its first plate. */
const PLATE = 'Metadata/plate_1.gcode';

/**
 * The slot of the AMS a material is printed from, counted from 0 as the printer counts its trays (a second unit's
 * are 4 to 7); undefined when no slot is said to hold it.
 */
export function trayOf(link, material) {
  const wanted = String(material ?? '').trim().toLowerCase();
  const slots = Array.isArray(link?.fields?.ams) ? link.fields.ams : [];
  const at = wanted ? slots.findIndex((held) => String(held).trim().toLowerCase() === wanted) : -1;
  return at < 0 ? undefined : at;
}

/**
 * What the printer's broker is told so that it prints a project file on its card: the command as the open programs
 * that drive these printers send it. `ams_mapping` says, for each filament of the file, the tray it is fed from:
 * the file has one filament. The other switches are for the maker's own start G-code.
 */
export const printCommand = (file, tray) => ({
  print: {
    sequence_id: '0', command: 'project_file', param: PLATE,
    project_id: '0', profile_id: '0', task_id: '0', subtask_id: '0', subtask_name: file.replace(/(\.gcode)?\.3mf$/i, ''),
    file, url: `ftp:///${file}`, md5: '',
    timelapse: false, bed_type: 'auto', bed_leveling: true, flow_cali: false, vibration_cali: false, layer_inspect: false,
    use_ams: tray !== undefined, ams_mapping: [tray ?? 0],
  },
});

// ───────────── found on the network ─────────────

/**
 * The models these printers name themselves by on the network (DevModel), as Bambu Studio's own printer files
 * list them (resources/printers). The first seven were seen in notices; the rest are from those files alone.
 */
const MODELS = {
  '3DPrinter-X1-Carbon': 'X1 Carbon', '3DPrinter-X1': 'X1', C13: 'X1E', C11: 'P1P', C12: 'P1S', N1: 'A1 mini', N2S: 'A1',
  N7: 'P2S', O1D: 'H2D', O1E: 'H2D Pro', O1S: 'H2S', O1C: 'H2C', O1C2: 'H2C',
};

/**
 * A printer as it announces itself: an SSDP notice with its serial number (USN, bare), its address (Location,
 * bare) and the name it was given. Undefined for a notice of anything else.
 * @param {string} notice
 */
export function found(notice) {
  const said = new Map();
  for (const line of notice.split(/\r?\n/)) {
    const at = line.indexOf(':');
    if (at > 0) said.set(line.slice(0, at).trim().toLowerCase(), line.slice(at + 1).trim());
  }
  if (!/bambulab/i.test(`${said.get('nt') ?? ''} ${said.get('st') ?? ''}`)) return undefined;
  const address = said.get('location')?.replace(/^https?:\/\//, '').replace(/[:/].*$/, '');
  const serial = said.get('usn');
  if (!address || !serial) return undefined;
  const code = said.get('devmodel.bambu.com');
  const model = code ? (MODELS[code] ?? code) : undefined;
  // "lan" or "cloud": only a printer in LAN mode can be told to print from here.
  const mode = said.get('devconnect.bambu.com');
  const says = [model ? `model=${model}` : '', mode ? `mode=${mode}` : ''].filter(Boolean).join(', ');
  return { kind: 'bambu', name: said.get('devname.bambu.com') || model || 'Bambu Lab printer', address, fields: { serial }, ...(says ? { says } : {}) };
}

/** Where the printers announce themselves: a notice about every five seconds, in turn to these two ports. */
const SSDP_GROUP = '239.255.255.250';
const NOTICE_PORTS = [2021, 1990];

/**
 * Listens for the notices the printers of the local network send of themselves, long enough for one to come by
 * on either port. Nothing is sent. Never rejects: a port somebody else holds (the maker's own program) is left to them.
 * @param {number} [waitMs]
 */
export function find(waitMs = 8000) {
  return new Promise((resolve) => {
    const notices = new Map();
    const own = Object.values(networkInterfaces()).flatMap((list) => (list ?? []).filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address));
    const sockets = [];
    for (const port of NOTICE_PORTS) {
      const listening = createSocket({ type: 'udp4', reuseAddr: true });
      sockets.push(listening);
      listening.on('message', (msg) => {
        const printer = found(msg.toString('utf8'));
        if (printer) notices.set(printer.fields.serial, printer);
      });
      listening.on('error', () => undefined);
      listening.bind(port, () => {
        for (const address of own) {
          try {
            listening.addMembership(SSDP_GROUP, address);
          } catch {
            /* not a network that carries multicast */
          }
        }
      });
    }
    setTimeout(() => {
      for (const socket of sockets) {
        try {
          socket.close();
        } catch {
          /* closed already */
        }
      }
      resolve([...notices.values()]);
    }, waitMs).unref?.();
  });
}

// ───────────── the link ─────────────

/**
 * Where a print started from here takes its filament, in a sentence: the first slot of the AMS said to hold the
 * part's material, else the spool holder.
 */
function fedFrom(link, slice) {
  const tray = trayOf(link, slice?.material);
  const slots = Array.isArray(link?.fields?.ams) ? link.fields.ams.filter(Boolean) : [];
  if (tray === undefined) return slots.length ? `It is fed from the spool holder: ${slice?.material ?? 'the part\'s material'} is in no slot of its AMS as the slots are entered.` : 'It is fed from the spool holder.';
  // Feeding from the AMS is the doing of the maker's own start G-code, which a generic profile does not have.
  const generic = slice?.generic ? ' This file was sliced with a generic profile, whose G-code does not ask the AMS for filament: slice it with the printer\'s own profiles (OrcaSlicer has them), or load the spool yourself.' : '';
  return `It is fed from slot ${tray + 1} of its AMS (${link.fields.ams[tray]}).${generic}`;
}

/**
 * The link "bambu" as Robot Studio drives it. `ftp`, `mqtt` and `open` are the printer's ports over TLS; the tests
 * give other ports and plain sockets.
 * @param {{ ftp?: number, mqtt?: number, open?: Open }} [wiring]
 */
export function createDriver({ ftp = 990, mqtt = 8883, open = overTls } = {}) {
  return {
    kind: 'bambu',
    find,
    says: (link, about) => (about.start ? fedFrom(link, about.slice) : undefined),
    async send(job) {
      const { link, printer, start } = job;
      const serial = typeof link.fields?.serial === 'string' ? link.fields.serial : '';
      if (start && !serial) throw new Error(`To start a print on ${printer} its serial number is needed: its broker goes by it. Give it in Build → Workshop → ${printer} (agents: set_machine link.fields.serial; find_printers reads it off the network).`);
      // What its broker starts is a project file: the G-code as the one plate of a 3MF. Without a start the G-code
      // goes as it is, and is started at the printer's screen. It signs in as "bblp" with the access code.
      const file = start ? `${job.name.replace(/\.gcode$/i, '')}.gcode.3mf` : job.name;
      const tray = trayOf(link, job.slice?.material);
      try {
        await ftpStore({ host: link.address, port: ftp, user: 'bblp', password: job.key ?? '', path: `/${file}`, data: start ? zip({ [PLATE]: job.data }) : job.data, signal: job.signal }, open);
        if (start) await mqttPublish({ host: link.address, port: mqtt, user: 'bblp', password: job.key ?? '', topic: `device/${serial}/request`, payload: JSON.stringify(printCommand(file, tray)), signal: job.signal }, open);
      } catch (error) {
        if (job.signal?.aborted) throw error;
        throw new Error(`${printer} did not take the file at ${link.address}: ${error.message}. Is it on, on this network, and is the access code the one its screen shows?`);
      }
      // Its broker does not say whether it obeyed: newer firmware drops the command unless Developer Mode is on.
      return { file, ...(start ? { note: `${printer} was told to print it, and does not answer whether it does. With newer firmware it obeys only in LAN Only Mode with Developer Mode switched on at its screen; otherwise the file is on its card, to be started there. ${fedFrom(link, job.slice)}` } : {}) };
    },
  };
}

/** What Robot Studio calls once, when the add-on is loaded. */
export function activate(host) {
  host.printerLink(createDriver());
}
