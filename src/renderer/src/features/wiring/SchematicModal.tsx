import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface SchematicModalProps {
  title: string;
  description?: string;
  wide?: boolean;
  close(): void;
  children: ReactNode;
}

/** A focused dialog keeps schematic actions away from the canvas and global shortcuts. */
export function SchematicModal({ title, description, wide, close, children }: SchematicModalProps) {
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement || document.activeElement instanceof SVGElement ? document.activeElement : null;
    const focusable = () => Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]') ?? []).filter((element) => element.getClientRects().length);
    const frame = requestAnimationFrame(() => (ref.current?.querySelector<HTMLElement>('[data-autofocus]') ?? focusable()[0] ?? ref.current)?.focus());
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopImmediatePropagation(); closeRef.current();
      } else if (event.key === 'Tab') {
        const elements = focusable();
        const first = elements[0];
        const last = elements[elements.length - 1];
        if (!first) { event.preventDefault(); ref.current?.focus(); }
        else if (event.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => { cancelAnimationFrame(frame); document.removeEventListener('keydown', onKey, true); if (previous?.isConnected) previous.focus(); };
  }, []);
  return createPortal(
    <div className="schematic-dialog-backdrop" onPointerDown={(event) => { if (event.currentTarget === event.target) close(); }}>
      <section ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} data-schematic-dialog tabIndex={-1} className={`schematic-dialog ${wide ? 'wide' : ''}`}>
        <header><div><h2 id={id}>{title}</h2>{description && <p>{description}</p>}</div><button className="icon-btn" title="Close dialog" onClick={close}><X size={18} /></button></header>
        {children}
      </section>
    </div>, document.body,
  );
}
