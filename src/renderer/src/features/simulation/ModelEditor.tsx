import { X } from 'lucide-react';
import { useEffect, useId, useRef, type FormEventHandler, type ReactNode } from 'react';
import './modelEditor.css';

export function ModelEditor({ title, close, onSubmit, pending, children, actions }: {
  title: string;
  close(): void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  pending: boolean;
  children: ReactNode;
  actions: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const dismiss = () => { if (!pending) close(); };
  return (
    <dialog ref={ref} className="dialog sim-model-editor" aria-labelledby={heading}
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') { event.preventDefault(); dismiss(); }
      }}>
      <form onSubmit={onSubmit}>
        <header className="dialog-head">
          <h2 id={heading}>{title}</h2>
          <button className="icon-btn" aria-label="Close dialog" type="button" disabled={pending} onClick={close}><X size={16} /></button>
        </header>
        <div className="dialog-body sim-model-fields">{children}</div>
        <footer className="sim-model-footer">{actions}</footer>
      </form>
    </dialog>
  );
}
