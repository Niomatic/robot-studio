import { CircleCheck, Disc3, Drill, FlaskConical, Layers, Link2, Plus, Ruler, Settings2, Slice, Warehouse, X, Zap, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { coreOf, slicerName } from '@core/slicing';
import { slotText } from '@core/materialSettings';
import { MACHINE_INFO, MACHINE_KINDS, calibrationText, type Machine, type MachineKind } from '@core/workshop';
import { useApp, type WorkshopOpen } from '@/state/store';
import { Tabs } from '@/ui/Tabs';
import { CalibrationForm } from './CalibrationForm';
import { MaterialsForm } from './MaterialsForm';
import { MachineArt } from './MachineArt';
import { MachineForm } from './MachineForm';
import { SlicerForm } from './SlicerForm';
import { useWorkshop } from './useWorkshop';
import './workshop.css';

export const MACHINE_ICON: Record<MachineKind, LucideIcon> = { printer: Layers, laser: Zap, mill: Drill, lathe: Disc3 };

/** What each kind of machine makes, in a few words: the line under it where one is added. */
export const MACHINE_LINE: Record<MachineKind, string> = { printer: 'Prints parts from filament', laser: 'Cuts sheet by its outline', mill: 'Cuts parts from a block', lathe: 'Turns round parts' };

/** A machine's size in a line: "250 × 210 × 220 mm", "Ø180 × 300 mm". */
export const sizeLine = (m: Machine): string => (m.kind === 'lathe' ? `Ø${m.size[0]} × ${m.size[1]} mm` : `${m.size.join(' × ')} mm`);

type Picked = { id: string } | { adding: MachineKind } | null;
type Tab = 'machine' | 'calibration' | 'materials' | 'slicer';

/**
 * The workshop (brief 174): the machines this person has — printers, lasers, mills, lathes — each with what it
 * can hold, and a printer's calibration by the gauge. It belongs to this computer and serves every project. The
 * machines on the left, the one that is picked on the right, in tabs: the machine, how it works each material — and for a
 * printer its calibration and its slicer.
 */
export function WorkshopDialog() {
  const open = useApp((s) => s.workshopDialog);
  const setOpen = useApp((s) => s.setWorkshopDialog);
  if (!open) return null;

  // At the top of the page: a dialog inside a floating panel is trapped in that panel's layer.
  return createPortal(
    <div className="backdrop" onMouseDown={() => setOpen(null)} onKeyDown={(e) => e.key === 'Escape' && setOpen(null)}>
      <div className="dialog wk-dialog" role="dialog" aria-label="Workshop" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <Warehouse size={17} />
          <h2>Workshop</h2>
          <span className="wk-head-sub">The machines you make parts on — kept on this computer, for every robot.</span>
          <button className="icon-btn sm" style={{ marginLeft: 'auto' }} title="Close" onClick={() => setOpen(null)}>
            <X size={15} />
          </button>
        </div>
        <WorkshopBody start={open} />
      </div>
    </div>,
    document.body,
  );
}

/**
 * The machines and the one that is picked: the dialog's body, and the Workshop page of Settings (brief 180). `start`
 * names the machine and tab to open on; without one, the first machine there is.
 */
export function WorkshopBody({ start }: { start?: WorkshopOpen }) {
  const workshop = useWorkshop();
  const [chosen, setPicked] = useState<Picked>(null);
  const [tab, setTab] = useState<Tab>('machine');

  // Opened on a machine by name; else on the first there is.
  useEffect(() => {
    setPicked(start?.adding ? { adding: start.adding } : start?.machine ? { id: start.machine } : workshop.machines[0] ? { id: workshop.machines[0].id } : null);
    setTab(start?.tab ?? 'machine');
    // Only when it opens: what is picked afterwards is the person's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);

  // Nothing picked yet while the machines are still on their way: the first one, once they are here.
  const picked: Picked = chosen ?? (workshop.machines[0] ? { id: workshop.machines[0].id } : null);
  const machine = picked && 'id' in picked ? workshop.machines.find((m) => m.id === picked.id) : undefined;
  const kind = machine?.kind ?? (picked && 'adding' in picked ? picked.adding : null);

  return (
    <div className="wk-body">
      <aside className="wk-list">
        <div className="section-title wk-list-title">
          Your machines <span>{workshop.machines.length || ''}</span>
        </div>
        {workshop.machines.map((m) => (
          <button key={m.id} className={`wk-item ${machine === m ? 'on' : ''}`} onClick={() => setPicked({ id: m.id })}>
            <span className="wk-item-art">
              <MachineArt kind={m.kind} size={30} />
            </span>
            <span className="wk-item-text">
              <b>{m.name}</b>
              <span>
                {MACHINE_INFO[m.kind].label} · {sizeLine(m)}
              </span>
            </span>
          </button>
        ))}
        {!workshop.machines.length && <p className="wk-none">None yet. Add the ones you have: the studio then checks that each part fits the machine it is made on.</p>}
        <div className="section-title wk-add-title">Add a machine</div>
        <div className="wk-add">
          {MACHINE_KINDS.map((k) => (
            <button key={k} className={`wk-add-card ${picked && 'adding' in picked && picked.adding === k ? 'on' : ''}`} title={`Add a ${MACHINE_INFO[k].label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}`} onClick={() => (setPicked({ adding: k }), setTab('machine'))}>
              <Plus size={12} className="wk-add-plus" />
              <MachineArt kind={k} size={38} />
              <b>{MACHINE_INFO[k].label}</b>
              <i>{MACHINE_LINE[k]}</i>
            </button>
          ))}
        </div>
      </aside>
      <section className="wk-main">
        {!kind ? (
          <div className="wk-empty">
            <div className="wk-empty-art">
              {MACHINE_KINDS.map((k) => (
                <MachineArt key={k} kind={k} size={56} />
              ))}
            </div>
            <b>Say what you make parts on.</b>
            <p>A 3D printer with its bed, a laser with its sheet size, a mill, a lathe. An AI agent can add them for you — tell it which machines you have — and gives a printer a first calibration from what is known about it.</p>
          </div>
        ) : (
          <>
            <MachineHero kind={kind} machine={machine} />
            {machine && (
              <Tabs<Tab>
                className="wk-tabs"
                label="This machine"
                tab={tab}
                onPick={setTab}
                tabs={[
                  { id: 'machine' as const, label: 'Machine', icon: <Settings2 size={14} /> },
                  ...(machine.kind === 'printer' ? [{ id: 'calibration' as const, label: 'Calibration', icon: <Ruler size={14} />, title: machine.calibrations.map((c) => `${c.material}: ${calibrationText(c)}`).join('\n') || 'Not calibrated yet' }] : []),
                  { id: 'materials' as const, label: 'Materials', icon: <FlaskConical size={14} />, title: (machine.materialSettings ?? []).map(slotText).join(', ') || 'No material set up yet' },
                  ...(machine.kind === 'printer' ? [{ id: 'slicer' as const, label: 'Slicer', icon: <Slice size={14} />, title: machine.slicer ? `Sliced with "${machine.slicer.printer}"` : 'No slicer profiles yet' }] : []),
                ]}
              />
            )}
            {machine && tab === 'calibration' && machine.kind === 'printer' ? (
              <CalibrationForm key={machine.id} machine={machine} />
            ) : machine && tab === 'materials' ? (
              <MaterialsForm key={machine.id} machine={machine} />
            ) : machine && tab === 'slicer' && machine.kind === 'printer' ? (
              <SlicerForm key={machine.id} machine={machine} />
            ) : (
              <MachineForm key={machine?.id ?? `new-${kind}`} kind={kind} machine={machine} onSaved={(id) => setPicked({ id })} onRemoved={() => setPicked(null)} />
            )}
          </>
        )}
      </section>
    </div>
  );
}

/** The machine at the top of its tabs: its picture, what it is, and in a few marks where it stands — calibrated, sliced for, reached. */
function MachineHero({ kind, machine }: { kind: MachineKind; machine?: Machine }) {
  const printer = machine?.kind === 'printer';
  return (
    <header className="wk-hero">
      <span className="wk-hero-art">
        <MachineArt kind={kind} size={58} />
      </span>
      <span className="wk-hero-text">
        <span className="wk-hero-kind">{MACHINE_INFO[kind].label}</span>
        <b>{machine ? machine.name : `A new ${MACHINE_INFO[kind].label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}`}</b>
        <i>{machine ? [machine.model, sizeLine(machine), machine.nozzle_mm ? `${machine.nozzle_mm} mm nozzle` : '', machine.kerf_mm ? `kerf ${machine.kerf_mm} mm` : ''].filter(Boolean).join(' · ') : `${MACHINE_LINE[kind]}. Say what it holds, and the studio checks every part fits it.`}</i>
        {machine && printer && (
          <span className="wk-hero-marks">
            <Mark on={machine.calibrations.length > 0} icon={<Ruler size={12} />} text={machine.calibrations.length ? `Calibrated · ${machine.calibrations.map((c) => c.material).join(', ')}` : 'Not calibrated'} />
            <Mark on={!!machine.slicer} icon={<Slice size={12} />} text={machine.slicer ? `${slicerName(coreOf(machine.slicer))} profiles` : 'Generic profile'} />
            <Mark on={!!machine.link} icon={<Link2 size={12} />} text={machine.link ? 'Linked — files reach it' : 'No link to it'} />
            <MaterialsMark machine={machine} />
          </span>
        )}
        {machine && !printer && (
          <span className="wk-hero-marks">
            <MaterialsMark machine={machine} />
          </span>
        )}
      </span>
    </header>
  );
}

/** Which materials it is set up to work, by a setting of its own for each (brief 207). */
const MaterialsMark = ({ machine }: { machine: Machine }) => (
  <Mark on={!!machine.materialSettings?.length} icon={<FlaskConical size={12} />} text={machine.materialSettings?.length ? `Materials · ${machine.materialSettings.map(slotText).join(', ')}` : 'No material settings'} />
);

const Mark = ({ on, icon, text }: { on: boolean; icon: ReactNode; text: string }) => (
  <span className={`wk-mark ${on ? 'on' : ''}`}>
    {on ? <CircleCheck size={12} /> : icon}
    {text}
  </span>
);
