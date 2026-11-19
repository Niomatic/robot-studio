/**
 * Finding the printers of the local network by themselves (brief 185): the multicast DNS question that asks who
 * offers a printer's web interface, and what the answers say. Pure: bytes out, bytes in. Asking is the server's
 * (src/server/printer/discover.ts). A printer that shows itself its maker's own way is found by its add-on.
 */

/**
 * The services a printer's web interface announces itself by, and the kind of link each is. PrusaLink's is what
 * Prusa's own firmware registers (Prusa-Firmware-Buddy, lib/WUI/mdns: "_prusalink" on TCP, port 80).
 */
export const PRINTER_SERVICES: Record<string, string> = {
  '_prusalink._tcp.local': 'prusalink',
  '_octoprint._tcp.local': 'octoprint',
  '_moonraker._tcp.local': 'moonraker',
};

export interface FoundPrinter {
  /** The kind of link it is reached by. */
  kind: string;
  /** As it names itself on the network. */
  name: string;
  /** Where it answers: what a printer's link takes. */
  address: string;
  /** What else it says of itself: a version, a model. */
  says?: string;
  /** What else its link takes, read off the network: a serial number. */
  fields?: Record<string, string | string[]>;
}

const PTR = 12, TXT = 16, A = 1, SRV = 33;

function encodeName(name: string): number[] {
  const out: number[] = [];
  for (const label of name.split('.').filter(Boolean)) {
    const bytes = [...new TextEncoder().encode(label)].slice(0, 63);
    out.push(bytes.length, ...bytes);
  }
  return [...out, 0];
}

/** One question to everybody on the network: who offers these services? Answers are asked for to this sender alone. */
export function mdnsQuery(services: string[] = Object.keys(PRINTER_SERVICES)): Uint8Array {
  const body = services.flatMap((service) => [...encodeName(service), 0, PTR, 0x80, 1]);
  return Uint8Array.from([0, 0, 0, 0, 0, services.length, 0, 0, 0, 0, 0, 0, ...body]);
}

interface Record_ {
  name: string;
  type: number;
  data: Uint8Array;
  at: number;
}

/** A name at an offset of a message, following the pointers DNS shortens names with. Returns it and where reading goes on. */
function readName(msg: Uint8Array, start: number): [string, number] {
  const labels: string[] = [];
  let at = start;
  let next = -1;
  for (let hops = 0; hops < 32 && at < msg.length; hops++) {
    const length = msg[at];
    if (length === 0) {
      at++;
      break;
    }
    if ((length & 0xc0) === 0xc0) {
      if (next < 0) next = at + 2;
      at = ((length & 0x3f) << 8) | msg[at + 1];
      continue;
    }
    labels.push(new TextDecoder().decode(msg.subarray(at + 1, at + 1 + length)));
    at += 1 + length;
  }
  return [labels.join('.'), next < 0 ? at : next];
}

/** The records of a DNS message; one that is cut short gives what could be read. */
function records(msg: Uint8Array): Record_[] {
  const out: Record_[] = [];
  if (msg.length < 12) return out;
  const u16 = (at: number) => (msg[at] << 8) | msg[at + 1];
  let at = 12;
  for (let q = 0; q < u16(4) && at < msg.length; q++) at = readName(msg, at)[1] + 4;
  const count = u16(6) + u16(8) + u16(10);
  for (let i = 0; i < count && at + 10 <= msg.length; i++) {
    const [name, after] = readName(msg, at);
    const length = u16(after + 8);
    const data = after + 10;
    if (data + length > msg.length) break;
    out.push({ name: name.toLowerCase(), type: u16(after), data: msg.subarray(data, data + length), at: data });
    at = data + length;
  }
  return out;
}

/**
 * The printers the answers name. An instance of a service ("Voron._moonraker._tcp.local") says where it is served
 * (its host and port) and the host says its address; what is missing in one answer may be in another.
 */
export function foundPrinters(messages: Uint8Array[]): FoundPrinter[] {
  const instances = new Map<string, string>();
  const served = new Map<string, { host: string; port: number }>();
  const addresses = new Map<string, string>();
  const said = new Map<string, string>();
  for (const msg of messages) {
    for (const r of records(msg)) {
      if (r.type === PTR && PRINTER_SERVICES[r.name]) instances.set(readName(msg, r.at)[0], PRINTER_SERVICES[r.name]);
      if (r.type === SRV && r.data.length > 6) served.set(r.name, { host: readName(msg, r.at + 6)[0].toLowerCase(), port: (r.data[4] << 8) | r.data[5] });
      if (r.type === A && r.data.length === 4) addresses.set(r.name, [...r.data].join('.'));
      if (r.type === TXT) {
        const parts: string[] = [];
        for (let at = 0; at < r.data.length; at += 1 + r.data[at]) parts.push(new TextDecoder().decode(r.data.subarray(at + 1, at + 1 + r.data[at])));
        said.set(r.name, parts.filter((p) => /^(version|model|vendor|name)=./i.test(p)).join(', '));
      }
    }
  }
  const out: FoundPrinter[] = [];
  for (const [instance, kind] of instances) {
    const where = served.get(instance.toLowerCase());
    if (!where) continue;
    const host = addresses.get(where.host) ?? where.host.replace(/\.$/, '');
    const says = said.get(instance.toLowerCase());
    out.push({ kind, name: instance.split('._')[0], address: `http://${host}${where.port === 80 ? '' : `:${where.port}`}`, ...(says ? { says } : {}) });
  }
  // PrusaLink on a Raspberry Pi also announces itself as OctoPrint, for older slicers: one printer, and PrusaLink is what it is.
  const prusa = new Set(out.filter((p) => p.kind === 'prusalink').map((p) => p.address));
  return out.filter((p) => p.kind !== 'octoprint' || !prusa.has(p.address)).sort((a, b) => a.name.localeCompare(b.name));
}
