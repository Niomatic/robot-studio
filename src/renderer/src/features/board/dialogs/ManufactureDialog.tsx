import { Download, FolderOpen, Loader, RefreshCw, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { projectBoards } from '@core/boards';
import type { PcbEngineeringReport } from '@core/pcbEngineering';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { boardDownloads, boardDownloadUrl, boardJobResult, boardStrings, type BoardJobKind } from '../boardJobs';
import { useBoardJobs } from '../useBoardJobs';
import { PcbModal } from './PcbModal';

interface Props { projectId: string; boardId: string; initial: BoardJobKind; close(): void }
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** Native findings keep their native coordinates; this dialog never edits or approves the PCB. */
export function ManufactureDialog({ projectId, boardId, initial, close }: Props) {
  const [tab, setTab] = useState(initial), [format, setFormat] = useState<'step' | 'glb'>('step');
  const [revealError, setRevealError] = useState('');
  const checkStarted = useRef(false), active = useRef(true);
  const { state, native, statusError, valid, stale, running, refreshStatus, start, cancel, cancelRunning, export: generate } = useBoardJobs({ projectId, boardId });
  const info = useApp((value) => value.info), project = useApp((value) => value.project);
  const title = project?.id === projectId ? projectBoards(project).find((board) => board.id === boardId)?.name ?? boardId : boardId;
  const busy = state.pending || state.job?.status === 'running';
  const available = native?.available === true && native.supported === true;
  const capability = native && object(native) && object((native as unknown as Record<string, unknown>).componentModels) ? (native as unknown as { componentModels: Record<string, unknown> }).componentModels : undefined;
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => {
    if (initial !== 'drc' || checkStarted.current || !available || !valid || state.pending) return;
    checkStarted.current = true;
    if (!running) void start('drc');
  }, [initial, available, valid, state.pending, running, start]);
  const result = boardJobResult(state), folder = state.job?.folder ?? state.artifact?.folder;
  const source = state.job?.source ?? state.artifact?.source;
  const warnings = boardStrings(result?.warnings);
  const downloads = boardDownloads(result, state.artifact?.folder);
  for (const [key, label] of [['ercPath', 'Carrier ERC report'], ['sourceErcPath', 'Whole-system ERC report'], ['engineeringPath', 'Engineering report']]) if (typeof result?.[key] === 'string' && !downloads.some((file) => file.path === result[key])) downloads.push({ path: result[key] as string, label });
  const reveal = async () => {
    if (!folder || !info?.desktop) return;
    try { await client.call('exports.reveal', { path: folder }); }
    catch (error) { if (active.current) setRevealError(error instanceof Error ? error.message : String(error)); }
  };
  return <PcbModal title="Manufacture & verify" description={`${title} · ${boardId}`} close={close}>
    <div className="pcb-dialog-body">
      <div className="pcb-job-tabs" role="tablist" aria-label="PCB output">
        {([['drc', 'Rule check'], ['fabrication', 'Fabrication files'], ['model', '3D model']] as const).map(([id, label]) => <button type="button" role="tab" aria-selected={tab === id} className={'btn ' + (tab === id ? 'primary' : '')} key={id} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      <div className="pcb-job-native"><span>{available ? `KiCad ${native?.version ?? ''} · native engine available` : native ? native.error ?? 'Native KiCad is unavailable. Local Gerber and KiCad source export remain available.' : statusError ? 'Native engine status is unavailable.' : 'Checking the native KiCad engine…'}</span><button type="button" className="icon-btn" title="Refresh native tool status" aria-label="Refresh native tool status" onClick={refreshStatus}><RefreshCw size={14} /></button></div>
      {capability?.supported === false && <p className="pcb-form-error">Component model placement is unavailable: {typeof capability.reason === 'string' ? capability.reason : 'This KiCad version has not been verified for attached component models.'}</p>}
      {statusError && <p className="pcb-form-error" role="alert">{statusError}</p>}
      {tab === 'drc' && <p className="pcb-note">Run KiCad DRC on this board’s actual copper, holes and configured rules. A completed check is separate from fabrication approval.</p>}
      {tab === 'fabrication' && <p className="pcb-note">Generate Gerber copper/mask/silkscreen/outline layers, Excellon drills, BOM, placements and stackup. Review the findings and the fabricator’s requirements before ordering.</p>}
      {tab === 'model' && <><label className="pcb-field"><span>Model format</span><select value={format} onChange={(event) => setFormat(event.target.value as 'step' | 'glb')}><option value="step">STEP · mechanical CAD</option><option value="glb">GLB · 3D interchange</option></select></label><p className="pcb-note">Native geometry includes the shared board, copper, holes and attached allowlisted component assets. Vendor, nominal-library and dimensioned-envelope accuracy limits remain in the model notes and portable package.</p></>}
      <div className="pcb-job-actions"><button data-autofocus type="button" className="btn primary" disabled={!valid || !available || busy || !!running} onClick={() => void start(tab, format)}>{busy ? <Loader size={14} className="spin" /> : <Download size={14} />}{tab === 'drc' ? 'Run native DRC' : tab === 'fabrication' ? 'Generate native files' : `Export ${format.toUpperCase()}`}</button>{state.job?.status === 'running' && <button type="button" className="btn" onClick={() => void cancel()}><Square size={12} />Cancel job</button>}</div>
      {running && (running.source.boardId !== boardId || running.source.projectId !== projectId) && <div className="pcb-job-actions"><p className="pcb-note">A KiCad job is running for {running.source.boardId}{running.source.projectId !== projectId ? ' in another project' : ''}. It must finish before another can start.</p><button type="button" className="btn" onClick={() => void cancelRunning()}>Cancel running KiCad job</button></div>}
      {!valid && <p className="pcb-form-error" role="alert">The project, active board or connection changed. Reopen this dialog on the current board.</p>}
      <details className="pcb-job-fallback"><summary>Local export & KiCad source</summary><p className="pcb-note">These exports use the local tscircuit adapter. They do not run native KiCad DRC.</p><div className="pcb-job-actions"><button type="button" className="btn" disabled={!valid || busy || !!running} onClick={() => void generate('local')}>Local Gerber ZIP</button><button type="button" className="btn" disabled={!valid || busy || !!running} onClick={() => void generate('kicad')}>KiCad board & project</button></div></details>
      {state.pending && <p className="pcb-note" role="status">Preparing the board snapshot…</p>}
      {state.job && <section className="pcb-job-status" aria-live="polite"><strong>{state.job.kind === 'drc' ? 'Native DRC' : state.job.kind === 'model' ? 'Native 3D model' : 'Native fabrication'} · {state.job.status}</strong><span>Job {state.job.id}</span></section>}
      {source && <p className="pcb-note">Source: {source.boardId} · revision {source.revision}{stale ? ' · STALE — the design or library has changed; run again.' : ''}</p>}
      {(state.error || state.job?.error || revealError) && <p className="pcb-form-error" role="alert">{state.error || state.job?.error || revealError}</p>}
      {result && <>
        <p className={result.ok === false || stale ? 'pcb-form-error' : 'pcb-note'}>{stale ? 'These files belong to an earlier snapshot. Downloads are disabled until a new run.' : result.ok === false ? 'One or more verification gates are blocked. Review the diagnostics before ordering.' : result.ok === true ? 'The reported checks passed for this snapshot. Physical validation and fabrication review remain required.' : 'Files generated for engineering review.'}</p>
        {object(result.readiness) && <Readiness value={result.readiness} />}
        {object(result.engineering) && <EngineeringReport value={result.engineering as Partial<PcbEngineeringReport>} />}
        {warnings.length > 0 && <ul className="pcb-job-warnings">{warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul>}
        {typeof result.coordinates === 'string' && <p className="pcb-note">{result.coordinates}. These are native coordinates, not editor positions.</p>}
        {([['findings', 'Native DRC'], ['ercFindings', 'Carrier ERC'], ['sourceErcFindings', 'Whole-system ERC']] as const).map(([key, label]) => <Findings key={key} label={label} items={result[key]} />)}
        <div className="pcb-job-downloads">{downloads.map((file) => {
          const href = info && !stale ? boardDownloadUrl(info.port, file.path) : undefined;
          return href ? <a className="btn" key={file.path} href={href} download><Download size={13} />{file.label}</a> : <button className="btn" type="button" key={file.path} disabled>{file.label}</button>;
        })}{info?.desktop && folder && <button type="button" className="btn" disabled={stale} onClick={() => void reveal()}><FolderOpen size={13} />Open output folder</button>}</div>
      </>}
    </div><footer><p className="pcb-note">Closing this dialog keeps the job ID; reopen it to follow a running job.</p><button type="button" className="btn" onClick={close}>Close</button></footer>
  </PcbModal>;
}

function Readiness({ value }: { value: Record<string, unknown> }) {
  const checks = Array.isArray(value.checks) ? value.checks.filter(object) : [];
  const issues = Array.isArray(value.issues) ? value.issues.filter(object) : [];
  return <section><h3>Readiness gates</h3><table className="pcb-table"><tbody>{([['processReady', 'Fabrication process checks'], ['electricalReady', 'Electrical checks'], ['hardwareValidated', 'Physical hardware validation']] as const).map(([key, label]) => <tr key={key}><th>{label}</th><td>{value[key] === true ? 'Passed' : value[key] === false ? key === 'hardwareValidated' ? 'Not physically validated' : 'Blocked' : 'Not reported'}</td></tr>)}</tbody></table>{checks.length > 0 && <ul className="pcb-job-warnings">{checks.map((check, i) => <li key={i}><strong>{check.passed === true ? 'Pass' : 'Blocked'} · {typeof check.id === 'string' ? check.id : 'Check'}</strong>{typeof check.message === 'string' ? ` — ${check.message}` : ''}</li>)}</ul>}{issues.length > 0 && <ul className="pcb-job-warnings">{issues.map((issue, i) => <li key={i}><strong>{text(issue.severity)} · {text(issue.code)}</strong> — {text(issue.message)}</li>)}</ul>}<p className="pcb-note">Calculation and process checks are separate from physical hardware validation; they are not fabrication certification.</p>{boardStrings(value.limitations).map((line, i) => <p className="pcb-note" key={i}>{line}</p>)}</section>;
}

const finite = (value: unknown, digits = 3) => typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—';
const text = (value: unknown) => typeof value === 'string' ? value : '—';
function EngineeringReport({ value }: { value: Partial<PcbEngineeringReport> }) {
  const checks = Array.isArray(value.checks) ? value.checks.filter(object) : [], issues = Array.isArray(value.issues) ? value.issues.filter(object) : [];
  return <section><h3>Engineering screen · {value.ok === true ? 'passed calculations' : 'review blockers'}</h3>{object(value.summary) && <p className="pcb-note">{finite(value.summary.rated, 0)} rated elements · {finite(value.summary.unrated, 0)} unrated · {finite(value.summary.failed, 0)} failed. Full declared rail current is checked for each element; no inferred sharing.</p>}{issues.length > 0 && <ul className="pcb-job-warnings">{issues.map((issue, i) => <li key={i}><strong>{text(issue.severity)} · {text(issue.code)}</strong> — {text(issue.message)}</li>)}</ul>}
    {checks.length > 0 && <details><summary>Conductor calculations · {checks.length} elements</summary><table className="pcb-table"><thead><tr><th>Element / net</th><th>Screen</th><th>Design / capacity · A</th><th>Estimated rise · °C</th><th>Drop · V / loss · W</th></tr></thead><tbody>{checks.slice(0, 150).map((item, i) => <tr key={i}><td>{text(item.kind)} {text(item.id)}<small> · {text(item.netId)}</small></td><td>{text(item.status)}</td><td>{finite(item.current)} / {finite(item.capacity)}</td><td>{finite(item.estimatedRise, 1)}</td><td>{finite(item.voltageDrop)} / {finite(item.powerLoss)}</td></tr>)}</tbody></table>{checks.length > 150 && <p className="pcb-note">First 150 elements shown; download the engineering report for every calculation.</p>}<p className="pcb-note">Per-element drops and losses are screening estimates; do not sum them as a measured supply path.</p></details>}
    <details><summary>Assumptions, limits & required physical tests</summary>{(['assumptions', 'limitations', 'physicalTestsRequired', 'notes'] as const).map((key) => <ul key={key} className="pcb-job-warnings">{boardStrings(value[key]).map((line, i) => <li key={i}>{line}</li>)}</ul>)}<ul>{boardStrings(value.sources).filter((url) => { try { const parsed = new URL(url); return parsed.protocol === 'https:' && !parsed.username && !parsed.password; } catch { return false; } }).map((url) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{url}</a></li>)}</ul></details>
  </section>;
}

function Findings({ label, items }: { label: string; items: unknown }) {
  const findings = Array.isArray(items) ? items.filter(object) : [];
  return findings.length > 0 ? <div className="pcb-job-findings"><h3>{label} · {findings.length} findings</h3><table className="pcb-table"><thead><tr><th>Level</th><th>Finding</th><th>Parts / nets</th></tr></thead><tbody>{findings.slice(0, 150).map((finding, i) => <tr key={i}><td>{finding.excluded === true ? 'excluded' : typeof finding.severity === 'string' ? finding.severity : 'info'}</td><td><strong>{typeof finding.code === 'string' ? finding.code : 'Native finding'}</strong><div>{typeof finding.message === 'string' ? finding.message : 'See the native report.'}</div></td><td>{[...boardStrings(finding.parts), ...boardStrings(finding.nets)].join(', ') || '—'}</td></tr>)}</tbody></table>{findings.length > 150 && <p className="pcb-note">Showing the first 150 entries. Download the report for all findings.</p>}</div> : null;
}
