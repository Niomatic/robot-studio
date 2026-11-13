import { serve } from '../threads/serve';
import { localKernel } from './Kernel';

/** Worker-thread entry: runs the kernel off the server's thread, one request at a time. */
serve(localKernel, 'The geometry kernel failed.', (result) => {
  // Meshes and exported files are handed over instead of being copied.
  const bytes = result instanceof Uint8Array ? result : (result as { mesh?: Uint8Array })?.mesh;
  return bytes ? [bytes.buffer as ArrayBuffer] : [];
});
