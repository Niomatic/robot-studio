import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

/**
 * A plain .zip, written and read: what an exported project is (docs/project-format.md).
 * Deflate, UTF-8 names, no zip64, no encryption — what every zip tool makes by default.
 */

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const MAX_ENTRIES = 20_000;
const MAX_BYTES = 1024 * 1024 * 1024;

export function zip(files: Record<string, Uint8Array>): Buffer {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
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
    head.writeUInt32LE(LOCAL, 0);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(CENTRAL, 0);
    central.writeUInt16LE(20, 4);
    meta.copy(central, 6);
    central.writeUInt32LE(offset, 42);
    directory.push(central, file);
    parts.push(head, meta, file, packed);
    offset += 30 + file.length + packed.length;
  }
  const index = Buffer.concat(directory);
  const count = Object.keys(files).length;
  if (count > 0xfffe || offset > 0xfffffffe) throw new Error('The project is too large for a plain zip archive.');
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END, 0);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, index, end]);
}

/** The files of an archive by name (folders left out, backslashes read as slashes). Names are not checked here. */
export function unzip(data: Buffer): Record<string, Buffer> {
  let end = data.length - 22;
  while (end >= 0 && data.readUInt32LE(end) !== END) end--; // a comment may follow the end record
  if (end < 0) throw new Error('Not a zip archive.');
  const count = data.readUInt16LE(end + 10);
  let at = data.readUInt32LE(end + 16);
  if (count === 0xffff || at === 0xffffffff) throw new Error('This archive is in zip64 format, which is not supported.');
  if (count > MAX_ENTRIES) throw new Error('The archive holds too many files.');

  const out: Record<string, Buffer> = {};
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > data.length || data.readUInt32LE(at) !== CENTRAL) throw new Error('The archive is damaged.');
    const flags = data.readUInt16LE(at + 8);
    const method = data.readUInt16LE(at + 10);
    const sum = data.readUInt32LE(at + 16);
    const packed = data.readUInt32LE(at + 20);
    const size = data.readUInt32LE(at + 24);
    const nameLength = data.readUInt16LE(at + 28);
    const local = data.readUInt32LE(at + 42);
    const name = data.toString('utf8', at + 46, at + 46 + nameLength).replace(/\\/g, '/');
    at += 46 + nameLength + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
    if (name.endsWith('/')) continue;
    if (flags & 1) throw new Error('The archive is encrypted.');
    total += size;
    if (total > MAX_BYTES) throw new Error('The archive is too large.');
    if (local + 30 > data.length || data.readUInt32LE(local) !== LOCAL) throw new Error('The archive is damaged.');
    const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28);
    const raw = data.subarray(start, start + packed);
    // The size limit holds even when the archive lies about what a file unpacks to.
    const bytes = method === 0 ? raw : method === 8 ? inflateRawSync(raw, { maxOutputLength: size + 1 }) : null;
    if (!bytes) throw new Error(`"${name}" is compressed in a way that is not supported.`);
    if (bytes.length !== size || crc32(bytes) !== sum) throw new Error(`"${name}" is damaged in the archive.`);
    out[name] = bytes;
  }
  return out;
}
