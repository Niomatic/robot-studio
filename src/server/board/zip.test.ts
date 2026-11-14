import { inflateRawSync, crc32 } from 'node:zlib';
import { expect, it } from 'vitest';
import { zipFiles } from './zip';

it('preserves arbitrary binary model bytes beside UTF-8 project text in a native package', () => {
  const model = Buffer.from([0, 255, 254, 128, 13, 10, 0, 67]);
  const zip = zipFiles({ 'model.step': model, 'README.txt': 'Robot Studio — models' });
  const expected = [model, Buffer.from('Robot Studio — models')];
  let at = 0;
  for (const original of expected) {
    expect(zip.readUInt32LE(at)).toBe(0x04034b50);
    const nameLength = zip.readUInt16LE(at + 26), packed = zip.readUInt32LE(at + 18), start = at + 30 + nameLength;
    const bytes = inflateRawSync(zip.subarray(start, start + packed));
    expect(bytes.equals(original)).toBe(true);
    expect(zip.readUInt32LE(at + 14)).toBe(crc32(bytes));
    at = start + packed;
  }
  expect(zip.readUInt32LE(at)).toBe(0x02014b50);
});
