import { Clapperboard, FolderOpen, Maximize, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { layerAt, layerEnd, segmentAt, summarizeToolpath, type ToolpathSource } from '@core/gcode';
import { useApp } from '@/state/store';
import { useWorkshop } from '@/features/build/workshop/useWorkshop';
import { useSlicer } from '@/features/build/workshop/useSlicer';
import { PlayClock, sizeText } from './clock';
import { featureColors } from './featureColors';
import { loadToolpath, type LoadedToolpath } from './loadToolpath';
import { simulateFile } from './openToolpath';
import { CodeStrip, LayerSlider, Readout } from './Overlays';
import { SidePanel } from './SidePanel';
import { Transport } from './Transport';
import { ToolpathCanvas, type ToolpathView } from './ToolpathScene';
import './toolpath.css';

/**
 * The simulation of a G-code program (brief 211): a 3D printer's or a mill's, as the machine will run it — every move,
 * in the order and at the time it happens, the bed or the stock under it, the nozzle or the cutter where the clock has it.
 * Opened from a part's slice, from a G-code file of the person's own, or by an agent.
 */
export function ToolpathDialog() {
  const open = useApp((s) => s.toolpath);
  const setOpen = useApp((s) => s.setToolpath);
  const desktop = useApp((s) => s.info?.desktop);
  if (!open) return null;
  const close = () => setOpen(null);
  return createPortal(
    <div className="backdrop" onMouseDown={close}>
      <div className="dialog tp-dialog" role="dialog" aria-label="Simulation of the G-code" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <Clapperboard size={17} />
          <h2>{open.source.title}</h2>
          <span className="tp-head-sub">
            {open.source.from === 'slice' ? `Sliced ${open.source.at ? new Date(open.source.at).toLocaleString() : ''} · ${open.source.file}` : `A G-code file · ${open.source.path}`}
          </span>
          {open.source.stale && (
            <span className="bd-tag warn" title="The part or its printer changed since it was sliced: slice it again for what would be printed now">
              out of date
            </span>
          )}
          <span style={{ marginLeft: 'auto' }} />
          {desktop && (
            <button className="btn sm" title="Simulate a G-code file of your own: a printer's, a mill's, a router's or a laser's" onClick={() => void simulateFile()}>
              <FolderOpen size={13} />
              Open a G-code file…
            </button>
          )}
          <button className="icon-btn sm" title="Close (Esc)" onClick={close}>
            <X size={15} />
          </button>
        </div>
        <Loader key={open.source.token} source={open.source} play={!!open.play} />
      </div>
    </div>,
    document.body,
  );
}

/** The file read in a worker, then simulated; what went wrong, said. */
function Loader({ source, play }: { source: ToolpathSource; play: boolean }) {
  const [state, setState] = useState<{ loaded?: LoadedToolpath; error?: string }>({});
  useEffect(() => {
    let live = true;
    loadToolpath(source).then(
      (loaded) => live && setState({ loaded }),
      (error: Error) => live && setState({ error: error.message }),
    );
    return () => {
      live = false;
    };
  }, [source]);
  if (state.error) return <div className="tp-wait err">{state.error}</div>;
  if (!state.loaded) {
    return (
      <div className="tp-wait">
        <div className="spinner" />
        Reading {source.file} — {sizeText(source.bytes)}
      </div>
    );
  }
  return <Simulation loaded={state.loaded} source={source} play={play} />;
}

function Simulation({ loaded, source, play }: { loaded: LoadedToolpath; source: ToolpathSource; play: boolean }) {
  const { tp, bytes } = loaded;
  const theme = useApp((s) => s.theme);
  const workshop = useWorkshop();
  const slicer = useSlicer();
  const machine = workshop.machines.find((m) => m.id === source.machine);
  // Opened by a person it shows what will be made; opened by an agent it plays from the start.
  const clock = useMemo(() => {
    const c = new PlayClock(tp.totals.time_s, play ? 0 : tp.totals.time_s);
    if (play) c.playing = true;
    return c;
  }, [tp, play]);
  useEffect(() => () => clock.set({ playing: false }), [clock]);
  const colors = useMemo(() => featureColors(tp.features, tp.process, theme), [tp, theme]);
  const [view, setView] = useState<ToolpathView>({ colors, hidden: new Set(), travel: tp.process !== 'additive', tool: true, onlyLayer: false });
  const shown = useMemo(() => ({ ...view, colors }), [view, colors]);
  const [code, setCode] = useState(true);
  const [fit, setFit] = useState(0);
  const summary = useMemo(() => summarizeToolpath(tp, machine && { name: machine.name, kind: machine.kind, size: machine.size }), [tp, machine]);
  const sliced = source.moduleId ? slicer.slices.find((s) => s.moduleId === source.moduleId && s.machine === source.machine) : undefined;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);

  // The keys of a player: Space plays, ↑ ↓ go a layer, ← → a move, Home and End to either end.
  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT' && e.key.startsWith('Arrow')) return;
    const layer = layerAt(tp, clock.t);
    const seg = segmentAt(tp, clock.t);
    const go: Record<string, () => void> = {
      ' ': () => clock.toggle(),
      ArrowUp: () => clock.set({ t: layerEnd(tp, Math.min(tp.layerZ.length - 1, layer + (clock.t >= layerEnd(tp, layer) ? 1 : 0))), playing: false }),
      ArrowDown: () => clock.set({ t: layerEnd(tp, Math.max(0, layer - 1)), playing: false }),
      ArrowRight: () => clock.set({ t: tp.time[Math.min(tp.count - 1, clock.t >= tp.time[seg] ? seg + 1 : seg)], playing: false }),
      ArrowLeft: () => clock.set({ t: seg > 0 ? tp.time[seg - 1] : 0, playing: false }),
      Home: () => clock.set({ t: 0, playing: false }),
      End: () => clock.set({ t: clock.total, playing: false }),
      f: () => setFit((n) => n + 1),
    };
    const act = go[e.key];
    if (!act || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    act();
  };

  if (!tp.count) return <div className="tp-wait err">{source.file} has no move in it.</div>;
  return (
    <div className="tp-body" ref={box} tabIndex={-1} onKeyDown={onKey}>
      <div className="tp-main">
        <div className="tp-stage">
          <ToolpathCanvas tp={tp} machine={machine} theme={theme} clock={clock} view={shown} fit={fit} />
          <Readout tp={tp} clock={clock} colors={colors} />
          <div className="tp-stage-tools">
            <button className="icon-btn" title="Fit the work in view (F)" onClick={() => setFit((n) => n + 1)}>
              <Maximize size={15} />
            </button>
          </div>
          {tp.process === 'additive' && tp.layerZ.length > 1 && <LayerSlider tp={tp} clock={clock} />}
          {code && <CodeStrip tp={tp} bytes={bytes} clock={clock} />}
        </div>
        <Transport clock={clock} />
      </div>
      <SidePanel tp={tp} summary={summary} source={source} view={shown} setView={setView} code={code} setCode={setCode} grams={sliced?.filament_g} />
    </div>
  );
}
