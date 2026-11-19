/// <reference lib="webworker" />
import { parseGcode, type Toolpath } from '@core/gcode';

/**
 * Reads a G-code file and interprets it off the page's thread (brief 211): a file of a million lines takes a second.
 * The moves and the file's bytes are handed back, not copied.
 */
self.onmessage = async (e: MessageEvent<{ url: string }>) => {
  try {
    const res = await fetch(e.data.url);
    if (!res.ok) throw new Error(`The G-code could not be read (${res.status}).`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const tp = parseGcode(bytes);
    const buffers = [tp.points, tp.kind, tp.feature, tp.tool, tp.layer, tp.width, tp.height, tp.time, tp.line, tp.lineStart, tp.layerZ, tp.layerFirst, bytes].map((a) => a.buffer as ArrayBuffer);
    (self as unknown as Worker).postMessage({ ok: true, tp, bytes } satisfies { ok: true; tp: Toolpath; bytes: Uint8Array }, buffers);
  } catch (error) {
    (self as unknown as Worker).postMessage({ ok: false, error: error instanceof Error ? error.message : 'The G-code could not be read.' });
  }
};
