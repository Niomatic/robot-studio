import { useEffect } from 'react';
import { useCode } from '../ide/codeStore';
import { place } from '../ide/actions';
import { fromServer, fromText, type ServerSymbol } from '../model/symbols';
import { query } from './clangd';
import { refKey, sourceOf } from './sources';

/** Keeps what the open file holds up to date: read again a moment after the text stops changing. */
export function useSymbolsSync(): void {
  const active = useCode((s) => s.active);
  useEffect(() => {
    const editor = place.editor;
    const model = editor?.getModel();
    const source = sourceOf(model);
    if (!active || !model || !source || refKey(source) !== refKey(active)) return;
    const key = refKey(active);
    let timer = 0;
    let gone = false;
    const read = async () => {
      if (gone || model.isDisposed()) return;
      const reply = model.getLanguageId() === 'cpp' ? await query<ServerSymbol[]>(model, 'symbols') : null;
      if (gone || model.isDisposed()) return;
      const rows = reply?.result ? fromServer(reply.result) : fromText(source.path, model.getValue());
      useCode.setState({ symbols: { key, rows } });
    };
    useCode.setState({ symbols: { key, rows: fromText(source.path, model.getValue()) } });
    void read();
    const changes = model.onDidChangeContent(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, 500);
    });
    return () => {
      gone = true;
      window.clearTimeout(timer);
      changes.dispose();
    };
  }, [active?.partId, active?.path]);
}
