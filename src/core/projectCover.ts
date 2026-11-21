import { bitmapImageCodec } from './bitmapImage';

export { MAX_BITMAP_IMAGE_DIMENSION as MAX_PROJECT_COVER_DIMENSION } from './bitmapImage';
export const MAX_PROJECT_COVER_BYTES = 768 * 1024;
const cover = bitmapImageCodec('The project cover', MAX_PROJECT_COVER_BYTES);

export const validateProjectCoverDataUrl = (value: unknown): string => cover.read(value).value;
export const projectCoverDataUrl = cover.fromBytes;
export const projectCoverBytes = (value: string) => cover.read(value);
