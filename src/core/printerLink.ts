/**
 * How a sliced file reaches a printer (brief 174): a folder — an SD card or a USB stick the printer reads — or the
 * printer itself on the local network. Pure: the shape of a link and what each kind is. The kinds every printer
 * may use are the app's own; a kind that is one maker's alone comes with an add-on (brief 200), which says in its
 * manifest what the link holds, so the window and this file need none of its code. Sending is the server's
 * (src/server/printer); the key a printer asks for is kept there, never with the link.
 */

/** One more thing a link of a kind holds beside its address: a serial number, the materials in a feeder's slots. */
export interface LinkField {
  key: string;
  label: string;
  /** What it is and where the person finds it. */
  hint?: string;
  /** One line of text, or a short list of them in order. */
  kind?: 'text' | 'list';
  /** A text field: what it has to look like, as a regular expression. */
  pattern?: string;
  /** A list: how many items at most, and what one is called ("Slot"). */
  max?: number;
  item?: string;
  /** A list whose items are materials the printer is set up for. */
  of?: 'material';
}

/** A kind of link: what it is, what it holds, and what it can do — as data. */
export interface PrinterLinkSpec {
  kind: string;
  label: string;
  what: string;
  /** What its address is: a folder's full path, a web address on the local network, or a bare host there. */
  reach: 'folder' | 'web' | 'host';
  example: string;
  /** The secret the printer asks for, which the person enters and only the server keeps. */
  key?: { label: string; hint: string; required: boolean };
  /** Whether it can start the print it was sent, and what that takes of the printer. */
  canStart: boolean;
  startNeeds?: string;
  fields?: LinkField[];
  /** It can find its printers on the local network: how they show themselves, in words. */
  finds?: string;
}

export interface PrinterLink {
  kind: string;
  /** A folder's full path — or the printer's address on the local network: "http://192.168.1.50". */
  address: string;
  /** What else a link of its kind holds, by the keys its kind names. */
  fields?: Record<string, string | string[]>;
}

const API_KEY = (required: boolean) => ({ label: required ? 'API key' : 'API key (if it asks for one)', hint: 'As the printer\'s own settings show it', required });

/** The links every printer may use: they ship with the app. */
export const BUILTIN_LINKS: PrinterLinkSpec[] = [
  { kind: 'folder', label: 'A folder', what: 'an SD card or a USB stick the printer reads, or a folder it watches: the file is copied there', reach: 'folder', canStart: false, example: 'E:\\' },
  { kind: 'prusalink', label: 'PrusaLink', what: 'the web interface of a Prusa printer (MK4, MINI, XL, CORE One, MK3 with PrusaLink)', reach: 'web', key: API_KEY(true), canStart: true, example: 'http://192.168.1.50', finds: 'it announces itself on the network' },
  { kind: 'octoprint', label: 'OctoPrint', what: 'an OctoPrint server the printer is connected to', reach: 'web', key: API_KEY(true), canStart: true, example: 'http://octopi.local', finds: 'it announces itself on the network' },
  { kind: 'moonraker', label: 'Klipper (Moonraker)', what: 'a Klipper printer through Moonraker, which Mainsail and Fluidd use', reach: 'web', key: API_KEY(false), canStart: true, example: 'http://mainsailos.local', finds: 'it announces itself on the network' },
];

let added: PrinterLinkSpec[] = [];

/** Puts the link kinds of the added add-ons in effect — on the server and in every window, as the libraries are. */
export function setAddonLinks(specs: PrinterLinkSpec[]): void {
  const own = new Set(BUILTIN_LINKS.map((spec) => spec.kind));
  added = specs.filter((spec, i) => !own.has(spec.kind) && specs.findIndex((other) => other.kind === spec.kind) === i);
}

/** Every kind of link in effect: the app's own, then those of the added add-ons. */
export const printerLinkSpecs = (): PrinterLinkSpec[] => [...BUILTIN_LINKS, ...added];
/** What a kind is; undefined for a kind whose add-on is not added here. */
export const printerLinkSpec = (kind: string): PrinterLinkSpec | undefined => printerLinkSpecs().find((spec) => spec.kind === kind);

const text = (value: unknown, max: number): string | undefined => (typeof value === 'string' && value.trim() && value.length <= max && !/[\x00-\x1f]/.test(value) ? value.trim() : undefined);

/**
 * A kind of link as an add-on's manifest declares it — untrusted. An add-on cannot take the place of a kind of
 * the app's own, and cannot reach beyond the local network: its address is a host or a web address there.
 */
export function normalizeLinkSpec(raw: any): PrinterLinkSpec {
  const kind = String(raw?.kind ?? '');
  if (!/^[a-z][a-z0-9-]{1,23}$/.test(kind)) throw new Error('A printer link\'s kind is a short lowercase word: "bambu".');
  if (BUILTIN_LINKS.some((spec) => spec.kind === kind)) throw new Error(`"${kind}" is a link of Robot Studio's own.`);
  const label = text(raw.label, 40), what = text(raw.what, 400), example = text(raw.example, 80);
  if (!label || !what || !example) throw new Error(`The link "${kind}" needs a label, what it is, and an example of its address.`);
  if (raw.reach !== 'web' && raw.reach !== 'host') throw new Error(`The link "${kind}" says how its printer is reached: "host" (a bare address of the local network) or "web" (a web address there).`);
  const out: PrinterLinkSpec = { kind, label, what, reach: raw.reach, example, canStart: raw.canStart === true };
  if (raw.key !== undefined) {
    const keyLabel = text(raw.key?.label, 30), hint = text(raw.key?.hint, 200);
    if (!keyLabel || !hint) throw new Error(`The link "${kind}" names the key it asks for: a label and where the person finds it.`);
    out.key = { label: keyLabel, hint, required: raw.key.required !== false };
  }
  const startNeeds = text(raw.startNeeds, 300), finds = text(raw.finds, 200);
  if (startNeeds) out.startNeeds = startNeeds;
  if (finds) out.finds = finds;
  if (raw.fields !== undefined) {
    if (!Array.isArray(raw.fields) || raw.fields.length > 8) throw new Error(`The link "${kind}" holds at most eight fields.`);
    out.fields = raw.fields.map((f: any): LinkField => {
      const key = String(f?.key ?? ''), fieldLabel = text(f?.label, 40);
      if (!/^[a-z][A-Za-z0-9]{0,23}$/.test(key) || !fieldLabel) throw new Error(`A field of the link "${kind}" needs a key (a word) and a label.`);
      const field: LinkField = { key, label: fieldLabel };
      const hint = text(f.hint, 400);
      if (hint) field.hint = hint;
      if (f.kind === 'list') {
        field.kind = 'list';
        field.max = Number.isInteger(f.max) && f.max >= 1 && f.max <= 32 ? f.max : 8;
        field.item = text(f.item, 20) ?? 'Item';
        if (f.of === 'material') field.of = 'material';
      } else if (f.pattern !== undefined) {
        try {
          if (typeof f.pattern !== 'string' || f.pattern.length > 120) throw new Error('too long');
          new RegExp(f.pattern);
        } catch {
          throw new Error(`The field "${key}" of the link "${kind}" has a pattern that is not a regular expression.`);
        }
        field.pattern = f.pattern;
      }
      return field;
    });
    if (new Set(out.fields!.map((f) => f.key)).size !== out.fields!.length) throw new Error(`The link "${kind}" names a field twice.`);
  }
  return out;
}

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

/** The printer's address on the local network, as a URL: refused when it is anywhere else. */
function localUrl(address: string, example: string): URL {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(address) ? address : `http://${address}`);
  } catch {
    throw new Error(`link.address is the printer's address on the local network, e.g. ${example}.`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('A printer is reached over http or https.');
  if (url.username || url.password) throw new Error('The address holds no user name or password: the printer\'s key is entered in Workshop, in its own field.');
  if (!isLocalHost(url.hostname)) throw new Error(`"${url.hostname}" is not an address of the local network. Robot Studio sends files to a printer on the same network only (192.168.x.x, 10.x.x.x, a name like "printer.local"), never through the Internet.`);
  return url;
}

/** What a link holds beside its address, held to the fields its kind names. */
function linkFields(spec: PrinterLinkSpec, raw: any): Record<string, string | string[]> | undefined {
  const given = raw ?? {};
  if (typeof given !== 'object' || Array.isArray(given)) throw new Error('link.fields is an object: what the link holds beside its address, by name.');
  const known = spec.fields ?? [];
  const stray = Object.keys(given).filter((key) => !known.some((f) => f.key === key));
  if (stray.length) throw new Error(`link.fields.${stray[0]} is not something a ${spec.label} link holds${known.length ? `: it holds ${known.map((f) => f.key).join(', ')}` : ''}.`);
  const out: Record<string, string | string[]> = {};
  for (const field of known) {
    const value = given[field.key];
    if (value === undefined || value === null) continue;
    if (field.kind === 'list') {
      if (!Array.isArray(value) || value.length > (field.max ?? 8) || value.some((item) => typeof item !== 'string' || item.length > 40 || /[\x00-\x1f]/.test(item))) throw new Error(`link.fields.${field.key} is a list of at most ${field.max ?? 8} short texts, in order ("" for one that is empty): ${field.label}.`);
      // Empty ones at the end say nothing.
      const items = value.map((item: string) => item.trim());
      while (items.length && !items[items.length - 1]) items.pop();
      if (items.length) out[field.key] = items;
    } else {
      const said = String(value).trim();
      if (!said) continue;
      if (said.length > 200 || /[\x00-\x1f]/.test(said) || (field.pattern && !new RegExp(field.pattern).test(said))) throw new Error(`link.fields.${field.key} is not a ${field.label.toLowerCase()}${field.hint ? ` (${field.hint})` : ''}.`);
      out[field.key] = said;
    }
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * A link whose kind nothing here knows: one of an add-on that is not added on this computer. It is kept as it
 * was stored — so that a printer does not lose it — held to its plain shape and to the local network; nothing is
 * sent through it until its add-on is there.
 */
function keptLink(raw: any): PrinterLink {
  const kind = String(raw?.kind ?? '');
  const address = text(raw?.address, 260);
  if (!/^[a-z][a-z0-9-]{1,23}$/.test(kind) || !address) throw new Error('A stored link names its kind and its address.');
  const host = address.replace(/^https?:\/\//i, '').replace(/[:/].*$/, '');
  if (!isLocalHost(host)) throw new Error(`"${host}" is not an address of the local network.`);
  const fields: Record<string, string | string[]> = {};
  for (const [key, value] of Object.entries(raw.fields ?? {}).slice(0, 8)) {
    if (typeof value === 'string' && value.length <= 200) fields[key] = value;
    else if (Array.isArray(value) && value.length <= 32 && value.every((item) => typeof item === 'string' && item.length <= 40)) fields[key] = value as string[];
  }
  return { kind, address, ...(Object.keys(fields).length ? { fields } : {}) };
}

/**
 * A link from untrusted input (the window's form, MCP, the workshop's file). A printer is reached on the local
 * network only. `stored` is the workshop's own file being read: there a link of a kind that is not in effect is
 * kept; set anew, it is refused with where such kinds come from.
 */
export function normalizePrinterLink(raw: any, stored = false): PrinterLink {
  const kind = String(raw?.kind ?? '');
  const spec = printerLinkSpec(kind);
  if (!spec) {
    if (stored) return keptLink(raw);
    throw new Error(`link.kind is one of ${printerLinkSpecs().map((s) => s.kind).join(', ')}. A printer that is reached its maker's own way gets its link from an add-on: Settings → Add-ons (agents: list_addons).`);
  }
  const address = String(raw.address ?? '').trim();
  if (!address || address.length > 260 || /[\x00-\x1f]/.test(address)) throw new Error(spec.reach === 'folder' ? 'link.address is the full path of the folder the file is copied to.' : `link.address is the printer's address on the local network, e.g. ${spec.example}.`);
  if (spec.reach === 'folder') {
    if (!/^([A-Za-z]:[\\/]|\\\\|\/)/.test(address)) throw new Error('link.address is the full path of a folder: an SD card, a USB stick, a folder the printer watches.');
    return { kind, address };
  }
  const url = localUrl(address, spec.example);
  const fields = linkFields(spec, raw.fields);
  return { kind, address: spec.reach === 'host' ? url.hostname : url.origin, ...(fields ? { fields } : {}) };
}

/** What a printer answered a file with, as the window and agents are told. */
export interface SendResult {
  moduleId: string;
  machine: string;
  /** The file's name as the printer has it, or the path it was copied to. */
  file: string;
  /** The actual destination folder, when the G-code was copied to one. */
  folder?: string;
  /** Whether the printer was told to start printing it. */
  started: boolean;
  at: string;
  /** What the person has to know of it: a printer that was told to print and does not say whether it does. */
  note?: string;
}
