import { useState } from 'react';
import type { SendResult } from '@core/printerLink';
import type { Machine } from '@core/workshop';
import { request, useApp } from '@/state/store';
import { openPrintFolder, showPrintHandoff } from './printHandoff';

export function useSendSlice(moduleId: string, machine?: Machine) {
  const toast = useApp((s) => s.toast);
  const [sending, setSending] = useState(false);
  const send = async (start: boolean) => {
    if (!machine || sending) return;
    setSending(true);
    try {
      const done = await request<SendResult>('printer.send', { moduleId, machine: machine.id, start });
      if (!done) return;
      if (done.started) {
        toast('info', `Print requested on ${machine.name}. ${done.note ?? 'Check the printer’s status.'}`);
        return;
      }
      const folderOpenFailed = done.folder && useApp.getState().info?.desktop
        ? await openPrintFolder(done.machine, done.folder).then(() => false, () => true)
        : false;
      showPrintHandoff({ printer: machine.name, result: done, folderOpenFailed });
    } finally {
      setSending(false);
    }
  };
  return { sending, send };
}
