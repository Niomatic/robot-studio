export const MAX_BITMAP_IMAGE_DIMENSION = 2048;
export type BitmapImageType = 'png' | 'jpeg' | 'webp';
export const BITMAP_IMAGE_EXTENSION: Record<BitmapImageType, string> = { png: 'png', jpeg: 'jpg', webp: 'webp' };
const dataUrl = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
type Dimensions = [number, number];
const bounded = (size: Dimensions) => size.every((dimension) => dimension >= 1 && dimension <= MAX_BITMAP_IMAGE_DIMENSION);

function decodedLength(text: string): number {
  const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  if (padding && (alphabet.indexOf(text[text.length - padding - 1]) & (padding === 2 ? 15 : 3))) throw new Error('Bitmap base64 must use canonical padding.');
  return text.length / 4 * 3 - padding;
}

function decodeBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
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
function imageSize(type: BitmapImageType, bytes: Uint8Array): Dimensions {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Metadata offsets follow W3C PNG, JPEG SOF, and Google's WebP RIFF container formats.
  const size = type === 'png' ? pngSize(bytes, view) : type === 'jpeg' ? jpegSize(bytes, view) : webpSize(bytes, view);
  if (!size || !bounded(size)) throw new Error(`Bitmap metadata must match its PNG/JPEG/WebP type and dimensions must be between 1 and ${MAX_BITMAP_IMAGE_DIMENSION} pixels.`);
  return size;
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  const block = 8192;
  for (let i = 0; i < bytes.length; i += block) binary += String.fromCharCode(...bytes.subarray(i, i + block));
  return btoa(binary);
}

/** The same bitmap formats with a payload size suited to the place they are stored. */
export function bitmapImageCodec(label: string, maxBytes: number) {
  const limit = `${maxBytes / 1024} KiB`;
  const read = (value: unknown) => {
    if (typeof value !== 'string' || value.length > Math.ceil(maxBytes / 3) * 4 + 32) throw new Error(`${label} must be a PNG, JPEG or WebP data URL of at most ${limit}.`);
    const match = dataUrl.exec(value);
    if (!match || match[2].length % 4) throw new Error(`${label} must be a base64 PNG, JPEG or WebP data URL; SVG and remote URLs are not accepted.`);
    const length = decodedLength(match[2]);
    if (!length || length > maxBytes) throw new Error(`${label} must contain at most ${limit}.`);
    const type = match[1] as BitmapImageType;
    const bytes = decodeBase64(match[2]);
    return { type, bytes, size: imageSize(type, bytes), value };
  };
  return {
    read,
    /** Detect the type from the bitmap's signature, independently of its extension. */
    fromBytes(bytes: Uint8Array): string {
      if (bytes.length > maxBytes) throw new Error(`${label} must contain at most ${limit}.`);
      const type = bytes[0] === 0x89 && bytes[1] === 0x50 ? 'png' : bytes[0] === 0xff && bytes[1] === 0xd8 ? 'jpeg'
        : String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP' ? 'webp' : null;
      if (!type) throw new Error(`${label} must be a PNG, JPEG or WebP file.`);
      imageSize(type, bytes);
      return `data:image/${type};base64,${encodeBase64(bytes)}`;
    },
  };
}
