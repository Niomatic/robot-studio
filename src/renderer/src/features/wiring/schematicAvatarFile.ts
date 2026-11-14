import { MAX_SCHEMATIC_IMAGE_BYTES } from '@core/schematicAppearance';
import { validateSchematicImageDataUrl } from '@core/schematicAppearanceImage';

/** Decode locally and resize photos for a portable, lightweight project avatar. */
export async function schematicAvatarFile(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Choose a PNG, JPEG or WebP image.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose an image smaller than 20 MB.');
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This image could not be read. Choose another photo.'); });
  try {
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image preview is unavailable.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.9, 0.75, 0.5]) {
      const data = canvas.toDataURL('image/webp', quality);
      if (data.length <= Math.ceil(MAX_SCHEMATIC_IMAGE_BYTES / 3) * 4 + 32) return validateSchematicImageDataUrl(data);
    }
    throw new Error('This image is too detailed for an avatar. Choose a smaller image.');
  } finally { bitmap.close(); }
}
