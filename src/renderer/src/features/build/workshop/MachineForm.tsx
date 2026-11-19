import { Box, Cpu, Factory, Package, StickyNote, Tag, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FIRMWARES, type Firmware } from '@core/slicing';
import { MACHINE_INFO, type Machine, type MachineKind } from '@core/workshop';
import { request, useApp } from '@/state/store';

/** A machine as its form holds it: every field as the text typed for it. */
interface Draft {
  name: string;
  model: string;
  size: string[];
  nozzle: string;
  kerf: string;
  materials: string;
  note: string;
  firmware: string;
}

const draftOf = (kind: MachineKind, m?: Machine): Draft => ({
  name: m?.name ?? '',
  model: m?.model ?? '',
  size: MACHINE_INFO[kind].size.map((_, i) => (m ? String(m.size[i]) : '')),
  nozzle: m?.nozzle_mm ? String(m.nozzle_mm) : '',
  kerf: m?.kerf_mm ? String(m.kerf_mm) : '',
  materials: m?.materials.join(', ') ?? '',
  note: m?.note ?? '',
  firmware: m?.firmware ?? '',
});

const number = (text: string) => Number(text.replace(',', '.'));
/** A common size of each kind, shown as a hint in an empty field — never filled in for the person. */
const HINT: Record<MachineKind, string[]> = { printer: ['220', '220', '250'], laser: ['600', '400', '8'], mill: ['300', '200', '80'], lathe: ['180', '300'] };

/**
 * One machine of the workshop: what it is called, what it can hold, and what it is set up for. A new machine
 * is saved by its first Save; nothing here is guessed for the person — the hints in empty fields are examples.
 */
export function MachineForm({ kind, machine, onSaved, onRemoved }: { kind: MachineKind; machine?: Machine; onSaved(id: string): void; onRemoved(): void }) {
  const toast = useApp((s) => s.toast);
  const info = MACHINE_INFO[kind];
  const [draft, setDraft] = useState(() => draftOf(kind, machine));
  // Another machine, or this one changed by an agent: the form shows what is kept.
  useEffect(() => setDraft(draftOf(kind, machine)), [kind, machine]);
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const size = draft.size.map(number);
  const ready = draft.name.trim() !== '' && size.every((n) => Number.isFinite(n) && n > 0);
  const changed = JSON.stringify(draft) !== JSON.stringify(draftOf(kind, machine));

  const save = async () => {
    const saved = await request<Machine>('workshop.setMachine', {
      ...(machine ? { id: machine.id } : {}),
      kind,
      name: draft.name,
      model: draft.model,
      size,
      ...(kind === 'printer' ? { nozzle_mm: draft.nozzle.trim() ? number(draft.nozzle) : null, firmware: draft.firmware || null } : {}),
      ...(kind === 'laser' ? { kerf_mm: draft.kerf.trim() ? number(draft.kerf) : null } : {}),
      materials: draft.materials.split(',').map((m) => m.trim()).filter(Boolean),
      note: draft.note,
    });
    if (saved) {
      toast('info', machine ? `${saved.name} saved.` : `${saved.name} is in the workshop.`);
      onSaved(saved.id);
    }
  };
  const remove = async () => {
    if (!machine) return;
    const gone = await request<{ name: string }>('workshop.removeMachine', { id: machine.id });
    if (gone) onRemoved();
  };
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();

  return (
    <div className="wk-form">
      <div className="wk-field">
        <label>
          <Tag size={13} /> Name
        </label>
        <input className="input" autoFocus={!machine} value={draft.name} placeholder={kind === 'printer' ? 'What you call it: "Prusa MK4"' : `What you call it`} onChange={(e) => set({ name: e.target.value })} onKeyDown={stop} />
      </div>
      <div className="wk-field">
        <label>
          <Factory size={13} /> Maker and model
        </label>
        <input className="input" value={draft.model} placeholder="As written on it" onChange={(e) => set({ model: e.target.value })} onKeyDown={stop} />
      </div>
      <div className="wk-field">
        <label>
          <Box size={13} /> What it holds <i>mm — {info.sizeHelp}</i>
        </label>
        <div className="wk-sizes">
          {info.size.map((label, i) => (
            <label key={label} className="wk-size">
              <span>{label}</span>
              <input className="input num" inputMode="decimal" value={draft.size[i]} placeholder={HINT[kind][i]} onChange={(e) => set({ size: draft.size.map((s, k) => (k === i ? e.target.value : s)) })} onKeyDown={stop} />
            </label>
          ))}
          {kind === 'printer' && (
            <label className="wk-size">
              <span>Nozzle</span>
              <input className="input num" inputMode="decimal" value={draft.nozzle} placeholder="0.4" onChange={(e) => set({ nozzle: e.target.value })} onKeyDown={stop} />
            </label>
          )}
          {kind === 'laser' && (
            <label className="wk-size">
              <span>Kerf</span>
              <input className="input num" inputMode="decimal" value={draft.kerf} placeholder="0.2" onChange={(e) => set({ kerf: e.target.value })} onKeyDown={stop} />
            </label>
          )}
        </div>
      </div>
      <div className="wk-field">
        <label>
          <Package size={13} /> Materials <i>what it is set up for, with commas between</i>
        </label>
        <input className="input" value={draft.materials} placeholder={kind === 'printer' ? 'PETG, PLA, TPU' : kind === 'laser' ? 'Acrylic 3 mm, Plywood 4 mm' : 'Aluminium 6061, POM'} onChange={(e) => set({ materials: e.target.value })} onKeyDown={stop} />
      </div>
      {kind === 'printer' && (
        <div className="wk-field">
          <label>
            <Cpu size={13} /> Firmware <i>the dialect of G-code it is given when it is sliced for without its maker's profiles</i>
          </label>
          <select className="input" value={draft.firmware} onChange={(e) => set({ firmware: e.target.value })} onKeyDown={stop}>
            <option value="">Not said — Marlin, which most printers run</option>
            {(Object.keys(FIRMWARES) as Firmware[]).map((f) => (
              <option key={f} value={f}>
                {FIRMWARES[f].label}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="wk-field">
        <label>
          <StickyNote size={13} /> Note
        </label>
        <input className="input" value={draft.note} placeholder="Anything else: an enclosure, where its numbers came from" onChange={(e) => set({ note: e.target.value })} onKeyDown={stop} />
      </div>
      <div className="wk-actions">
        {machine && (
          <button className="btn ghost" title="Take it out of the workshop, with its calibrations" onClick={() => void remove()}>
            <Trash2 size={13} /> Remove
          </button>
        )}
        <button className="btn primary" disabled={!ready || (!!machine && !changed)} onClick={() => void save()}>
          {machine ? 'Save' : `Add this ${info.label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}`}
        </button>
      </div>
    </div>
  );
}
