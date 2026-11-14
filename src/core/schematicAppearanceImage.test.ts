import { describe, expect, it } from 'vitest';
import { MAX_SCHEMATIC_IMAGE_BYTES, validateSchematicImageDataUrl } from './schematicAppearanceImage';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=';
const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2MBERISGBUYLxoaL2NCOEJjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY//AABEIAAEAAQMBEQACEQEDEQH/xAGiAAABBQEBAQEBAQAAAAAAAAAAAQIDBAUGBwgJCgsQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+gEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoLEQACAQIEBAMEBwUEBAABAncAAQIDEQQFITEGEkFRB2FxEyIygQgUQpGhscEJIzNS8BVictEKFiQ04SXxFxgZGiYnKCkqNTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqCg4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2dri4+Tl5ufo6ery8/T19vf4+fr/2gAMAwEAAhEDEQA/APQKAP8A/9k=';
const WEBP = 'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
const dataUrl = (kind: string, bytes: string | Uint8Array) => `data:image/${kind};base64,${typeof bytes === 'string' ? bytes : Buffer.from(bytes).toString('base64')}`;

describe('embedded schematic avatar metadata', () => {
  it.each([['png', PNG], ['jpeg', JPEG], ['webp', WEBP]])('accepts a real small %s bitmap without I/O', (kind, bytes) => {
    expect(validateSchematicImageDataUrl(dataUrl(kind, bytes))).toBe(dataUrl(kind, bytes));
  });

  it.each(['https://example.test/avatar.png', 'file:///avatar.png', 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', 'data:text/html;base64,PHNjcmlwdD4=', 'data:image/png;base64,AAAA=', 'data:image/png;base64,AB=='])('rejects unsafe image sources and malformed base64: %s', (value) => {
    expect(() => validateSchematicImageDataUrl(value)).toThrow();
  });

  it('checks the declared MIME against actual content and rejects truncated containers', () => {
    expect(() => validateSchematicImageDataUrl(dataUrl('png', JPEG))).toThrow(/metadata/);
    expect(() => validateSchematicImageDataUrl(dataUrl('png', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')))).toThrow(/metadata/);
    for (const [kind, text] of [['png', PNG], ['jpeg', JPEG], ['webp', WEBP]]) {
      expect(() => validateSchematicImageDataUrl(dataUrl(kind, Buffer.from(text, 'base64').subarray(0, -4)))).toThrow(/metadata/);
    }
  });

  it('bounds compressed bytes and declared decoded dimensions', () => {
    expect(() => validateSchematicImageDataUrl(dataUrl('png', Buffer.alloc(MAX_SCHEMATIC_IMAGE_BYTES + 1)))).toThrow(/256 KiB/);
    const large = Buffer.from(PNG, 'base64');
    large.writeUInt32BE(2049, 16);
    expect(() => validateSchematicImageDataUrl(dataUrl('png', large))).toThrow(/2048/);
  });

  it('does not let a small extended WebP canvas conceal a larger encoded frame', () => {
    const image = Buffer.from(WEBP, 'base64');
    image.writeUInt16LE(4096, 26);
    const extended = Buffer.alloc(18);
    extended.write('VP8X', 0);
    extended.writeUInt32LE(10, 4);
    const combined = Buffer.concat([image.subarray(0, 12), extended, image.subarray(12)]);
    combined.writeUInt32LE(combined.length - 8, 4);
    expect(() => validateSchematicImageDataUrl(dataUrl('webp', combined))).toThrow(/metadata/);
  });

  it('checks every WebP frame declaration before a later small frame could replace its dimensions', () => {
    const original = Buffer.from(WEBP, 'base64');
    const large = Buffer.from(original);
    large.writeUInt16LE(4096, 26);
    const duplicate = Buffer.concat([large, original.subarray(12)]);
    duplicate.writeUInt32LE(duplicate.length - 8, 4);
    expect(() => validateSchematicImageDataUrl(dataUrl('webp', duplicate))).toThrow(/metadata/);
  });
});
