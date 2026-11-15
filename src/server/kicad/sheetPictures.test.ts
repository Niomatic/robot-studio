import { describe, expect, it } from 'vitest';
import { schematicImageDataUrl } from '@core/schematicAppearanceImage';
import { png } from './fixture';
import { kicadPicture, withoutResolution } from './sheetPictures';

describe('a part\'s picture on a KiCad sheet', () => {
  it('loses only the resolution it states, so KiCad sizes it at 300 ppi', () => {
    const stated = png(4, 2, 2835), plain = png(4, 2);
    const out = withoutResolution('png', stated);
    expect(Buffer.from(out).includes('pHYs')).toBe(false);
    expect(Buffer.from(out).equals(plain)).toBe(true);
    // A JPEG's JFIF segment: 72 dots per inch become a 1:1 aspect ratio; the rest stays.
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...Buffer.from('JFIF\0'), 1, 1, 1, 0, 72, 0, 72, 0, 0, 0xff, 0xd9]);
    expect([...withoutResolution('jpeg', jpeg)]).toEqual([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...Buffer.from('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
    expect(jpeg[11]).toBe(1);
  });

  it('is fitted into its box, centred, in base64 lines', () => {
    // 300 px are 25.4 mm at 300 ppi: a 600 × 300 px picture in a 25.4 × 25.4 mm box is halved.
    const picture = kicadPicture(schematicImageDataUrl(png(600, 300, 2835)), { width: 25.4, height: 25.4 });
    expect(picture.scale).toBe(0.5);
    expect(picture.data.every((line) => line.length <= 76)).toBe(true);
    expect(Buffer.from(picture.data.join(''), 'base64').equals(png(600, 300))).toBe(true);
  });
});
