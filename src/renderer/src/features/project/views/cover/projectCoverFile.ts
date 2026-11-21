import { MAX_PROJECT_COVER_BYTES, MAX_PROJECT_COVER_DIMENSION, validateProjectCoverDataUrl } from '@core/projectCover';

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_INPUT_BYTES = 20 * 1024 * 1024;

function dataUrlOf(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('This image could not be read. Choose another image.'));
    reader.readAsDataURL(file);
  });
}

/** Keep a small original, or resize a photo to fit the project's portable image limits. */
export async function projectCoverFile(file: File): Promise<string> {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error('Choose a PNG, JPEG or WebP image.');
  if (file.size > MAX_INPUT_BYTES) throw new Error('Choose an image smaller than 20 MB.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This image could not be opened. Choose another image.');
  });
  try {
    const size = Math.max(bitmap.width, bitmap.height);
    if (size <= MAX_PROJECT_COVER_DIMENSION && file.size <= MAX_PROJECT_COVER_BYTES) {
      const original = await dataUrlOf(file);
      try {
        return validateProjectCoverDataUrl(original);
      } catch {
        // Browsers can decode some noncanonical files. Store a canonical copy of their pixels.
      }
    }

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image resizing is unavailable.');
    // Lower the resolution if even a compressed image would exceed the package limit.
    for (const limit of [MAX_PROJECT_COVER_DIMENSION, 1280, 800]) {
      const scale = Math.min(1, limit / size);
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.88, 0.65]) {
        const compressed = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
        if (compressed && compressed.size <= MAX_PROJECT_COVER_BYTES) return validateProjectCoverDataUrl(await dataUrlOf(compressed));
      }
    }
    throw new Error('This image is too large for a project cover. Choose a smaller image.');
  } finally {
    bitmap.close();
  }
}
