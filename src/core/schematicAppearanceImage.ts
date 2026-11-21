import { bitmapImageCodec } from './bitmapImage';

export { BITMAP_IMAGE_EXTENSION as SCHEMATIC_IMAGE_EXTENSION, MAX_BITMAP_IMAGE_DIMENSION as MAX_SCHEMATIC_IMAGE_DIMENSION, type BitmapImageType as SchematicImageType } from './bitmapImage';
export const MAX_SCHEMATIC_IMAGE_BYTES = 256 * 1024;
const avatar = bitmapImageCodec('An avatar image', MAX_SCHEMATIC_IMAGE_BYTES);

export const validateSchematicImageDataUrl = (value: unknown): string => avatar.read(value).value;
export const schematicImageSize = (value: string): [number, number] => avatar.read(value).size;
export const schematicImageDataUrl = avatar.fromBytes;
export const schematicImageBytes = (value: string) => {
  const { type, bytes } = avatar.read(value);
  return { type, bytes };
};
