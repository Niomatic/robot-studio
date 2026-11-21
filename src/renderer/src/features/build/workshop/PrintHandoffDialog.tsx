import { CircleCheck, FolderOpen } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '@/state/store';
import { openPrintFolder, usePrintHandoffs, type PrintHandoff } from './printHandoff';
import './printHandoff.css';

export function PrintHandoffDialog() {
  const handoff = usePrintHandoffs((state) => state.queue[0]);
  if (!handoff) return null;
  const close = () => usePrintHandoffs.setState(({ queue }) => ({ queue: queue.filter((entry) => entry !== handoff) }));
  return <Receipt key={`${handoff.result.machine}:${handoff.result.moduleId}:${handoff.result.at}`} handoff={handoff} close={close} />;
}

function Receipt({ handoff, close }: { handoff: PrintHandoff; close(): void }) {
  const { printer, result } = handoff;
  const { folder, machine, note } = result;
  const file = folder ? (result.file.split(/[\\/]/).pop() ?? result.file) : result.file;
  const desktop = useApp((s) => s.info?.desktop);
  const [opening, setOpening] = useState(false);
  const [folderOpenFailed, setFolderOpenFailed] = useState(handoff.folderOpenFailed);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const detailsId = useId();

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const reveal = async () => {
    if (!folder) return;
    setOpening(true);
    try {
      await openPrintFolder(machine, folder);
      setFolderOpenFailed(false);
    } catch {
      setFolderOpenFailed(true);
    } finally {
      setOpening(false);
    }
  };

  return createPortal(
    <dialog ref={ref} className="dialog print-handoff" aria-labelledby={titleId} aria-describedby={detailsId}
      onKeyDown={(e) => e.stopPropagation()} onCancel={(e) => { e.preventDefault(); close(); }}>
      <header className="dialog-head">
        <CircleCheck size={18} aria-hidden="true" />
        <h2 id={titleId}>{folder ? 'G-code saved' : 'G-code uploaded'}</h2>
      </header>
      <div className="dialog-body">
        <p id={detailsId}>{folder ? 'The G-code was copied to the folder below.' : <>The G-code is on <strong>{printer}</strong>.</>} Robot Studio hasn’t started a print.</p>
        <dl className="print-handoff-file">
          <dt>File</dt><dd>{file}</dd>
          {folder && <><dt>Folder</dt><dd>{folder}</dd></>}
        </dl>
        <h3>Start the print</h3>
        <p>{folder
          ? 'Open the G-code in your printer software and start the print there. If you saved it to an SD card or USB drive, insert it into the printer and select the file on its screen.'
          : 'Find the uploaded file on the printer’s screen or web interface and start the print there.'}</p>
        {note && <p>{note}</p>}
        {folderOpenFailed && <p role="status">The folder couldn’t be opened. Try Open folder again or open the path above manually.</p>}
      </div>
      <footer>
        {desktop && folder && <button className="btn" type="button" disabled={opening} onClick={() => void reveal()}><FolderOpen size={14} />{opening ? 'Opening…' : 'Open folder'}</button>}
        <button className="btn primary" type="button" autoFocus onClick={close}>Done</button>
      </footer>
    </dialog>,
    document.body,
  );
}
