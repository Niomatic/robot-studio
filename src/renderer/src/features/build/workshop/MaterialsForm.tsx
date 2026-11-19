import { FlaskConical, Layers, Plus, StickyNote, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BY_THICKNESS, MATERIAL_FIELDS, materialValuesText, sameSlot, slotText, type MaterialSetting } from '@core/materialSettings';
import { PRINT_SUPPORTS } from '@core/printing';
import type { Machine } from '@core/workshop';
import type { PrintSupports } from '@core/types';
import { request, useApp } from '@/state/store';

/** A setting as its form holds it: every field as the text typed for it. */
interface Draft {
  material: string;
  thickness: string;
  source: 'estimated' | 'tested';
  values: Record<string, string>;
  flags: Record<string, boolean | undefined>;
  layer: string;
  walls: string;
  infill: string;
  supports: '' | PrintSupports;
  brim: string;
  profile: string;
  note: string;
}

const blank = (material = ''): Draft => ({ material, thickness: '', source: 'tested', values: {}, flags: {}, layer: '', walls: '', infill: '', supports: '', brim: '', profile: '', note: '' });

function draftOf(s: MaterialSetting): Draft {
  const values: Record<string, string> = {};
  const flags: Record<string, boolean | undefined> = {};
  for (const [k, v] of Object.entries(s.values)) typeof v === 'boolean' ? (flags[k] = v) : (values[k] = String(v));
  const p = s.print ?? {};
  return { material: s.material, thickness: s.thickness_mm !== undefined ? String(s.thickness_mm) : '', source: s.source, values, flags, layer: p.layer_mm !== undefined ? String(p.layer_mm) : '', walls: p.walls !== undefined ? String(p.walls) : '', infill: p.infill !== undefined ? String(Math.round(p.infill * 100)) : '', supports: p.supports ?? '', brim: p.brim_mm !== undefined ? String(p.brim_mm) : '', profile: s.print_profile ?? '', note: s.note ?? '' };
}

const num = (text: string): number | undefined => (text.trim() === '' ? undefined : Number(text.replace(',', '.')));

/** The draft as the server takes it: what is typed, numbers as numbers, nothing for an empty field. */
function settingOf(d: Draft, kind: Machine['kind']) {
  const values: Record<string, number | boolean> = {};
  for (const f of MATERIAL_FIELDS[kind]) {
    if (f.flag ? d.flags[f.key] !== undefined : num(d.values[f.key] ?? '') !== undefined) values[f.key] = f.flag ? d.flags[f.key]! : num(d.values[f.key])!;
  }
  const print = { ...(num(d.layer) !== undefined ? { layer_mm: num(d.layer) } : {}), ...(num(d.walls) !== undefined ? { walls: num(d.walls) } : {}), ...(num(d.infill) !== undefined ? { infill: num(d.infill)! / 100 } : {}), ...(d.supports ? { supports: d.supports } : {}), ...(num(d.brim) !== undefined ? { brim_mm: num(d.brim) } : {}) };
  return { material: d.material.trim(), ...(num(d.thickness) !== undefined ? { thickness_mm: num(d.thickness) } : {}), source: d.source, values, ...(Object.keys(print).length ? { print } : {}), ...(d.profile.trim() ? { print_profile: d.profile.trim() } : {}), note: d.note };
}

/**
 * How a machine works each material (brief 207): a printer's temperatures, flow, fan and the structure its parts start
 * from; a laser's power, speed and passes for each material and sheet; a mill's and a lathe's feeds and speeds. The
 * settings as chips across the top — and the materials it is set up for that have none yet —, the one picked below.
 */
export function MaterialsForm({ machine }: { machine: Machine }) {
  const toast = useApp((s) => s.toast);
  const settings = machine.materialSettings ?? [];
  const fields = MATERIAL_FIELDS[machine.kind];
  const byThickness = BY_THICKNESS.includes(machine.kind);
  const unset = machine.materials.filter((m) => !settings.some((s) => s.material.toLowerCase() === m.toLowerCase()));
  const [draft, setDraft] = useState<Draft>(() => (settings[0] ? draftOf(settings[0]) : blank(unset[0])));
  // The setting the draft is of, by material and thickness: an agent's change shows in the form.
  const picked = settings.find((s) => sameSlot(s, { material: draft.material.trim(), thickness_mm: num(draft.thickness) }));
  useEffect(() => {
    if (picked) setDraft(draftOf(picked));
    // Only when what is kept changes, not while typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const out = settingOf(draft, machine.kind);
  const says = Object.keys(out.values).length > 0 || !!out.print || !!out.print_profile;
  const ready = out.material !== '' && says;
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();

  const save = async () => {
    const saved = await request<Machine>('workshop.setMaterial', { id: machine.id, setting: out });
    if (saved) toast('info', `${machine.name}: ${slotText(out)} saved.`);
  };
  const remove = async () => {
    if (!picked) return;
    const left = await request<Machine>('workshop.removeMaterial', { id: machine.id, material: picked.material, ...(picked.thickness_mm !== undefined ? { thickness_mm: picked.thickness_mm } : {}) });
    if (left) setDraft(blank());
  };

  return (
    <div className="wk-form wk-mat">
      <div className="wk-mat-chips">
        {settings.map((s) => (
          <button key={slotText(s)} className={`wk-mat-chip ${picked === s ? 'on' : ''}`} title={materialValuesText(machine.kind, s)} onClick={() => setDraft(draftOf(s))}>
            <b>{slotText(s)}</b>
            <span className={`wk-mat-src ${s.source}`}>{s.source}</span>
          </button>
        ))}
        {unset.map((m) => (
          <button key={m} className="wk-mat-chip unset" title={`${m}: nothing said yet — the slicer's profile or the machine's own decides`} onClick={() => setDraft(blank(m))}>
            <b>{m}</b>
            <span>not set</span>
          </button>
        ))}
        <button className="wk-mat-chip add" onClick={() => setDraft(blank())}>
          <Plus size={12} /> Material
        </button>
      </div>

      <div className="wk-mat-head">
        <div className="wk-field wk-mat-material">
          <label>
            <FlaskConical size={13} /> Material
          </label>
          <input className="input" list={`wk-mat-${machine.id}`} value={draft.material} placeholder={machine.kind === 'printer' ? 'PETG' : machine.kind === 'laser' ? 'Acrylic' : 'Aluminium 6061'} onChange={(e) => set({ material: e.target.value })} onKeyDown={stop} />
          <datalist id={`wk-mat-${machine.id}`}>
            {machine.materials.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
        {byThickness && (
          <label className="wk-size wk-mat-thick">
            <span>Sheet, mm</span>
            <input className="input num" inputMode="decimal" value={draft.thickness} placeholder="any" title="The thickness this setting is for; empty: every thickness of the material" onChange={(e) => set({ thickness: e.target.value })} onKeyDown={stop} />
          </label>
        )}
        <div className="seg wk-mat-seg" role="radiogroup" aria-label="Where it comes from">
          {(['tested', 'estimated'] as const).map((s) => (
            <button key={s} className={draft.source === s ? 'on' : ''} title={s === 'tested' ? 'Run on this machine, and the parts came out right' : 'A first setting from the maker\'s table or the material\'s data sheet'} onClick={() => set({ source: s })}>
              {s === 'tested' ? 'Tested' : 'Estimated'}
            </button>
          ))}
        </div>
      </div>

      <div className="wk-mat-grid">
        {fields.map((f) =>
          f.flag ? (
            <label key={f.key} className="wk-mat-flag" title={f.what}>
              <input type="checkbox" checked={!!draft.flags[f.key]} ref={(el) => {
                  // Not said yet: neither on nor off.
                  if (el) el.indeterminate = draft.flags[f.key] === undefined;
                }} onChange={(e) => set({ flags: { ...draft.flags, [f.key]: e.target.checked } })} />
              {f.label}
            </label>
          ) : (
            <label key={f.key} className="wk-size" title={f.what}>
              <span>
                {f.label}
                {f.unit ? `, ${f.unit}` : ''}
              </span>
              <input className="input num" inputMode="decimal" value={draft.values[f.key] ?? ''} placeholder={`${f.min}–${f.max}`} onChange={(e) => set({ values: { ...draft.values, [f.key]: e.target.value } })} onKeyDown={stop} />
            </label>
          ),
        )}
      </div>

      {machine.kind === 'printer' && (
        <div className="wk-field">
          <label>
            <Layers size={13} /> Print structure <i>what every part of this material starts from — a part's own settings lie over it</i>
          </label>
          <div className="wk-mat-grid">
            <label className="wk-size">
              <span>Layer, mm</span>
              <input className="input num" inputMode="decimal" value={draft.layer} placeholder="profile" onChange={(e) => set({ layer: e.target.value })} onKeyDown={stop} />
            </label>
            <label className="wk-size">
              <span>Walls</span>
              <input className="input num" inputMode="numeric" value={draft.walls} placeholder="profile" onChange={(e) => set({ walls: e.target.value })} onKeyDown={stop} />
            </label>
            <label className="wk-size">
              <span>Infill, %</span>
              <input className="input num" inputMode="decimal" value={draft.infill} placeholder="profile" onChange={(e) => set({ infill: e.target.value })} onKeyDown={stop} />
            </label>
            <label className="wk-size">
              <span>Brim, mm</span>
              <input className="input num" inputMode="decimal" value={draft.brim} placeholder="profile" onChange={(e) => set({ brim: e.target.value })} onKeyDown={stop} />
            </label>
            <label className="wk-size">
              <span>Supports</span>
              <select className="input" value={draft.supports} onChange={(e) => set({ supports: e.target.value as Draft['supports'] })} onKeyDown={stop}>
                <option value="">Profile</option>
                {PRINT_SUPPORTS.map((s) => (
                  <option key={s} value={s}>
                    {s === 'none' ? 'None' : s === 'bed' ? 'From the bed' : 'Everywhere'}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {machine.slicer && (
            <input className="input" value={draft.profile} placeholder={`Print profile for this material — empty: "${machine.slicer.print}"`} onChange={(e) => set({ profile: e.target.value })} onKeyDown={stop} />
          )}
        </div>
      )}

      <div className="wk-field">
        <label>
          <StickyNote size={13} /> Note
        </label>
        <input className="input" value={draft.note} placeholder="Where it comes from: the maker's table, a test cut, the spool's label" onChange={(e) => set({ note: e.target.value })} onKeyDown={stop} />
      </div>

      <div className="wk-cal-result">
        <FlaskConical size={14} />
        <span>{says ? materialValuesText(machine.kind, out) : machine.kind === 'printer' ? 'Say only what you know: what is left empty is the slicer profile\'s.' : 'Say only what you know: what is left empty is set on the machine as usual.'}</span>
      </div>

      <div className="wk-actions">
        {picked && (
          <button className="btn ghost" onClick={() => void remove()}>
            <Trash2 size={13} /> Remove this setting
          </button>
        )}
        <button className="btn primary" disabled={!ready} onClick={() => void save()}>
          {picked ? 'Save' : `Add ${out.material ? slotText(out) : 'this material'}`}
        </button>
      </div>
    </div>
  );
}
