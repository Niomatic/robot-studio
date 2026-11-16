import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Props { title: string; description?: string; close(): void; children: ReactNode; narrow?: boolean; expanded?: boolean }

/** Native modal focus and Escape handling isolate PCB drafts from workspace shortcuts. */
export function PcbModal({ title, description, close, children, narrow, expanded }: Props) {
  const ref = useRef<HTMLDialogElement>(null), closeRef = useRef(close), id = useId();
  closeRef.current = close;
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement || document.activeElement instanceof SVGElement ? document.activeElement : null;
    ref.current?.showModal();
    const frame = requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus());
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); closeRef.current(); } };
    document.addEventListener('keydown', escape, true);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('keydown', escape, true); ref.current?.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  return createPortal(<dialog ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} data-pcb-dialog className={'pcb-modal' + (narrow ? ' narrow' : '') + (expanded ? ' pcb-setup-modal' : '')} onCancel={(event) => { event.preventDefault(); close(); }} onPointerDown={(event) => { if (event.target === event.currentTarget) { const box = event.currentTarget.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close(); } }}>
    <header><div><h2 id={id}>{title}</h2>{description && <p>{description}</p>}</div><button className="icon-btn" aria-label="Close dialog" onClick={close}><X size={17} /></button></header>{children}
  </dialog>, document.body);
}
