import { schematicImageBytes, schematicImageSize } from '@core/schematicAppearanceImage';

/** KiCad draws a picture that states no resolution at 300 pixels per inch, and scales it from there. */
export const KICAD_IMAGE_PPI = 300;

/**
 * The picture with the resolution it states taken out — a PNG's pHYs chunk, a JPEG's JFIF density —
 * so that KiCad sizes it at its default and the scale the export writes decides alone. KiCad 10
 * reads PNG, JPEG and WebP data and keeps the bytes as they are (tried on 10.0.8); the pixels are untouched.
 */
export function withoutResolution(type: 'png' | 'jpeg' | 'webp', bytes: Uint8Array): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (type === 'png') {
    const kept: Uint8Array[] = [bytes.subarray(0, 8)];
    for (let offset = 8; offset + 12 <= bytes.length;) {
      const next = offset + view.getUint32(offset) + 12;
      if (view.getUint32(offset + 4) !== 0x70485973) kept.push(bytes.subarray(offset, next));
      offset = next;
    }
    const out = new Uint8Array(kept.reduce((n, part) => n + part.length, 0));
    kept.reduce((at, part) => (out.set(part, at), at + part.length), 0);
    return out;
  }
  if (type === 'jpeg') {
    const out = bytes.slice();
    for (let offset = 2; offset + 4 <= out.length && out[offset] === 0xff && out[offset + 1] !== 0xda;) {
      if (out[offset + 1] === 0xff) { offset++; continue; }
      const length = view.getUint16(offset + 2);
      // APP0 "JFIF\0": version, then the unit (0: an aspect ratio only) and the two densities.
      if (out[offset + 1] === 0xe0 && length >= 16 && String.fromCharCode(...out.subarray(offset + 4, offset + 9)) === 'JFIF\0') out.set([0, 0, 1, 0, 1], offset + 11);
      offset += length + 2;
    }
    return out;
  }
  return bytes;
}

/** A part's picture as a KiCad sheet image fitted into a box (mm), centred: its data as base64 lines, and its scale. */
export function kicadPicture(dataUrl: string, box: { width: number; height: number }): { data: string[]; scale: number } {
  const { type, bytes } = schematicImageBytes(dataUrl);
  const [width, height] = schematicImageSize(dataUrl).map((pixels) => pixels / KICAD_IMAGE_PPI * 25.4);
  const data = Buffer.from(withoutResolution(type, bytes)).toString('base64').match(/.{1,76}/g)!;
  return { data, scale: Math.round(Math.min(box.width / width, box.height / height) * 1e4) / 1e4 };
}
