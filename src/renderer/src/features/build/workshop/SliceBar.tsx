import { CircleCheck, FolderOpen, Loader, Play, Send, Slice, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { slicePlan, type MakeGroup, type MakeItem, type ShopMachine } from '@core/build';
import { printerLinkSpec, type SendResult } from '@core/printerLink';
import { SLICER_NAME, coreOf, durationText, filamentFor, type SliceResult } from '@core/slicing';
import type { Machine } from '@core/workshop';
import { request, useApp, useLookup } from '@/state/store';
import { useSlicer } from './useSlicer';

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
      : !slicer.cores[coreOf(machine.slicer)].available
        ? `${SLICER_NAME[coreOf(machine.slicer)]} is not installed: Workshop → the printer → Slicer`
        : plan && !plan.generic && !plan.filament
          ? `${machine.name} names no filament profile for this material: Workshop → ${machine.name} → Slicer`
          : undefined;
  return { why, result, stale: !!result && result.key !== plan?.key, machine };
}

/** Slices one part for a printer; what the slicer refuses is shown as it says it. */
export const sliceNow = (moduleId: string, machine: Machine) => request<SliceResult>('slicer.slice', { moduleId, machine: machine.id });

/**
 * Slicing, under a printer in the Make sheet (brief 174): which slicer and profiles these parts are sliced with,
 * how many are sliced and what they take together, and one button that slices them all. A slicer does the
 * slicing; without it, or without profiles for this printer, the bar says what is missing and leads there.
 */
export function SliceBar({ entry, groups }: { entry: ShopMachine; groups: MakeGroup[] }) {
  const slicer = useSlicer();
  const lookup = useLookup();
  const open = useApp((s) => s.setWorkshopDialog);
  const [busy, setBusy] = useState<string | null>(null);
  const machine = entry.machine;
  if (!machine || machine.kind !== 'printer' || !slicer.known) return null;
  const toSlicer = () => open({ machine: machine.id, tab: 'slicer' });
  // The slicer this printer's profiles name; a printer without profiles is PrusaSlicer's.
  const core = coreOf(machine.slicer);
  const status = slicer.cores[core];
  const name = SLICER_NAME[core];
  if (!status.available) {
    return (
      <div className="wk-slice-bar none">
        <Slice size={14} />
        <span>
          {name} is not on this computer{machine.slicer ? `, and ${machine.name}'s profiles are its` : ''}. With it, Robot Studio slices these parts itself: print time, filament and the G-code for {machine.name}.
        </span>
        <button className="btn sm" onClick={toSlicer}>
          {status.installing ? 'Installing…' : 'Install it…'}
        </button>
      </div>
    );
  }
  // A printer that names no profiles of its maker is sliced for all the same, with a generic profile from its own numbers.
  const setup = machine.slicer;

  const items = groups.flatMap((g) => g.items.filter((i) => i.formats.includes('stl')));
  const current = items.flatMap((item) => {
    const def = lookup(item.moduleId);
    const result = slicer.slices.find((s) => s.moduleId === item.moduleId && s.machine === machine.id);
    return def && result && slicePlan(def, machine)?.key === result.key ? [{ item, result }] : [];
  });
  const open_ = items.filter((item) => !current.some((c) => c.item === item));
  const seconds = current.reduce((n, c) => n + (c.result.time_s ?? 0) * c.item.quantity, 0);
  const filament = current.reduce((n, c) => n + (c.result.filament_g ?? 0) * c.item.quantity, 0);
  const noFilament = setup ? [...new Set(groups.flatMap((g) => (g.material && !filamentFor(setup, g.material) ? [g.material] : [])))] : [];

  const sliceAll = async () => {
    for (const item of open_) {
      setBusy(item.name);
      await sliceNow(item.moduleId, machine);
    }
    setBusy(null);
  };

  return (
    <div className="wk-slice-bar">
      <Slice size={14} />
      {setup ? (
        <span>
          Sliced with <b>
            {name} {status.version}
          </b>{' '}
          · {setup.printer} · {setup.print}
        </span>
      ) : (
        <span title="Its bed, height, nozzle and firmware as the Workshop has them, PrusaSlicer's own filament template for each material, and PrusaSlicer's defaults for the rest">
          Sliced with <b>PrusaSlicer {status.version}</b> · a generic profile made from {machine.name}'s own numbers.{' '}
          <button className="bd-link" onClick={toSlicer}>
            Use its maker's profiles
          </button>
        </span>
      )}
      {items.length > 0 && (
        <span className={`bd-tag ${current.length === items.length ? 'ok' : ''}`}>
          {current.length === items.length && <CircleCheck size={11} style={{ marginRight: 4 }} />}
          {current.length} of {items.length} sliced
        </span>
      )}
      {seconds > 0 && (
        <span title="Every piece of every part that is sliced, printed one at a time">
          <b>{durationText(seconds)}</b> of printing{filament > 0 ? (
            <>
              {' '}
              · <b>{grams(filament)}</b> of filament
            </>
          ) : null}
        </span>
      )}
      <button className="btn sm" disabled={busy !== null || !open_.length} title={open_.length ? 'Slices every part that is not sliced yet, or is out of date' : 'Every part is sliced as it is'} onClick={() => void sliceAll()}>
        {busy !== null ? <Loader size={13} className="spin" /> : <Slice size={13} />}
        {busy !== null ? `Slicing ${busy}…` : !open_.length ? 'All sliced' : open_.length === items.length ? 'Slice all' : `Slice the ${open_.length} left`}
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
        <span className="bd-tag" title="OrcaSlicer heats the bed — and, on some printers, sets the first layer's height — for the plate it is told: the one the printer's profile names, else the first this filament is printed on. Put this plate on the printer.">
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
          {SLICER_NAME[result.core ?? 'prusaslicer']}: {w}
        </span>
      ))}
    </div>
  );
}
