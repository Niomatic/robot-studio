import type { ToolpathSource } from '@core/gcode';
import { request, useApp } from '@/state/store';

/** Opens the simulation of a part's slice: the one for that printer, else its newest. */
export async function simulateSlice(moduleId: string, machine?: string): Promise<void> {
  const source = await request<ToolpathSource>('toolpath.slice', { moduleId, ...(machine ? { machine } : {}) });
  if (source) useApp.getState().setToolpath({ source });
}

/** Asks the person for a G-code file of their own — a printer's or a mill's — and opens its simulation. */
export async function simulateFile(): Promise<void> {
  const source = await request<ToolpathSource | { cancelled: true }>('toolpath.file');
  if (source && 'token' in source) useApp.getState().setToolpath({ source });
}
