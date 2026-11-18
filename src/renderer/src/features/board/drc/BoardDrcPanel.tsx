import { useEffect, useState } from 'react';
import { AlertOctagon, AlertTriangle, CircleCheck, Eye, EyeOff, Play, RefreshCw, X } from 'lucide-react';
import { drcGroups, drcMeasure, drcRule, type PcbDrcResult, type PcbDrcViolation } from '@core/pcbDrc';
import type { Issue } from '@core/types';
import { NavTreeGroup, NavTreeItem } from '../navigator/NavTree';
import './drc.css';

export interface DrcFilter { errors: boolean; warnings: boolean; board: boolean }

interface Props {
  result: (PcbDrcResult & { stale: boolean }) | null;
  /** The checks that run as the board is edited (diagnostics): copper against the rules, without KiCad's full run. */
  live: Issue[];
  running: { detail?: string } | null;
  filter: DrcFilter; setFilter(filter: DrcFilter): void;
  selected: string | null;
  pick(violation: PcbDrcViolation): void;
  pickLive(issue: Issue): void;
  run(): void; close(): void;
}

const ago = (time: number) => { const s = Math.round((Date.now() - time) / 1000); return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };

/**
 * The design-rule check of the board (brief 158), as Altium's Messages and Rules and Violations panels: KiCad's full
 * check run when asked, its violations grouped by the rule they break — errors first — each a click away on the board;
 * and above them what the board's own checks say while it is edited.
 */
export function BoardDrcPanel({ result, live, running, filter, setFilter, selected, pick, pickLive, run, close }: Props) {
  const shown = (result?.violations ?? []).filter((violation) => !violation.excluded);
  const errors = shown.filter((violation) => violation.severity === 'error').length, warnings = shown.length - errors;
  const groups = drcGroups(shown.filter((violation) => violation.severity === 'error' ? filter.errors : filter.warnings));
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const pickedRule = shown.find((violation) => violation.id === selected)?.rule;
  useEffect(() => { if (pickedRule) setOpen((current) => current[pickedRule] ? current : { ...current, [pickedRule]: true }); }, [pickedRule]);
  const isOpen = (key: string, fallback: boolean) => open[key] ?? fallback;
  const toggle = (key: string, fallback: boolean) => setOpen((current) => ({ ...current, [key]: !(current[key] ?? fallback) }));
  return <aside className="pcb-context pcb-drc-panel" aria-label="Rule check">
    <header><h3>Rule check</h3><button className="icon-btn" aria-label="Close Rule check" onClick={close}><X size={15} /></button></header>
    <div className="pcb-drc-summary">
      <button className={'pcb-drc-count err' + (filter.errors ? ' on' : '')} aria-pressed={filter.errors} title={filter.errors ? 'Hide errors' : 'Show errors'} onClick={() => setFilter({ ...filter, errors: !filter.errors })}><AlertOctagon size={14} /><b>{result ? errors : '—'}</b><span>Errors</span></button>
      <button className={'pcb-drc-count warn' + (filter.warnings ? ' on' : '')} aria-pressed={filter.warnings} title={filter.warnings ? 'Hide warnings' : 'Show warnings'} onClick={() => setFilter({ ...filter, warnings: !filter.warnings })}><AlertTriangle size={14} /><b>{result ? warnings : '—'}</b><span>Warnings</span></button>
      <button className={'pcb-drc-count board' + (filter.board ? ' on' : '')} aria-pressed={filter.board} title={filter.board ? 'Take the marks off the board' : 'Mark the violations on the board'} onClick={() => setFilter({ ...filter, board: !filter.board })}>{filter.board ? <Eye size={14} /> : <EyeOff size={14} />}<b>{filter.board ? 'On' : 'Off'}</b><span>On the board</span></button>
    </div>
    <div className="pcb-drc-run">
      <button className="btn sm primary" disabled={!!running} onClick={run}>{running ? <RefreshCw size={12} className="spin" /> : <Play size={12} />}{running ? 'Checking…' : result ? 'Run again' : 'Run rule check'}</button>
      <span className="pcb-drc-when">{running ? running.detail ?? 'KiCad checks the board' : result ? `Checked ${ago(result.ranAt)} · ${(result.ms / 1000).toFixed(1)} s${result.rebuilt ? ' · regions rebuilt first' : ''}` : 'KiCad checks every rule of this board.'}</span>
    </div>
    {result?.stale && !running && <div className="pcb-drc-stale" role="status"><AlertTriangle size={13} />The board changed since this check. Its marks may no longer fit — run it again.</div>}
    <div className="pcb-context-scroll pcb-drc-list">
      {/* Until KiCad's check is run again, the board's own checks are what is known now; a fresh check says it all. */}
      {live.length > 0 && (!result || result.stale) && <NavTreeGroup label="As you edit" detail="The board's own checks, kept current" tone="var(--err)" count={live.length} open={isOpen('live', true)} toggle={() => toggle('live', true)}>
        {live.map((issue, index) => <NavTreeItem key={issue.code + index}><button className="pcb-drc-row" onClick={() => pickLive(issue)}><span className="pcb-drc-dot err" /><span><b>{issue.message.replace(/^[^:]+: /, '')}</b></span></button></NavTreeItem>)}
      </NavTreeGroup>}
      {result && !shown.length && <div className="pcb-drc-clean"><CircleCheck size={22} /><b>No violations</b><span>KiCad found nothing wrong with this board.</span></div>}
      {!result && !running && <p className="pcb-zone-empty">Run the rule check to see clearances, shorts, unconnected pads, widths, holes, courtyards, keepouts, silkscreen and mask checked by KiCad — on this list and on the board.</p>}
      {groups.map((group) => <NavTreeGroup key={group.rule} label={drcRule(group.rule).label} detail={drcRule(group.rule).what} tone={`var(--${group.severity === 'error' ? 'err' : 'warn'})`} count={group.violations.length} open={isOpen(group.rule, groups.length <= 3)} toggle={() => toggle(group.rule, groups.length <= 3)}>
        {group.violations.slice(0, 300).map((violation) => <NavTreeItem key={violation.id}><button className={'pcb-drc-row' + (violation.id === selected ? ' on' : '')} aria-current={violation.id === selected} onClick={() => pick(violation)}>
          <span className={'pcb-drc-dot ' + (violation.severity === 'error' ? 'err' : 'warn')} />
          <span><b>{drcMeasure(violation.message) ?? violation.message.replace(/\s*\([^)]*\)\s*$/, '')}</b><small>{violation.items.map((item) => item.description.replace(/\s+on (F|B|In\d+)\.Cu\b/, (_m, layer) => ` · ${layer === 'F' ? 'top' : layer === 'B' ? 'bottom' : layer.replace('In', 'inner ')}`)).join('  ↔  ')}</small></span>
        </button></NavTreeItem>)}
        {group.violations.length > 300 && <NavTreeItem><span className="pcb-drc-more">{group.violations.length - 300} more</span></NavTreeItem>}
      </NavTreeGroup>)}
    </div>
    <footer className="pcb-drc-footer">KiCad {result?.version ?? '10.0.8'} · the board's rules, net classes and regions · excluded findings are not shown</footer>
  </aside>;
}
