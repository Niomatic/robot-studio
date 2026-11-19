import { CircleCheck, Loader, Slice, TriangleAlert, Warehouse } from 'lucide-react';
import { useMemo, useState } from 'react';
import { makePlan } from '@core/build';
import { buildBom } from '@core/checks';
import { printText } from '@core/printing';
import { SHOP_INFO } from '@core/shops';
import type { ModuleDef } from '@core/types';
import { MACHINE_INFO, fitOf, machineFor, type Machine } from '@core/workshop';
import { SimulateButton, SliceLine, sliceNow, useSliceOf } from '@/features/build/workshop/SliceBar';
import { MACHINE_ICON, WorkshopDialog, sizeLine } from '@/features/build/workshop/WorkshopDialog';
import { useSlicer } from '@/features/build/workshop/useSlicer';
import { useWorkshop } from '@/features/build/workshop/useWorkshop';
import { useApp, useLookup } from '@/state/store';
import { Block } from '../blocks';
import '@/features/build/build.css';

type Item = ReturnType<typeof makePlan>['make'][number]['items'][number];

/** "Laser cutter" in a sentence is "laser cutter"; "3D printer" stays as it is. */
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/**
 * Making this part here (brief 201): the machine of the workshop it is made on, whether it fits it, and — for a printed part — its slice,
 * made by the slicer, and the way to the printer, as the Build place's Make sheet has them for every part. Nothing is made
 * here that the Build place does not make: the same plan, the same slice, the same hand-over.
 */
export function MakeIt({ def }: { def: ModuleDef }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const workshop = useWorkshop();
  const open = useApp((s) => s.setWorkshopDialog);
  const dialog = useApp((s) => s.workshopDialog);
  // This part as the Make sheet tells it: its shop, how many, its box, its print settings, the files it has.
  const group = useMemo(() => makePlan(buildBom(project, lookup).filter((l) => l.moduleId === def.id), lookup).make[0], [project, lookup, def.id]);
  const item = group?.items[0];
  if (!group || !item || group.shop === 'pcb' || group.shop === 'other') return null;
  const machine = machineFor(workshop, group.shop);
  const kind = (Object.keys(MACHINE_INFO) as Machine['kind'][]).find((k) => MACHINE_INFO[k].shops.includes(group.shop));
  const fit = machine && item.size_mm ? fitOf(item.size_mm, machine, item.print?.down) : undefined;
  const Icon = machine ? MACHINE_ICON[machine.kind] : Warehouse;

  return (
    <Block title="Make it" right={SHOP_INFO[group.shop].label}>
      {machine ? (
        <div className="dt-machine">
          <span className="ico">
            <Icon size={16} />
          </span>
          <span className="grow">
            <b>{machine.name}</b>
            <i>{sizeLine(machine)}</i>
          </span>
          <button className="btn ghost sm" title="The machines of your workshop, their calibration and the slicer's profiles" onClick={() => open({ machine: machine.id })}>
            Workshop…
          </button>
        </div>
      ) : (
        <div className="dt-machine none">
          <span className="ico">
            <Warehouse size={16} />
          </span>
          <span className="grow">
            <b>No {kind ? lowerFirst(MACHINE_INFO[kind].label) : 'machine'} in your workshop</b>
            <i>Add yours: it is checked that this part fits it{group.shop === '3d-print' ? ', and the part is sliced and sent to it from here' : ''}.</i>
          </span>
          <button className="btn sm" onClick={() => open({})}>
            Set it up…
          </button>
        </div>
      )}
      {fit && (
        <p className={`dt-fitline ${fit.fits}`}>
          {fit.fits === 'yes' ? <CircleCheck size={13} /> : <TriangleAlert size={13} />}
          {fit.fits === 'yes' ? `It fits ${machine!.name}${item.print?.down ? ' as it is printed' : ''}.` : fit.text}
        </p>
      )}
      {item.print && <p className="dt-printline">Printed {printText(item.print)}</p>}
      {machine?.kind === 'printer' && <Slicing item={item} machine={machine} />}
      {dialog && <WorkshopDialog />}
    </Block>
  );
}

/** A printed part against its printer: the slice there is of it and the way to the printer, or the one thing that is missing. */
function Slicing({ item, machine }: { item: Item; machine: Machine }) {
  const slicer = useSlicer();
  const open = useApp((s) => s.setWorkshopDialog);
  const { why, result, stale } = useSliceOf(item, machine);
  const [busy, setBusy] = useState(false);
  if (!slicer.known) return null;
  if (why) {
    return (
      <div className="dt-slice none">
        <Slice size={14} />
        <span className="grow">{why}.</span>
        {item.formats.includes('stl') && (
          <button className="btn sm" onClick={() => open({ machine: machine.id, tab: 'slicer' })}>
            Set it up…
          </button>
        )}
      </div>
    );
  }
  const slice = async () => {
    setBusy(true);
    await sliceNow(item.moduleId, machine);
    setBusy(false);
  };
  return (
    <>
      {result && <SliceLine item={item} result={result} stale={stale} machine={machine} />}
      <div className="dt-slice">
        <button className={`btn sm ${result && !stale ? '' : 'primary'}`} disabled={busy} title={`Slices it for ${machine.name}: print time, filament and the G-code`} onClick={() => void slice()}>
          {busy ? <Loader size={13} className="spin" /> : <Slice size={13} />}
          {busy ? 'Slicing…' : result ? 'Slice again' : 'Slice'}
        </button>
        {result && <SimulateButton moduleId={item.moduleId} machine={result.machine} />}
        {!machine.link && <span className="hint">To send it from here, say how files reach {machine.name}: Workshop → Slicer.</span>}
      </div>
    </>
  );
}
