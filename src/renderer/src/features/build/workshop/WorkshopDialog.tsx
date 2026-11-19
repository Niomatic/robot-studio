import { Disc3, Drill, Layers, Plus, Ruler, Settings2, Slice, Warehouse, X, Zap, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MACHINE_INFO, MACHINE_KINDS, calibrationText, type Machine, type MachineKind } from '@core/workshop';
import { useApp } from '@/state/store';
import { Tabs } from '@/ui/Tabs';
import { CalibrationForm } from './CalibrationForm';
import { MachineForm } from './MachineForm';
import { SlicerForm } from './SlicerForm';
import { useWorkshop } from './useWorkshop';
import './workshop.css';

export const MACHINE_ICON: Record<MachineKind, LucideIcon> = { printer: Layers, laser: Zap, mill: Drill, lathe: Disc3 };

/** A machine's size in a line: "250 × 210 × 220 mm", "Ø180 × 300 mm". */
export const sizeLine = (m: Machine): string => (m.kind === 'lathe' ? `Ø${m.size[0]} × ${m.size[1]} mm` : `${m.size.join(' × ')} mm`);

type Picked = { id: string } | { adding: MachineKind } | null;

/**
 * The workshop (brief 174): the machines this person has — printers, lasers, mills, lathes — each with what it
 * can hold, and a printer's calibration by the gauge. It belongs to this computer and serves every project. The
 * machines on the left, the one that is picked on the right — a printer in three tabs: the machine, its calibration, its slicer.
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
export function WorkshopBody({ start }: { start?: { machine?: string; tab?: 'calibration' | 'slicer' } }) {
  const workshop = useWorkshop();
  const [chosen, setPicked] = useState<Picked>(null);
  const [tab, setTab] = useState<'machine' | 'calibration' | 'slicer'>('machine');

  // Opened on a machine by name; else on the first there is.
  useEffect(() => {
    setPicked(start?.machine ? { id: start.machine } : workshop.machines[0] ? { id: workshop.machines[0].id } : null);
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
            {workshop.machines.map((m) => {
              const Icon = MACHINE_ICON[m.kind];
              return (
                <button key={m.id} className={`wk-item ${machine === m ? 'on' : ''}`} onClick={() => setPicked({ id: m.id })}>
                  <span className="wk-item-icon">
                    <Icon size={15} />
                  </span>
                  <span className="wk-item-text">
                    <b>{m.name}</b>
                    <span>
                      {MACHINE_INFO[m.kind].label} · {sizeLine(m)}
                    </span>
                  </span>
                </button>
              );
            })}
            {!workshop.machines.length && <p className="wk-none">No machine yet. Add the ones you have: the studio then says whether each part fits the machine it is made on.</p>}
            <div className="section-title wk-add-title">Add a machine</div>
            <div className="wk-add">
              {MACHINE_KINDS.map((k) => {
                const Icon = MACHINE_ICON[k];
                return (
                  <button key={k} className={`btn sm ${picked && 'adding' in picked && picked.adding === k ? 'on' : ''}`} onClick={() => (setPicked({ adding: k }), setTab('machine'))}>
                    <Plus size={12} />
                    <Icon size={13} />
                    {MACHINE_INFO[k].label}
                  </button>
                );
              })}
            </div>
          </aside>
          <section className="wk-main">
            {!kind ? (
              <div className="wk-empty">
                <Warehouse size={26} />
                <b>Say what you make parts on.</b>
                <p>A 3D printer with its bed, a laser with its sheet size, a mill, a lathe. An AI agent can add them for you — tell it which machines you have — and gives a printer a first calibration from what is known about it.</p>
              </div>
            ) : (
              <>
                {machine && machine.kind === 'printer' && (
                  <Tabs<'machine' | 'calibration' | 'slicer'>
                    className="wk-tabs"
                    label="This machine"
                    tab={tab}
                    onPick={setTab}
                    tabs={[
                      { id: 'machine' as const, label: 'Machine', icon: <Settings2 size={14} /> },
                      { id: 'calibration' as const, label: 'Calibration', icon: <Ruler size={14} />, title: machine.calibrations.map((c) => `${c.material}: ${calibrationText(c)}`).join('\n') || 'Not calibrated yet' },
                      { id: 'slicer' as const, label: 'Slicer', icon: <Slice size={14} />, title: machine.slicer ? `Sliced with "${machine.slicer.printer}"` : 'No slicer profiles yet' },
                    ]}
                  />
                )}
                {machine && tab === 'calibration' && machine.kind === 'printer' ? (
                  <CalibrationForm key={machine.id} machine={machine} />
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
