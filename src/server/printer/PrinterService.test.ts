import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isLocalHost, normalizePrinterLink } from '@core/printerLink';
import type { SliceResult } from '@core/slicing';
import { Jobs } from '../jobs/Jobs';
import { localKernel } from '../kernel/Kernel';
import { WorkshopService } from '../workshop/WorkshopService';
import { PrinterService } from './PrinterService';

/**
 * A sliced file handed to a printer. No printer is here: a stand-in on this computer answers as PrusaLink,
 * OctoPrint and Moonraker are documented to, and records what it was sent.
 */

interface Seen {
  method: string;
  url: string;
  headers: IncomingMessage['headers'];
  body: Buffer;
}

let dataDir: string;
let server: Server;
let base: string;
let workshop: WorkshopService;
let printers: PrinterService;
let sliced: SliceResult | undefined;
const seen: Seen[] = [];
const GCODE = '; a sliced part\nG28\nG1 X10 Y10 E1\n';

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-printer-'));
  const gcode = join(dataDir, 'tibia.gcode');
  writeFileSync(gcode, GCODE);
  sliced = { moduleId: 'hexapod.tibia', machine: 'mk4', printer: 'P', print: 'Q', filament: 'F', path: gcode, at: 'now', key: 'k', options: [], warnings: [], time_s: 600 };
  server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c)).on('end', () => {
      seen.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers, body: Buffer.concat(chunks) });
      if (req.headers['x-api-key'] === 'wrong') return void res.writeHead(401).end('Unauthorized');
      if (req.url === '/api/v1/storage') return void res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ storage_list: [{ path: '/local', read_only: true, available: true }, { path: '/usb', read_only: false, available: true }] }));
      res.writeHead(201, { 'content-type': 'application/json' }).end('{}');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  workshop = new WorkshopService(dataDir, localKernel, join(dataDir, 'exports'));
  workshop.setMachine({ id: 'mk4', name: 'MK4', kind: 'printer', size: [250, 210, 220] });
  printers = new PrinterService(workshop, (moduleId, machine) => (sliced && moduleId === sliced.moduleId && machine.id === sliced.machine ? sliced : undefined), new Jobs(), dataDir);
});
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  rmSync(dataDir, { recursive: true, force: true });
});

const last = () => seen[seen.length - 1];

describe('how a file reaches a printer', () => {
  it('is a folder, or an address of the local network — never the Internet', () => {
    expect(normalizePrinterLink({ kind: 'folder', address: 'E:\\' })).toEqual({ kind: 'folder', address: 'E:\\' });
    expect(normalizePrinterLink({ kind: 'prusalink', address: '192.168.1.50/' })).toEqual({ kind: 'prusalink', address: 'http://192.168.1.50' });
    expect(normalizePrinterLink({ kind: 'moonraker', address: 'http://mainsailos.local:7125/server' })).toEqual({ kind: 'moonraker', address: 'http://mainsailos.local:7125' });
    expect(() => normalizePrinterLink({ kind: 'octoprint', address: 'https://printer.example.com' })).toThrow(/not an address of the local network/);
    expect(() => normalizePrinterLink({ kind: 'octoprint', address: 'http://8.8.8.8' })).toThrow(/local network/);
    expect(() => normalizePrinterLink({ kind: 'prusalink', address: 'http://maker:secret@192.168.1.50' })).toThrow(/no user name or password/);
    expect(() => normalizePrinterLink({ kind: 'folder', address: 'prints' })).toThrow(/full path/);
    expect(() => normalizePrinterLink({ kind: 'usb', address: 'E:\\' })).toThrow(/one of folder, prusalink/);
    expect(['10.0.0.7', '172.20.1.1', '169.254.3.4', 'localhost', 'octopi', 'printer.lan'].every(isLocalHost)).toBe(true);
    expect(['172.32.0.1', '11.0.0.1', 'printer.example.com', 'local.evil.com'].some(isLocalHost)).toBe(false);
    // It belongs to a printer, and is kept with it.
    expect(() => workshop.setMachine({ name: 'Laser', kind: 'laser', size: [600, 400, 8], link: { kind: 'folder', address: 'E:\\' } })).toThrow(/belongs to a 3D printer/);
  });

  it('refuses to send while nothing says how, or the part is not sliced for that printer as it is', async () => {
    await expect(printers.send('hexapod.tibia')).rejects.toThrow(/Nothing says how files reach MK4/);
    workshop.setMachine({ id: 'mk4', link: { kind: 'folder', address: join(dataDir, 'card') } });
    await expect(printers.send('hexapod.foot')).rejects.toThrow(/no slice of this part for MK4 as the part is now/);
    await expect(printers.send('hexapod.tibia')).rejects.toThrow(/folder .* is not there/);
    await expect(printers.send('hexapod.tibia', { start: true })).rejects.toThrow(/cannot start a print/);
  });

  it('copies the file into a folder', async () => {
    const folder = join(dataDir, 'card');
    mkdirSync(folder);
    // Keep the path typed as it might be in Workshop, with its original slash.
    workshop.setMachine({ id: 'mk4', link: { kind: 'folder', address: `${folder}${sep}` } });
    const done = await printers.send('hexapod.tibia');
    expect(done).toMatchObject({ moduleId: 'hexapod.tibia', machine: 'mk4', file: join(folder, 'tibia.gcode'), folder, started: false });
    expect(readFileSync(done.file, 'utf8')).toBe(GCODE);
  });

  it('only reveals a directory that still matches the printer’s configured folder', () => {
    const folder = join(dataDir, 'card');
    expect(printers.folderToReveal('mk4', `${folder}${sep}`)).toBe(folder);
    expect(() => printers.folderToReveal('mk4', dataDir)).toThrow(/destination folder no longer matches/);
    expect(() => printers.folderToReveal('mk4', 'card')).toThrow(/destination folder no longer matches/);

    const missing = join(dataDir, 'missing-card');
    workshop.setMachine({ id: 'mk4', link: { kind: 'folder', address: missing } });
    expect(() => printers.folderToReveal('mk4', folder)).toThrow(/destination folder no longer matches/);
    expect(() => printers.folderToReveal('mk4', missing)).toThrow(/folder .* is not there/);

    const file = join(dataDir, 'tibia.gcode');
    workshop.setMachine({ id: 'mk4', link: { kind: 'folder', address: file } });
    expect(() => printers.folderToReveal('mk4', file)).toThrow(/folder .* is not there/);
    workshop.setMachine({ id: 'mk4', link: { kind: 'prusalink', address: base } });
    expect(() => printers.folderToReveal('mk4', folder)).toThrow(/not set up to receive G-code in a folder/);
  });

  it('uploads to PrusaLink: onto the storage that can be written, with the key the person entered', async () => {
    workshop.setMachine({ id: 'mk4', link: { kind: 'prusalink', address: base } });
    await expect(printers.send('hexapod.tibia')).rejects.toThrow(/asks for an API key, and none is kept for MK4/);
    expect(printers.setKey('mk4', 'test-key')).toEqual({ machine: 'mk4', hasKey: true });
    // Kept apart from the workshop, which windows and agents read.
    expect(JSON.stringify(workshop.state)).not.toContain('test-key');
    expect(printers.withKey).toEqual(['mk4']);
    const done = await printers.send('hexapod.tibia', { start: true });
    expect(done).toMatchObject({ file: 'tibia.gcode', started: true });
    expect(done).not.toHaveProperty('folder');
    expect(last()).toMatchObject({ method: 'PUT', url: '/api/v1/files/usb/tibia.gcode', headers: { 'x-api-key': 'test-key', 'print-after-upload': '?1', overwrite: '?1', 'content-type': 'application/octet-stream' } });
    expect(last().body.toString()).toBe(GCODE);
    await printers.send('hexapod.tibia');
    expect(last().headers['print-after-upload']).toBe('?0');
    // A key the printer does not take is said as that.
    printers.setKey('mk4', 'wrong');
    await expect(printers.send('hexapod.tibia')).rejects.toThrow(/MK4 refused the file: HTTP 401.*did not accept the key/);
  });

  it('uploads to OctoPrint and to Moonraker as a form, and says when the printer does not answer', async () => {
    printers.setKey('mk4', 'test-key');
    workshop.setMachine({ id: 'mk4', link: { kind: 'octoprint', address: base } });
    await printers.send('hexapod.tibia', { start: true });
    expect(last()).toMatchObject({ method: 'POST', url: '/api/files/local', headers: { 'x-api-key': 'test-key' } });
    expect(last().headers['content-type']).toMatch(/^multipart\/form-data; boundary=/);
    const form = last().body.toString();
    expect(form).toContain('name="file"; filename="tibia.gcode"');
    expect(form).toContain(GCODE);
    expect(form).toMatch(/name="print"\r\n\r\ntrue/);

    // Moonraker asks for no key; one that is kept is still sent.
    printers.setKey('mk4', null);
    expect(printers.withKey).toEqual([]);
    workshop.setMachine({ id: 'mk4', link: { kind: 'moonraker', address: base } });
    await printers.send('hexapod.tibia');
    expect(last()).toMatchObject({ method: 'POST', url: '/server/files/upload' });
    expect(last().headers['x-api-key']).toBeUndefined();
    expect(last().body.toString()).toMatch(/name="root"\r\n\r\ngcodes[\s\S]*name="print"\r\n\r\nfalse/);

    workshop.setMachine({ id: 'mk4', link: { kind: 'moonraker', address: 'http://127.0.0.1:9' } });
    await expect(printers.send('hexapod.tibia')).rejects.toThrow(/MK4 did not answer at http:\/\/127\.0\.0\.1:9/);
    // A slice that is out of date is not sent.
    sliced = undefined;
    await expect(printers.send('hexapod.tibia')).rejects.toThrow(/slice it first/);
  });
});
