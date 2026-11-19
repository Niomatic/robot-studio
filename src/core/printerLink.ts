/**
 * How a sliced file reaches a printer (brief 174): a folder — an SD card or a USB stick the printer reads — or the
 * printer's own web interface on the local network. Pure: the shape of a link and what each kind is. Sending is the
 * server's (src/server/printer); the key a printer asks for is kept there, never with the link.
 */

export type PrinterLinkKind = 'folder' | 'prusalink' | 'octoprint' | 'moonraker' | 'bambu';

export interface PrinterLink {
  kind: PrinterLinkKind;
  /** A folder's full path — or the printer's address on the local network: "http://192.168.1.50". */
  address: string;
  /** A Bambu Lab printer's serial number: its broker names its topics by it, so a print cannot be started without. */
  serial?: string;
}

/** What each kind is, whether it asks for an API key, whether it can start the print it was sent, and what that takes of the printer. */
export const PRINTER_LINK: Record<PrinterLinkKind, { label: string; what: string; key: 'none' | 'optional' | 'required'; canStart: boolean; startNeeds?: string; example: string }> = {
  folder: { label: 'A folder', what: 'an SD card or a USB stick the printer reads, or a folder it watches: the file is copied there', key: 'none', canStart: false, example: 'E:\\' },
  prusalink: { label: 'PrusaLink', what: 'the web interface of a Prusa printer (MK4, MINI, XL, CORE One, MK3 with PrusaLink)', key: 'required', canStart: true, example: 'http://192.168.1.50' },
  octoprint: { label: 'OctoPrint', what: 'an OctoPrint server the printer is connected to', key: 'required', canStart: true, example: 'http://octopi.local' },
  bambu: { label: 'Bambu Lab (LAN)', what: 'a Bambu Lab printer on the local network: the file is put onto its card by FTP, and its own broker is told to print it. The key is the access code its screen shows', key: 'required', canStart: true, startNeeds: 'LAN Only Mode with Developer Mode switched on at its screen (newer firmware ignores a start from the network without it)', example: '192.168.1.60' },
  moonraker: { label: 'Klipper (Moonraker)', what: 'a Klipper printer through Moonraker, which Mainsail and Fluidd use', key: 'optional', canStart: true, example: 'http://mainsailos.local' },
};
export const PRINTER_LINK_KINDS = Object.keys(PRINTER_LINK) as PrinterLinkKind[];

/** Private, loopback and link-local IPv4 addresses, names without a dot, and the names home networks give. */
export function isLocalHost(host: string): boolean {
  const name = host.toLowerCase().replace(/^\[|\]$/g, '');
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(name);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
  }
  if (name === 'localhost' || name === '::1') return true;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(name)) return false;
  return !name.includes('.') || /\.(local|lan|home|internal|localdomain|home\.arpa)$/.test(name);
}

/** A link from untrusted input (the window's form, MCP, the workshop's file). A printer is reached on the local network only. */
export function normalizePrinterLink(raw: any): PrinterLink {
  const kind = raw?.kind as PrinterLinkKind;
  if (!PRINTER_LINK[kind]) throw new Error(`link.kind is one of ${PRINTER_LINK_KINDS.join(', ')}.`);
  const address = String(raw.address ?? '').trim();
  if (!address || address.length > 260 || /[\x00-\x1f]/.test(address)) throw new Error(kind === 'folder' ? 'link.address is the full path of the folder the file is copied to.' : `link.address is the printer's address on the local network, e.g. ${PRINTER_LINK[kind].example}.`);
  if (kind === 'folder') {
    if (!/^([A-Za-z]:[\\/]|\\\\|\/)/.test(address)) throw new Error('link.address is the full path of a folder: an SD card, a USB stick, a folder the printer watches.');
    return { kind, address };
  }
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(address) ? address : `http://${address}`);
  } catch {
    throw new Error(`link.address is the printer's address on the local network, e.g. ${PRINTER_LINK[kind].example}.`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('A printer is reached over http or https.');
  if (url.username || url.password) throw new Error('The address holds no user name or password: the printer\'s key is entered in Workshop, in its own field.');
  if (!isLocalHost(url.hostname)) throw new Error(`"${url.hostname}" is not an address of the local network. Robot Studio sends files to a printer on the same network only (192.168.x.x, 10.x.x.x, a name like "printer.local"), never through the Internet.`);
  if (kind !== 'bambu') return { kind, address: url.origin };
  // A Bambu Lab printer has no web address: its host, and the serial number its broker goes by.
  const serial = String(raw.serial ?? '').trim();
  if (serial && !/^[A-Za-z0-9]{8,24}$/.test(serial)) throw new Error('link.serial is the printer\'s serial number, as its screen or its box shows it: letters and digits.');
  return { kind, address: url.hostname, ...(serial ? { serial } : {}) };
}

/** What a printer answered a file with, as the window and agents are told. */
export interface SendResult {
  moduleId: string;
  machine: string;
  /** The file's name as the printer has it, or the path it was copied to. */
  file: string;
  /** Whether the printer was told to start printing it. */
  started: boolean;
  at: string;
  /** What the person has to know of it: a printer that was told to print and does not say whether it does. */
  note?: string;
}
