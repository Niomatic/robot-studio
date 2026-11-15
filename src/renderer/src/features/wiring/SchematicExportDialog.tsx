import { ArrowLeft, ArrowRight, Check, FolderOpen, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { projectBoards } from '@core/boards';
import { boardSheets } from '@core/schematicSheets';
import { SCHEMATIC_EXPORT_FORMATS, schematicExportName, type SchematicExportFormat } from '@core/schematicExport';
import { request, useApp } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';

type Step = 'formats' | 'destination' | 'running' | 'done' | 'failed';
interface Place { folder: string; chosen: boolean; canChoose: boolean }
interface Job { id: string; status: 'running' | 'completed' | 'failed' | 'cancelled'; error?: string; stale: boolean; result?: { folder: string; files: string[]; warnings: string[] } }

const STEPS: { step: Step; label: string }[] = [{ step: 'formats', label: 'Formats' }, { step: 'destination', label: 'Destination' }];

/** What an export wrote, as the top of its folder: each file, and each folder with how many files it holds. */
function written(files: string[]): [string, number][] {
  const entries = new Map<string, number>();
  for (const file of files) {
    const [head, ...rest] = file.split('/');
    const entry = rest.length ? `${head}/` : head;
    entries.set(entry, (entries.get(entry) ?? 0) + 1);
  }
  return [...entries];
}

/**
 * Export, in two steps (brief 120): the formats the schematic is written in, then the folder it is
 * written to. KiCad draws every format but its own schematic, so those wait for KiCad to be found.
 */
export function SchematicExportDialog({ boardId, close }: { boardId?: string; close(): void }) {
  const project = useApp((s) => s.project)!;
  const boards = projectBoards(project);
  const [scope, setScope] = useState(boards.some((board) => board.id === boardId) ? boardId! : '');
  const [formats, setFormats] = useState<SchematicExportFormat[]>(['kicad', 'pdf']);
  const [kicad, setKicad] = useState<'looking' | 'found' | 'missing'>('looking');
  const [place, setPlace] = useState<Place | null>(null);
  const [step, setStep] = useState<Step>('formats');
  const [job, setJob] = useState<Job | null>(null);
  const board = boards.find((item) => item.id === scope);
  const name = schematicExportName(project.name, board?.name);
  const chosen = SCHEMATIC_EXPORT_FORMATS.filter((format) => formats.includes(format.id));
  const usable = (needsKicad: boolean) => !needsKicad || kicad === 'found';

  useEffect(() => {
    void request<{ available: boolean; supported: boolean }>('kicad.status').then((status) => setKicad(status?.available && status.supported ? 'found' : 'missing'));
    void request<Place>('kicad.exportPlace').then(setPlace);
  }, []);
  // Without KiCad only its schematic can be written.
  useEffect(() => { if (kicad === 'missing') setFormats(['kicad']); }, [kicad]);
  useEffect(() => {
    if (step !== 'running' || !job) return;
    const timer = window.setInterval(async () => {
      const next = await request<Job>('kicad.job', { id: job.id });
      if (!next || next.status === 'running') return;
      setJob(next);
      setStep(next.status === 'completed' ? 'done' : 'failed');
    }, 400);
    return () => window.clearInterval(timer);
  }, [step, job?.id]);

  const toggle = (id: SchematicExportFormat, on: boolean) => setFormats(on ? [...formats, id] : formats.filter((format) => format !== id));
  const choose = async () => {
    const next = await request<Omit<Place, 'canChoose'> | { cancelled: true }>('kicad.chooseExportFolder');
    if (next && place && 'folder' in next) setPlace({ ...place, ...next });
  };
  const start = async () => {
    const started = await request<Job>('kicad.exportSchematic', { boardId: scope || undefined, formats });
    if (started) { setJob(started); setStep('running'); }
  };
  const cancel = async () => { if (job) await request('kicad.cancel', { id: job.id }); };

  const steps = <ol className="export-steps">{STEPS.map((item, index) => <li key={item.step} className={step === item.step ? 'active' : step === 'formats' && index > 0 ? '' : 'passed'}><span>{index + 1}</span>{item.label}</li>)}</ol>;
  const description = step === 'formats' ? 'Choose what to export and the formats to write it in.'
    : step === 'destination' ? 'Choose the folder the export is written to.'
      : step === 'running' ? 'KiCad is drawing the pages.' : step === 'done' ? 'The files are written.' : 'The export stopped.';

  return <SchematicModal title="Export schematic" description={description} close={close}>
    <form onSubmit={(event) => { event.preventDefault(); if (step === 'formats' && formats.length) setStep('destination'); else if (step === 'destination') void start(); }}>
      {step === 'formats' && <>
        <div className="schematic-dialog-body">
          {steps}
          <label htmlFor="schematic-export-scope">What to export</label>
          <select id="schematic-export-scope" value={scope} onChange={(event) => setScope(event.target.value)}>
            <option value="">The whole robot: every board, actuator, battery and module</option>
            {boards.map((item) => <option key={item.id} value={item.id}>{item.name}: its {boardSheets(project, item.id).length} sheets</option>)}
          </select>
          <label>Formats</label>
          <div className="export-formats">
            {SCHEMATIC_EXPORT_FORMATS.map((format) => <label key={format.id} className={`export-format ${formats.includes(format.id) ? 'checked' : ''} ${usable(format.needsKicad) ? '' : 'unavailable'}`}>
              <input type="checkbox" checked={formats.includes(format.id)} disabled={!usable(format.needsKicad)} onChange={(event) => toggle(format.id, event.target.checked)} {...(format.id === 'kicad' ? { 'data-autofocus': true } : {})} />
              <span className="export-format-text"><strong>{format.name}</strong><small>{format.what}</small></span>
              <code>{format.extension}</code>
            </label>)}
          </div>
          {kicad === 'missing' && <div className="dialog-callout export-callout"><TriangleAlert size={14} /><span>KiCad 9 or newer was not found on this computer, and it draws the PDF, the pictures, the netlist and the parts list. The KiCad schematic can be exported without it.</span></div>}
        </div>
        <footer><span className="dialog-status">{kicad === 'looking' ? 'Looking for KiCad…' : `${formats.length} of ${SCHEMATIC_EXPORT_FORMATS.length} formats`}</span><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!formats.length}>Next<ArrowRight size={14} /></button></footer>
      </>}

      {step === 'destination' && <>
        <div className="schematic-dialog-body">
          {steps}
          <label>Destination folder</label>
          <div className="export-destination">
            <FolderOpen size={16} />
            <code title={place?.folder}>{place?.folder ?? '…'}</code>
            <button type="button" className="btn sm" data-autofocus disabled={!place?.canChoose} onClick={() => void choose()}>Choose folder…</button>
          </div>
          {place && !place.canChoose && <p className="dialog-note">In a browser the export goes into the app's own exports folder; the desktop app lets you choose any folder.</p>}
          {place?.canChoose && !place.chosen && <p className="dialog-note">Until you choose a folder, the export goes into the app's own exports folder.</p>}
          <label>Will be written</label>
          <ul className="export-tree">
            <li className="folder"><FolderOpen size={13} />{name}/</li>
            {chosen.map((format) => <li key={format.id}><code>{format.file(name)}</code><span>{format.name}</span></li>)}
          </ul>
          <p className="dialog-note">A new folder is made each time: nothing already in the destination is replaced.</p>
        </div>
        <footer><button type="button" className="btn" onClick={() => setStep('formats')}><ArrowLeft size={14} />Back</button><span className="dialog-status" /><button className="btn primary" disabled={!place}>Export</button></footer>
      </>}

      {step === 'running' && <>
        <div className="schematic-dialog-body export-progress"><LoaderCircle size={22} className="spin" /><div><strong>Exporting {name}</strong><small>{chosen.map((format) => format.name).join(' · ')}</small></div></div>
        <footer><span className="dialog-status" /><button type="button" className="btn" onClick={() => void cancel()}>Cancel export</button></footer>
      </>}

      {step === 'done' && job?.result && <>
        <div className="schematic-dialog-body">
          <div className="export-done"><Check size={18} /><div><strong>Exported</strong><code>{job.result.folder}</code></div></div>
          <ul className="export-tree">{written(job.result.files).map(([entry, count]) => <li key={entry}><code>{entry}</code>{entry.endsWith('/') && <span>{count} {count === 1 ? 'file' : 'files'}</span>}</li>)}</ul>
          {job.stale && <p className="dialog-note">The project changed while it was exported; export again for the latest.</p>}
          {!!job.result.warnings.length && <details className="export-notes"><summary>Notes on the export ({job.result.warnings.length})</summary><ul>{job.result.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></details>}
        </div>
        <footer>{place?.canChoose && <button type="button" className="btn" onClick={() => void request('kicad.reveal', { path: job.result!.folder })}><FolderOpen size={14} />Show in folder</button>}<span className="dialog-status" /><button type="button" className="btn primary" data-autofocus onClick={close}>Done</button></footer>
      </>}

      {step === 'failed' && <>
        <div className="schematic-dialog-body"><div className="dialog-callout export-callout"><TriangleAlert size={14} /><span>{job?.status === 'cancelled' ? 'The export was cancelled. What was written so far stays in its folder.' : job?.error ?? 'The export failed.'}</span></div></div>
        <footer><button type="button" className="btn" onClick={() => setStep('destination')}><ArrowLeft size={14} />Back</button><span className="dialog-status" /><button type="button" className="btn primary" onClick={close}>Close</button></footer>
      </>}
    </form>
  </SchematicModal>;
}
