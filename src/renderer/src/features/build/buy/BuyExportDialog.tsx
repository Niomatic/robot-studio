import { CircleAlert, CircleCheck, FolderOpen, Printer } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { ShoppingListExport } from '@core/build';
import './buyExport.css';

export type ShoppingListReceipt = { export: ShoppingListExport; print(): void } | { error: string };

interface Props {
  receipt: ShoppingListReceipt;
  desktop: boolean;
  opening: boolean;
  openError: string;
  reveal(folder: string): Promise<void>;
  close(): void;
}

export function BuyExportDialog({ receipt, desktop, opening, openError, reveal, close }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const detailsId = useId();
  const done = 'export' in receipt ? receipt.export : null;
  const files = done?.files.filter((file) => file.step === 'buy') ?? [];

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return createPortal(
    <dialog ref={ref} className="dialog buy-export-dialog" aria-labelledby={titleId} aria-describedby={detailsId}
      onKeyDown={(event) => event.stopPropagation()} onCancel={(event) => { event.preventDefault(); close(); }}>
      <header className="dialog-head">
        {done ? <CircleCheck size={18} className="buy-export-success" aria-hidden="true" /> : <CircleAlert size={18} className="buy-export-failure" aria-hidden="true" />}
        <h2 id={titleId}>{done ? 'Shopping list saved' : 'Couldn’t export the shopping list'}</h2>
      </header>
      <div className="dialog-body">
        {'error' in receipt ? <p id={detailsId}>{receipt.error}</p> : (
          <>
            <p id={detailsId}>Use the PDF to print the list or open the CSV in a spreadsheet.</p>
            <dl className="buy-export-destination">
              <dt>Files</dt><dd>{files.map(({ path: file }) => file.split('/').at(-1)).join(', ')}</dd>
              <dt>Folder</dt><dd>{done?.destination}</dd>
            </dl>
            {openError && <p className="buy-export-error" role="status">The folder didn’t open. Try again or copy the folder path above. {openError}</p>}
          </>
        )}
      </div>
      <footer>
        {'print' in receipt && <button className="btn" type="button" onClick={receipt.print}><Printer size={14} aria-hidden="true" />Print…</button>}
        {desktop && done && <button className="btn" type="button" disabled={opening} onClick={() => void reveal(done.folder)}><FolderOpen size={14} aria-hidden="true" />{opening ? 'Opening…' : 'Open folder'}</button>}
        <button className="btn primary" type="button" autoFocus onClick={close}>{done ? 'Done' : 'Close'}</button>
      </footer>
    </dialog>,
    document.body,
  );
}
