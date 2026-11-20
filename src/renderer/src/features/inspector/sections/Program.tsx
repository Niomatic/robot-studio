import { CheckCircle2, CircleDashed, CodeXml, XCircle } from 'lucide-react';
import { generatedNames } from '@core/codegen/names';
import { programSteps } from '@core/programFlow';
import type { ModuleDef, PartInstance } from '@core/types';
import { useApp } from '@/state/store';
import '../inspector.css';

/** Where the program of a board stands, in one line: built, failed, or not built yet. */
export function ProgramState({ part }: { part: PartInstance }) {
  const result = useApp((s) => s.firmware?.results[part.id]);
  const files = useApp((s) => s.project!.firmware.filter((f) => f.partId === part.id).length);
  if (result?.ok)
    return (
      <div className="card-state ok">
        <CheckCircle2 size={15} /> {result.summary}
      </div>
    );
  if (result)
    return (
      <div className="card-state bad">
        <XCircle size={15} /> {result.summary}
      </div>
    );
  return (
    <div className="card-state idle">
      <CircleDashed size={15} /> {files ? `Program of ${files} file${files > 1 ? 's' : ''}, not built yet` : 'No program yet'}
    </div>
  );
}

/** The program on a board: its files, how far it is on the way onto the board, and the way to the code. */
export function Program({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const firmware = useApp((s) => s.firmware);
  const project = useApp((s) => s.project)!;
  const setWorkspace = useApp((s) => s.setWorkspace);
  const files = project.firmware.filter((f) => f.partId === part.id);
  const steps = firmware ? programSteps(part, def, firmware) : [];
  return (
    <div className="section">
      <div className="section-title">Program on this board</div>
      <ProgramState part={part} />
      {steps.length > 1 && (
        <div className="steps">
          {steps.map((s) => (
            <div key={s.id} className={`step ${s.state}`} title={s.detail}>
              {s.title}
            </div>
          ))}
        </div>
      )}
      <div className="files" style={{ marginTop: steps.length > 1 ? 0 : 10 }}>
        {files.map((f) => (
          <span key={f.path} className="file">
            {f.path}
          </span>
        ))}
        {generatedNames(def).map((g) => (
          <span key={g.path} className="file gen" title={`Written from ${g.follows}: ${g.what.charAt(0).toLowerCase()}${g.what.slice(1)}`}>
            {g.path}
          </span>
        ))}
      </div>
      <button className="btn sm" title="The files, and the guided way onto the board" onClick={() => setWorkspace('code')}>
        <CodeXml size={13} /> Open the code
      </button>
    </div>
  );
}
