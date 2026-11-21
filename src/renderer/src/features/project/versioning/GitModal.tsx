import { X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export function GitModal({ title, description, icon: Icon, close, locked, children }: {
  title: string;
  description: string;
  icon: LucideIcon;
  close(): void;
  locked?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const dismiss = useRef(close);
  dismiss.current = () => { if (!locked) close(); };

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = ref.current;
    dialog?.showModal();
    const frame = requestAnimationFrame(() => dialog?.querySelector<HTMLElement>('[data-autofocus]')?.focus());
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        dismiss.current();
      }
    };
    document.addEventListener('keydown', escape, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', escape, true);
      dialog?.close();
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  return createPortal(
    <dialog ref={ref} className="git-modal" aria-labelledby={id} aria-describedby={`${id}-description`}
      onKeyDown={(event) => event.stopPropagation()}
      onCancel={(event) => { event.preventDefault(); dismiss.current(); }}
      onPointerDown={(event) => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dismiss.current();
      }}>
      <header className="git-modal-heading">
        <span className="git-remote-mark"><Icon size={20} aria-hidden="true" /></span>
        <div><h2 id={id}>{title}</h2><p id={`${id}-description`}>{description}</p></div>
        <button className="icon-btn" type="button" aria-label="Close dialog" disabled={locked} onClick={() => dismiss.current()}><X size={17} /></button>
      </header>
      {children}
    </dialog>,
    document.body,
  );
}
