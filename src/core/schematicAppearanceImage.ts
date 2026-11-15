export const MAX_SCHEMATIC_IMAGE_BYTES = 256 * 1024;
export const MAX_SCHEMATIC_IMAGE_DIMENSION = 2048;
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
type Dimensions = [number, number];
const bounded = (size: Dimensions) => size.every((dimension) => dimension >= 1 && dimension <= MAX_SCHEMATIC_IMAGE_DIMENSION);

function decodeBase64(text: string): Uint8Array {
  const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const size = text.length / 4 * 3 - padding;
  if (!size || size > MAX_SCHEMATIC_IMAGE_BYTES) throw new Error('Avatar images must contain at most 256 KiB.');
  if (padding && (alphabet.indexOf(text[text.length - padding - 1]) & (padding === 2 ? 15 : 3))) throw new Error('Avatar image base64 must use canonical padding.');
  const bytes = new Uint8Array(size);
  for (let input = 0, output = 0; input < text.length; input += 4) {
    const value = (alphabet.indexOf(text[input]) << 18) | (alphabet.indexOf(text[input + 1]) << 12)
      | (Math.max(0, alphabet.indexOf(text[input + 2])) << 6) | Math.max(0, alphabet.indexOf(text[input + 3]));
    bytes[output++] = value >> 16;
    if (output < size) bytes[output++] = value >> 8;
    if (output < size) bytes[output++] = value;
  }
  return bytes;
}

function pngSize(bytes: Uint8Array, view: DataView): Dimensions | null {
  if (bytes.length < 45 || ![137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)
    || view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452) return null;
  let image = false;
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = view.getUint32(offset), kind = view.getUint32(offset + 4), next = offset + length + 12;
    if (next > bytes.length) return null;
    if (offset !== 8 && kind === 0x49484452) return null;
    if (kind === 0x49444154 && length) image = true;
    if (kind === 0x49454e44) return !length && image && next === bytes.length ? [view.getUint32(16), view.getUint32(20)] : null;
    offset = next;
  }
  return null;
}

function jpegSize(bytes: Uint8Array, view: DataView): Dimensions | null {
  if (bytes.length < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return null;
  let dimensions: Dimensions | null = null;
  for (let offset = 2; offset + 4 <= bytes.length;) {
    if (bytes[offset] !== 0xff) return null;
    if (bytes[offset + 1] === 0xff) { offset++; continue; }
    const marker = bytes[offset + 1], length = view.getUint16(offset + 2), next = offset + length + 2;
    if (length < 2 || next > bytes.length - 2) return null;
    if (marker === 0xda) return next < bytes.length - 2 ? dimensions : null;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (length < 11 || length !== 8 + 3 * bytes[offset + 9]) return null;
      dimensions = [view.getUint16(offset + 7), view.getUint16(offset + 5)];
      if (!bounded(dimensions)) return null;
    }
    offset = next;
  }
  return null;
}

function webpSize(bytes: Uint8Array, view: DataView): Dimensions | null {
  if (bytes.length < 26 || view.getUint32(0) !== 0x52494646 || view.getUint32(8) !== 0x57454250 || view.getUint32(4, true) + 8 !== bytes.length) return null;
  let canvas: Dimensions | null = null, image: Dimensions | null = null;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const kind = view.getUint32(offset), size = view.getUint32(offset + 4, true), start = offset + 8, next = start + size + (size % 2);
    if (next > bytes.length || (size % 2 && bytes[next - 1] !== 0)) return null;
    if (kind === 0x56503858) {
      if (size !== 10) return null;
      canvas = [1 + bytes[start + 4] + (bytes[start + 5] << 8) + (bytes[start + 6] << 16), 1 + bytes[start + 7] + (bytes[start + 8] << 8) + (bytes[start + 9] << 16)];
    } else if (kind === 0x56503820) {
      if (size < 10 || bytes[start] & 1 || bytes[start + 3] !== 0x9d || bytes[start + 4] !== 1 || bytes[start + 5] !== 0x2a) return null;
      image = [view.getUint16(start + 6, true) & 0x3fff, view.getUint16(start + 8, true) & 0x3fff];
    } else if (kind === 0x5650384c) {
      if (size < 5 || bytes[start] !== 0x2f) return null;
      image = [1 + bytes[start + 1] + ((bytes[start + 2] & 63) << 8), 1 + (bytes[start + 2] >> 6) + (bytes[start + 3] << 2) + ((bytes[start + 4] & 15) << 10)];
    } else if (kind === 0x414e4d46) return null;
    if ((canvas && !bounded(canvas)) || (image && !bounded(image))) return null;
    offset = next;
    if (offset === bytes.length) return image && (!canvas || image.every((dimension, index) => dimension === canvas![index])) ? canvas ?? image : null;
  }
  return null;
}

/** Bounded format/dimension metadata checks; the renderer still decodes the bitmap. */
export function validateSchematicImageDataUrl(value: unknown): string {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_SCHEMATIC_IMAGE_BYTES / 3) * 4 + 32) throw new Error('Avatar images must be PNG, JPEG or WebP data URLs of at most 256 KiB.');
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4) throw new Error('Avatar images must be base64 PNG, JPEG or WebP data URLs; SVG and remote URLs are not accepted.');
  const bytes = decodeBase64(match[2]), view = new DataView(bytes.buffer);
  // Metadata offsets follow W3C PNG, JPEG SOF, and Google's WebP RIFF container formats.
  const size = match[1] === 'png' ? pngSize(bytes, view) : match[1] === 'jpeg' ? jpegSize(bytes, view) : webpSize(bytes, view);
  if (!size || !bounded(size)) throw new Error('Avatar bitmap metadata must match its PNG/JPEG/WebP type and dimensions must be between 1 and 2048 pixels.');
  return value;
}

export type SchematicImageType = 'png' | 'jpeg' | 'webp';
export const SCHEMATIC_IMAGE_EXTENSION: Record<SchematicImageType, string> = { png: 'png', jpeg: 'jpg', webp: 'webp' };

/** An image's bytes and its type, out of a data URL that passed validation. */
export function schematicImageBytes(dataUrl: string): { type: SchematicImageType; bytes: Uint8Array } {
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(validateSchematicImageDataUrl(dataUrl))!;
  return { type: match[1] as SchematicImageType, bytes: decodeBase64(match[2]) };
}

/** A validated picture's width and height in pixels. */
export function schematicImageSize(dataUrl: string): Dimensions {
  const { type, bytes } = schematicImageBytes(dataUrl), view = new DataView(bytes.buffer);
  return (type === 'png' ? pngSize(bytes, view) : type === 'jpeg' ? jpegSize(bytes, view) : webpSize(bytes, view))!;
}

function encodeBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b, c] = [bytes[i], bytes[i + 1] ?? 0, bytes[i + 2] ?? 0];
    const n = (a << 16) | (b << 8) | c;
    out += alphabet[n >> 18] + alphabet[(n >> 12) & 63] + (i + 1 < bytes.length ? alphabet[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? alphabet[n & 63] : '=');
  }
  return out;
}

/** A picture file's bytes as the data URL the project keeps; its type is read from its first bytes, never from a name. Throws like validation. */
export function schematicImageDataUrl(bytes: Uint8Array): string {
  if (bytes.length > MAX_SCHEMATIC_IMAGE_BYTES) throw new Error('Avatar images must contain at most 256 KiB.');
  const type: SchematicImageType | null = bytes[0] === 0x89 && bytes[1] === 0x50 ? 'png' : bytes[0] === 0xff && bytes[1] === 0xd8 ? 'jpeg'
    : String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP' ? 'webp' : null;
  if (!type) throw new Error('A picture must be a PNG, JPEG or WebP file.');
  return validateSchematicImageDataUrl(`data:image/${type};base64,${encodeBase64(bytes)}`);
}
