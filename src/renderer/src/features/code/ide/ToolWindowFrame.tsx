import { Minus } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { useCode } from './codeStore';
import { toolWindow, type ToolId } from './toolWindows';

/** The frame of a tool window: its name, what else it offers in its head, its body, and an edge to resize it by. */
export function ToolWindowFrame({ id, head, children }: { id: ToolId; head?: ReactNode; children: ReactNode }) {
  const t = toolWindow(id);
  const size = useCode((s) => s.sizes[t.side]);
  const hide = useCode((s) => s.hideSide);
  const frame = useRef<HTMLElement>(null);

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const start = { x: e.clientX, y: e.clientY, size };
    const move = (ev: PointerEvent) => {
      const d = t.side === 'left' ? ev.clientX - start.x : t.side === 'right' ? start.x - ev.clientX : start.y - ev.clientY;
      const max = t.side === 'bottom' ? window.innerHeight * 0.7 : window.innerWidth * 0.45;
      useCode.getState().setSize(t.side, Math.min(max, start.size + d));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <section ref={frame} className={`ide-tw ${t.side}`} style={t.side === 'bottom' ? { height: size } : { width: size }} aria-label={t.name}>
      <header className="ide-tw-head">
        <span className="ide-tw-title">{t.name}</span>
        {head}
        <span className="grow" />
        <button className="icon-btn sm" title="Hide (Shift+Escape)" onClick={() => hide(t.side)}>
          <Minus size={14} />
        </button>
      </header>
      <div className="ide-tw-body workspace-dock-scroll">{children}</div>
      <div className={`ide-resize ${t.side}`} onPointerDown={startResize} />
    </section>
  );
}
