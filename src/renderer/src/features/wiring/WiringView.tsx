import { LayoutGrid, Rows3, Scan, Workflow } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { SCH } from '@core/schematic';
import type { PinRef, Vec2 } from '@core/types';
import { dispatch, useApp, useLookup } from '@/state/store';
import { useSheetView } from '@/ui/useSheetView';
import { NetLines } from '@/features/wiring/NetLines';
import { NetList } from '@/features/wiring/NetList';
import { SymbolBox } from '@/features/wiring/SymbolBox';
import { useSymbolDrag } from '@/features/wiring/useSymbolDrag';
import { endOf, netViews, pinKey, sheetExtent, sheetSymbols, wiredPins } from '@/features/wiring/wiringModel';

const remembered = { x: 40, y: 30, k: 1, fitted: false };

/** The wiring of the robot: every electrical part as a symbol, every connection as a wire or a named label. */
export function WiringView() {
  const project = useApp((s) => s.project)!;
  const selection = useApp((s) => s.selection);
  const selectedNet = useApp((s) => s.selectedNet);
  const select = useApp((s) => s.select);
  const selectNet = useApp((s) => s.selectNet);
  const agentTouched = useApp((s) => s.agentTouched);
  const lookup = useLookup();

  const sheet = useSheetView(remembered, { min: 0.2, max: 3 });
  const drag = useSymbolDrag(sheet.view.k);
  const [allPins, setAllPins] = useState(false);
  const [from, setFrom] = useState<PinRef | null>(null);
  const [cursor, setCursor] = useState<Vec2 | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [flash, setFlash] = useState<string[]>([]);

  const symbols = useMemo(() => sheetSymbols(project, lookup, allPins, drag.moved), [project, lookup, allPins, drag.moved]);
  const nets = useMemo(() => netViews(project, lookup, symbols), [project, lookup, symbols]);
  const wired = useMemo(() => wiredPins(project), [project]);
  // The net that is pointed at wins over the selected one; its pins light up on the sheet.
  const strong = hovered ?? selectedNet;
  const lit = useMemo(() => {
    const net = strong && project.nets.find((n) => n.id === strong);
    return net ? new Set(net.nodes.map(pinKey)) : null;
  }, [strong, project.nets]);

  useEffect(() => {
    if (!agentTouched.ids.length) return;
    setFlash(agentTouched.ids);
    const t = window.setTimeout(() => setFlash([]), 1600);
    return () => window.clearTimeout(t);
  }, [agentTouched]);

  useEffect(() => {
    const cancel = () => setFrom(null);
    window.addEventListener('rs:escape', cancel);
    return () => window.removeEventListener('rs:escape', cancel);
  }, []);

  const fit = useCallback(() => {
    const box = sheetExtent(symbols);
    if (!box) return;
    const r = sheet.ref.current?.getBoundingClientRect();
    if (!r?.width) return;
    const [w, h] = [box.x1 - box.x0, box.y1 - box.y0];
    const k = Math.min(1.4, Math.max(0.25, Math.min((r.width - 260) / w, (r.height - 110) / h)));
    sheet.setView({ k, x: 240 + (r.width - 260 - w * k) / 2 - box.x0 * k, y: 60 + (r.height - 110 - h * k) / 2 - box.y0 * k });
  }, [symbols, sheet]);

  useEffect(() => {
    if (remembered.fitted || !symbols.length) return;
    remembered.fitted = true;
    fit();
  }, [fit, symbols.length]);

  const onMove = (e: ReactPointerEvent) => {
    if (from) setCursor(sheet.toSheet(e.clientX, e.clientY));
    if (!drag.move(e)) sheet.movePan(e);
  };

  const onUp = () => {
    if (drag.end()) return;
    if (sheet.endPan() !== 'click') return;
    select([]);
    selectNet(null);
    setFrom(null);
  };

  const onPin = (ref: PinRef) => {
    if (!from) {
      setFrom(ref);
      setCursor(null);
    } else {
      if (pinKey(from) !== pinKey(ref)) void dispatch({ type: 'net.connect', pins: [from, ref] });
      setFrom(null);
    }
  };

  const fromEnd = from ? endOf(symbols, from) : null;

  return (
    <div className="view">
      <svg ref={sheet.ref} className="sheet" onWheel={sheet.onWheel} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <defs>
          <pattern id="sch-grid" width={SCH.grid} height={SCH.grid} patternUnits="userSpaceOnUse">
            <circle cx={0} cy={0} r={0.9} fill="var(--line)" />
          </pattern>
        </defs>
        <g transform={sheet.transform}>
          <rect x={-20000} y={-20000} width={40000} height={40000} fill="url(#sch-grid)" onPointerDown={sheet.beginPan} />
          {nets.map((view) => (
            <NetLines key={view.net.id} view={view} strong={strong === view.net.id} faded={!!strong && strong !== view.net.id} onPick={() => selectNet(view.net.id)} onHover={(over) => setHovered(over ? view.net.id : null)} />
          ))}
          {symbols.map((sym) => (
            <SymbolBox
              key={sym.part.id}
              sym={sym}
              selected={selection.includes(sym.part.id)}
              flash={flash.includes(sym.part.id)}
              wired={wired}
              from={from}
              lit={lit}
              hidden={(sym.def.pins?.length ?? 0) - sym.layout.pins.length}
              onGrab={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                select([sym.part.id], e.shiftKey || e.ctrlKey);
                drag.begin(e, sym.part.id, sym);
              }}
              onPin={onPin}
            />
          ))}
          {fromEnd && cursor && <line className="rubber" x1={fromEnd.x} y1={fromEnd.y} x2={cursor[0]} y2={cursor[1]} />}
        </g>
      </svg>

      <div className="view-bars">
        <div className="view-toolbar">
          <button className={`btn sm ghost ${allPins ? 'on' : ''}`} title="Show every pin of every part — needed to connect a pin that is still free. Otherwise only connected pins are shown." onClick={() => setAllPins(!allPins)}>
            <Rows3 size={13} /> {allPins ? 'All pins' : 'Connected pins'}
          </button>
          <div className="sep" />
          <button className="icon-btn" title="Tidy up: put every symbol back in columns" onClick={() => void dispatch({ type: 'schematic.arrange' }).then(() => window.setTimeout(fit, 60))}>
            <LayoutGrid size={16} />
          </button>
          <button className="icon-btn" title="Fit the sheet in the view" onClick={fit}>
            <Scan size={16} />
          </button>
        </div>
      </div>
      <NetList views={nets} selected={selectedNet} onPick={selectNet} onHover={setHovered} />

      {symbols.length === 0 ? (
        <div className="empty">
          <div className="box">
            <div className="ico">
              <Workflow size={26} />
            </div>
            <h3>Nothing to wire yet</h3>
            <p>Parts with electrical pins — controllers, drivers, motors, sensors, batteries — appear here as symbols the moment you add them to the robot.</p>
          </div>
        </div>
      ) : (
        <div className={`view-hint ${from ? 'live' : ''}`}>
          {from ? (
            <>
              Wiring from <b>{pinKey(from)}</b> — click another pin to connect · Esc cancels
            </>
          ) : allPins ? (
            <>Click a pin, then another pin, to connect them · drag a symbol to move it</>
          ) : (
            <>Point at a connection to follow it · click a pin, then another, to connect them · “All pins” shows the free ones</>
          )}
        </div>
      )}
    </div>
  );
}
