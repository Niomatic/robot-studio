import { CircleCheck, Clapperboard, FolderOpen, Loader, Play, Send, Slice, TriangleAlert } from 'lucide-react';
import type { MouseEvent } from 'react';
import { useState, useSyncExternalStore } from 'react';
import { slicePlan, type MakeGroup, type MakeItem, type ShopMachine } from '@core/build';
import { printerLinkSpec, type SendResult } from '@core/printerLink';
import { NO_SLICER, coreOf, durationText, filamentFor, slicerName, slicerSpec, type SliceResult } from '@core/slicing';
import type { Machine } from '@core/workshop';
import { request, useApp, useLookup } from '@/state/store';
import type { ModuleLookup } from '@core/types';
import { useSlicer } from './useSlicer';
import { simulateSlice } from '@/features/toolpath/openToolpath';

const grams = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${g >= 100 ? Math.round(g) : Math.round(g * 10) / 10} g`);

/** A printed part against the slicer: whether it can be sliced for this printer, and the slice there is of it. */
export function useSliceOf(item: MakeItem, machine: Machine | undefined) {
  const slicer = useSlicer();
  const def = useLookup()(item.moduleId);
  const plan = def && machine ? slicePlan(def, machine) : undefined;
  const result = slicer.slices.find((s) => s.moduleId === item.moduleId && s.machine === machine?.id);
  // Why it cannot be sliced here, in the order a person would mend it.
  const why = !item.formats.includes('stl')
    ? 'It has no exact solid to slice'
    : !machine
      ? 'The workshop has no 3D printer yet'
      : !slicer.cores[coreOf(machine.slicer)]?.available
        ? slicerSpec(coreOf(machine.slicer))
          ? `${slicerName(coreOf(machine.slicer))} is not installed: Workshop → the printer → Slicer`
          : `Its profiles are of the slicer "${coreOf(machine.slicer)}", which comes with an add-on that is not added: Workshop → the printer → Slicer`
        : plan && !plan.generic && !plan.filament
          ? `${machine.name} names no filament profile for this material: Workshop → ${machine.name} → Slicer`
          : undefined;
  return { why, result, stale: !!result && result.key !== plan?.key, machine };
}

/** The button that plays a part's slice as the printer will run it (brief 211): beside Slice, and on the part's row. */
export function SimulateButton({ moduleId, machine, compact }: { moduleId: string; machine: string; compact?: boolean }) {
  const title = "Simulate: plays the G-code as the printer will run it — every layer, the nozzle's path, the time each part of it takes";
  const go = (e: MouseEvent) => {
    e.stopPropagation();
    void simulateSlice(moduleId, machine);
  };
  return compact ? (
    <button className="icon-btn sm mk-sim" title={title} aria-label="Simulate" onClick={go}>
      <Clapperboard size={14} />
    </button>
  ) : (
    <button className="btn sm" title={title} onClick={go}>
      <Clapperboard size={13} />
      Simulate
    </button>
  );
}

/** Slices one part for a printer; what the slicer refuses is shown as it says it. */
export const sliceNow = (moduleId: string, machine: Machine) => request<SliceResult>('slicer.slice', { moduleId, machine: machine.id });

/** The parts being sliced from the Make sheet right now, so that every place that shows a part says so (brief 203). */
const slicing = new Set<string>();
let slicingName: string | null = null;
const slicingListeners = new Set<() => void>();
let slicingVersion = 0;
const slicingChanged = () => {
  slicingVersion++;
  slicingListeners.forEach((fn) => fn());
};

/** Slices parts one after another for a printer, saying which one is being sliced. */
export async function sliceParts(machine: Machine, items: MakeItem[]): Promise<void> {
  for (const item of items) {
    slicing.add(item.moduleId);
    slicingName = item.name;
    slicingChanged();
    try {
      await sliceNow(item.moduleId, machine);
    } finally {
      slicing.delete(item.moduleId);
      slicingName = null;
      slicingChanged();
    }
  }
}

/** Which parts are being sliced, and the name of the one the slicer is on. */
export function useSlicing(): { ids: ReadonlySet<string>; name: string | null } {
  useSyncExternalStore(
    (fn) => (slicingListeners.add(fn), () => slicingListeners.delete(fn)),
    () => slicingVersion,
  );
  return { ids: slicing, name: slicingName };
}

/** The printed parts that have a slice of them as they are now for this printer, those that have none, and what the sliced ones take together. */
export function sliceCounts(items: MakeItem[], machine: Machine, slices: SliceResult[], lookup: ModuleLookup) {
  const printable = items.filter((i) => i.formats.includes('stl'));
  const current = printable.flatMap((item) => {
    const def = lookup(item.moduleId);
    const result = slices.find((s) => s.moduleId === item.moduleId && s.machine === machine.id);
    return def && result && slicePlan(def, machine)?.key === result.key ? [{ item, result }] : [];
  });
  return {
    items: printable,
    current,
    open: printable.filter((item) => !current.some((c) => c.item === item)),
    seconds: current.reduce((n, c) => n + (c.result.time_s ?? 0) * c.item.quantity, 0),
    grams: current.reduce((n, c) => n + (c.result.filament_g ?? 0) * c.item.quantity, 0),
  };
}

/**
 * Slicing, under a printer in the Make sheet (brief 174): which slicer and profiles these parts are sliced with,
 * how many are sliced and what they take together, and one button that slices them all. A slicer does the
 * slicing; without it, or without profiles for this printer, the bar says what is missing and leads there.
 */
export function SliceBar({ entry, groups }: { entry: ShopMachine; groups: MakeGroup[] }) {
  const slicer = useSlicer();
  // A slicer may come or go with an add-on: read again when the add-ons change.
  useApp((s) => s.addons);
  const lookup = useLookup();
  const open = useApp((s) => s.setWorkshopDialog);
  const busy = useSlicing();
  const machine = entry.machine;
  if (!machine || machine.kind !== 'printer' || !slicer.known) return null;
  const toSlicer = () => open({ machine: machine.id, tab: 'slicer' });
  // The slicer this printer's profiles name; a printer without profiles is PrusaSlicer's.
  const core = coreOf(machine.slicer);
  const status = slicer.cores[core] ?? NO_SLICER;
  const name = slicerName(core);
  // A slicer nothing here knows: its add-on is not added on this computer.
  const known = !!slicerSpec(core);
  if (!status.available) {
    return (
      <div className="wk-row none">
        <span className="wk-row-icon">
          <Slice size={17} />
        </span>
        <span className="wk-row-text">
          <b>{known ? `${name} is not on this computer` : `${machine.name}'s slicer comes with an add-on that is not added`}</b>
          <i>
            {known
              ? `With it, Robot Studio slices these parts itself — print time, filament and the G-code for ${machine.name}${machine.slicer ? `, with its ${name} profiles` : ''}.`
              : `Its profiles are of the slicer "${core}". Its Slicer tab offers the add-on; until it is added these parts are not sliced.`}
          </i>
        </span>
        <button className="btn sm" onClick={toSlicer}>
          {status.installing ? 'Installing…' : known ? `Install ${name}…` : 'Open its Slicer tab…'}
        </button>
      </div>
    );
  }
  // A printer that names no profiles of its maker is sliced for all the same, with a generic profile from its own numbers.
  const setup = machine.slicer;
  const counts = sliceCounts(groups.flatMap((g) => g.items), machine, slicer.slices, lookup);
  const noFilament = setup ? [...new Set(groups.flatMap((g) => (g.material && !filamentFor(setup, g.material) ? [g.material] : [])))] : [];
  const share = counts.items.length ? counts.current.length / counts.items.length : 0;

  return (
    <div className="wk-row">
      <span className="wk-row-icon">
        <Slice size={17} />
      </span>
      <span className="wk-row-text">
        <span className="wk-row-k">Sliced with</span>
        <b>
          {name} {status.version}
        </b>
        {setup ? (
          <i>
            {setup.printer} · {setup.print}
          </i>
        ) : (
          <i title="Its bed, height, nozzle and firmware as the Workshop has them, PrusaSlicer's own filament template for each material, and PrusaSlicer's defaults for the rest">
            A generic profile from {machine.name}'s own numbers ·{' '}
            <button className="bd-link" onClick={toSlicer}>
              use its maker's profiles
            </button>
          </i>
        )}
      </span>
      {counts.items.length > 0 && (
        <span className="wk-progress" title="Every piece of every part that is sliced, printed one at a time">
          <span className="wk-progress-top">
            <span>
              <b>{counts.current.length}</b> of {counts.items.length} sliced
            </span>
            {counts.seconds > 0 && (
              <span>
                {durationText(counts.seconds)}
                {counts.grams > 0 ? ` · ${grams(counts.grams)}` : ''}
              </span>
            )}
          </span>
          <span className={`wk-meter ${share === 1 ? 'full' : ''}`}>
            <span style={{ width: `${Math.round(share * 100)}%` }} />
          </span>
        </span>
      )}
      <button className="btn sm" disabled={busy.name !== null || !counts.open.length} title={counts.open.length ? 'Slices every part that is not sliced yet, or is out of date' : 'Every part is sliced as it is'} onClick={() => void sliceParts(machine, counts.open)}>
        {busy.name !== null ? <Loader size={13} className="spin" /> : !counts.open.length ? <CircleCheck size={13} /> : <Slice size={13} />}
        {busy.name !== null ? `Slicing ${busy.name}…` : !counts.open.length ? 'All sliced' : counts.open.length === counts.items.length ? 'Slice all' : `Slice the ${counts.open.length} left`}
      </button>
      {noFilament.length > 0 && (
        <div className="wk-bar-line warn">
          <TriangleAlert size={13} />
          <span>
            {machine.name} names no filament profile for {noFilament.join(', ')}: those parts are not sliced.{' '}
            <button className="bd-link" onClick={toSlicer}>
              Choose one
            </button>
          </span>
        </div>
      )}
    </div>
  );
}

/** What the slice of one part says, under its route: how long it prints, what it takes, and where its file is. */
export function SliceLine({ item, result, stale, machine }: { item: MakeItem; result: SliceResult; stale: boolean; machine?: Machine }) {
  const desktop = useApp((s) => s.info?.desktop);
  const toast = useApp((s) => s.toast);
  const [sending, setSending] = useState(false);
  const link = machine?.link;
  // The person's own click: the file goes where the printer's link says, and may be started there.
  const send = async (start: boolean) => {
    if (!machine) return;
    setSending(true);
    const done = await request<SendResult>('printer.send', { moduleId: item.moduleId, machine: machine.id, start });
    setSending(false);
    if (done) toast('info', done.note ? `${done.file} is on ${machine.name}. ${done.note}` : done.started ? `${machine.name} is printing ${done.file}.` : link?.kind === 'folder' ? `Copied to ${done.file}` : `${done.file} is on ${machine.name}.`);
  };
  return (
    <div className={`wk-slice ${stale ? 'stale' : ''}`}>
      {stale ? <TriangleAlert size={12} /> : <CircleCheck size={12} />}
      <span>
        {stale ? 'Sliced before it changed' : 'Sliced'}: {result.time_s !== undefined && <b>{durationText(result.time_s)}</b>}
        {result.filament_g !== undefined && (
          <>
            {' '}
            · <b>{grams(result.filament_g)}</b>
          </>
        )}
        {result.filament_mm !== undefined && <> · {(result.filament_mm / 1000).toFixed(1)} m</>}
        {item.quantity > 1 ? ' each' : ''}
        {item.quantity > 1 && result.time_s !== undefined && <> · {durationText(result.time_s * item.quantity)} for all {item.quantity}</>}
      </span>
      {stale && <span className="bd-tag warn">out of date</span>}
      {result.generic && (
        <span className="bd-tag" title="Made from the printer's own numbers and PrusaSlicer's filament template, not from its maker's profiles: look at its start G-code and speeds before the first print">
          generic profile
        </span>
      )}
      {result.plate && (
        <span className="bd-tag" title={`${slicerName(result.core)} heats the bed — and, on some printers, sets the first layer's height — for the plate it is told: the one said in Workshop, else the one the printer's profile names, else the first this filament is printed on. Put this plate on the printer.`}>
          for a {result.plate}
        </span>
      )}
      {desktop && (
        <button className="bd-link" title={result.path} onClick={() => void request('exports.reveal', { path: result.path })}>
          <FolderOpen size={11} style={{ marginRight: 3, verticalAlign: -1 }} />
          Show the G-code
        </button>
      )}
      {link && !stale && (
        <>
          <button className="bd-link" disabled={sending} title={link.kind === 'folder' ? `Copies the G-code into ${link.address}` : `Uploads the G-code to ${machine!.name} at ${link.address}; the print is not started`} onClick={() => void send(false)}>
            {sending ? <Loader size={11} className="spin" style={{ marginRight: 3, verticalAlign: -1 }} /> : <Send size={11} style={{ marginRight: 3, verticalAlign: -1 }} />}
            {link.kind === 'folder' ? 'Copy to the printer\'s folder' : `Send to ${machine!.name}`}
          </button>
          {printerLinkSpec(link.kind)?.canStart && (
            <button className="bd-link" disabled={sending} title={`Uploads it to ${machine!.name} and starts printing at once: the bed has to be clear and the right filament loaded`} onClick={() => void send(true)}>
              <Play size={11} style={{ marginRight: 3, verticalAlign: -1 }} />
              Send and print
            </button>
          )}
        </>
      )}
      {result.warnings.map((w) => (
        <span key={w} className="wk-slice-warn">
          {slicerName(result.core)}: {w}
        </span>
      ))}
    </div>
  );
}
