import { AlertTriangle, CircleCheck, Play, RefreshCw, Settings2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ercGroups, ercRule, ercSourceKey, type ErcViolation } from '@core/schematicErc';
import { schematicSheetOfPart } from '@core/schematicSheets';
import { electricalRole } from '@core/electricalRole';
import { request, useApp, useLookup } from '@/state/store';
import { NavTreeGroup, NavTreeItem } from '@/features/board/navigator/NavTree';
import { ElectricalReviewSection } from '@/features/wiring/ElectricalReviewSection';
import { SchematicErcSettings } from '@/features/wiring/SchematicErcSettings';
import '@/features/wiring/schematicErc.css';

const ago = (time: number) => { const s = Math.round((Date.now() - time) / 1000); return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };
const SECTION = { actuator: 'actuators', battery: 'batteries', module: 'modules' } as const;

/**
 * The schematic's checks: first the design review (brief 196, B), worked out as the design changes; then KiCad's electrical rule
 * check of the whole schematic (brief 166, S2), as the PCB's rule check (brief 158): run when asked, its violations grouped by the
 * rule they break, errors first, each a click away on its page — where the sheet marks it.
 */
export function SchematicErcPanel({ close }: { close(): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const result = useApp((s) => s.erc);
  const running = useApp((s) => s.jobs.find((job) => job.key === 'sch.erc')) ?? null;
  const navigate = useApp((s) => s.setSchematicView);
  const select = useApp((s) => s.select);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const tuned = !!project.ercSettings;
  const current = result && result.projectId === project.id ? result : null;
  const stale = useMemo(() => !!current && current.key !== ercSourceKey(project, lookup), [current, project, lookup]);
  const shown = (current?.violations ?? []).filter((violation) => !violation.excluded);
  const errors = shown.filter((violation) => violation.severity === 'error').length, warnings = shown.length - errors;
  const run = () => { if (!running) void request('sch.erc.run', { projectId: project.id }); };
  // What a finding names is shown where its first part is drawn: its board's page, else its device group.
  const show = (ids: string[]) => {
    const part = ids[0] && project.parts.find((item) => item.id === ids[0]);
    if (!part) return;
    const page = schematicSheetOfPart(project, part.id), role = electricalRole(lookup(part.moduleId));
    if (page && (role === 'component' || role === 'module')) navigate({ section: 'boards', boardId: page.boardId, sheetId: page.sheetId, assemblyId: null });
    else if (role && role !== 'component') navigate({ section: SECTION[role as keyof typeof SECTION], assemblyId: null });
    select([...new Set(ids)]);
    window.setTimeout(() => window.dispatchEvent(new CustomEvent('rs:schematic-focus', { detail: part.id })), 60);
  };
  const go = (violation: ErcViolation) => { setPicked(violation.id); show([...violation.pins.map((pin) => pin.partId), ...violation.parts]); };
  return <aside className="schematic-erc-panel" aria-label="Electrical rule check">
    <header><div><h3>Electrical rule check</h3><small>The design review as you edit; KiCad's check of every page when asked</small></div><span className="schematic-erc-head-tools"><button className={'icon-btn' + (tuned ? ' on' : '')} title={tuned ? 'Rule check settings — this robot has its own' : 'Rule check settings'} aria-label="Rule check settings" onClick={() => setSettings(true)}><Settings2 size={15} /></button><button className="icon-btn" aria-label="Close the rule check" onClick={close}><X size={15} /></button></span></header>
    {settings && <SchematicErcSettings close={() => setSettings(false)} />}
    <div className="schematic-erc-body">
    <ElectricalReviewSection show={show} />
    <h4 className="schematic-erc-section">KiCad's rule check<span>every page of every board</span></h4>
    <div className="schematic-erc-run">
      <button className="btn sm primary" disabled={!!running} onClick={run}>{running ? <RefreshCw size={12} className="spin" /> : <Play size={12} />}{running ? 'Checking…' : current ? 'Run again' : 'Run the check'}</button>
      <span>{running ? running.detail ?? 'KiCad checks the schematic' : current ? `Checked ${ago(current.ranAt)} · ${(current.ms / 1000).toFixed(1)} s · KiCad ${current.version}` : 'Not run yet'}</span>
    </div>
    {current && <div className="schematic-erc-counts"><span className="err"><b>{errors}</b> {errors === 1 ? 'error' : 'errors'}</span><span className="warn"><b>{warnings}</b> {warnings === 1 ? 'warning' : 'warnings'}</span></div>}
    {stale && !running && <div className="schematic-erc-stale" role="status"><AlertTriangle size={13} />The schematic changed since this check: its marks are off the sheet until it is run again.</div>}
    <div className="schematic-erc-list">
      {current && !shown.length && <div className="schematic-erc-clean"><CircleCheck size={22} /><b>No violations</b><span>KiCad found nothing wrong with the schematic.</span></div>}
      {!current && !running && <p className="schematic-erc-empty">KiCad's electrical rule check finds pins on no net that are not flagged, inputs and power inputs nothing drives, pins whose kinds conflict on one net, flags on wired pins and labels that join nothing. Its violations are listed here and marked on their pages.</p>}
      {ercGroups(shown).map((group) => {
        const rule = ercRule(group.rule), first = group.severity === 'error';
        return <NavTreeGroup key={group.rule} label={rule.label} detail={rule.what} tone={`var(--${group.severity === 'error' ? 'err' : 'warn'})`} count={group.violations.length} open={open[group.rule] ?? first} toggle={() => setOpen((now) => ({ ...now, [group.rule]: !(now[group.rule] ?? first) }))}>
          {group.violations.slice(0, 300).map((violation) => <NavTreeItem key={violation.id}>
            <button className={'schematic-erc-row' + (picked === violation.id ? ' on' : '')} onClick={() => go(violation)}>
              <span className={'schematic-erc-dot ' + (violation.severity === 'error' ? 'err' : 'warn')} />
              <span><b>{violation.pins.length ? violation.pins.map((pin) => `${pin.partId}.${pin.pinId}`).join(', ') : violation.parts.join(', ') || rule.label}</b><small>{violation.message}</small></span>
            </button>
          </NavTreeItem>)}
        </NavTreeGroup>;
      })}
    </div>
    </div>
  </aside>;
}
