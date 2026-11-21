import { create } from 'zustand';
import type { SendResult } from '@core/printerLink';
import { client } from '@/state/api';

export interface PrintHandoff {
  printer: string;
  result: SendResult;
  folderOpenFailed: boolean;
}

export const usePrintHandoffs = create<{ queue: PrintHandoff[] }>(() => ({ queue: [] }));

export function showPrintHandoff(handoff: PrintHandoff) {
  usePrintHandoffs.setState(({ queue }) => ({ queue: [...queue, handoff] }));
}

export const openPrintFolder = (machine: string, folder: string) => client.call('printer.revealFolder', { machine, folder });
