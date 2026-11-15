import { useApp } from '@/state/store';
import { matchLines } from '../model/lineAuthors';
import { textOf } from '../editor/sources';
import { useCode, type FileAuthors } from '../ide/codeStore';
import { FileIcon } from '../ide/FileIcon';
import { ToolWindowFrame } from '../ide/ToolWindowFrame';

/** The lines an agent took out and the ones it wrote, since the person last looked (at most a dozen of each shown). */
function Diff({ before, after, marks }: { before: string; after: string; marks: FileAuthors['marks'] }) {
  const a = before.split('\n');
  const b = after.split('\n');
  const kept = new Set(matchLines(a, b).filter((i) => i >= 0));
  const removed = a.filter((_, i) => !kept.has(i));
  const added = b.filter((_, i) => marks[i] === 'agent');
  return (
    <div className="ide-diff">
      {removed.slice(0, 12).map((l, i) => (
        <div key={`r${i}`} className="del">{l || ' '}</div>
      ))}
      {added.slice(0, 12).map((l, i) => (
        <div key={`a${i}`} className="add">{l || ' '}</div>
      ))}
      {(removed.length > 12 || added.length > 12) && <div className="more">… and more in the file</div>}
    </div>
  );
}

/**
 * Agent: what agents changed in the code since the person last looked (brief 116 — agents write
 * the code, the person has to see what they did). Each file with its changed lines; Show goes
 * there, Mark as seen takes the teal marks off, Undo puts back what was there before.
 */
export function AgentWindow() {
  const authors = useCode((s) => s.authors);
  const project = useApp((s) => s.project)!;
  const open = useCode((s) => s.openFile);
  const markSeen = useCode((s) => s.markSeen);
  const undo = useCode((s) => s.undoAgent);
  const changed = Object.entries(authors)
    .filter(([, a]) => a.marks.includes('agent'))
    .map(([key, a]) => {
      const slash = key.indexOf('/');
      return { ref: { partId: key.slice(0, slash), path: key.slice(slash + 1) }, a };
    })
    .sort((x, y) => (y.a.agentAt ?? 0) - (x.a.agentAt ?? 0));

  return (
    <ToolWindowFrame id="agent" head={<span className="ide-tw-sub">since you last looked</span>}>
      <div className="ide-legend">
        <span><i className="agent" />changed by an agent</span>
        <span><i className="me" />changed by you</span>
      </div>
      {changed.map(({ ref, a }) => {
        const text = textOf(project, ref) ?? '';
        const first = a.marks.indexOf('agent') + 1;
        const count = a.marks.filter((m) => m === 'agent').length;
        const canUndo = !!a.beforeAgent && text === a.afterAgent;
        return (
          <div key={`${ref.partId}/${ref.path}`} className="ide-card">
            <h4>
              <i className="ide-adot" />
              <FileIcon path={ref.path} />
              {ref.path}
              <span className="muted">
                {ref.partId} · {count} {count === 1 ? 'line' : 'lines'}
                {a.agentAt ? ` · ${new Date(a.agentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
              </span>
            </h4>
            {a.beforeAgent !== undefined && <Diff before={a.beforeAgent} after={text} marks={a.marks} />}
            <div className="ide-card-btns">
              <button className="btn sm" onClick={() => open(ref, { line: first })}>Show</button>
              <button className="btn sm" onClick={() => markSeen(ref)}>Mark as seen</button>
              <button className="btn sm" disabled={!canUndo} title={canUndo ? 'Put back what the file held before these changes' : 'You have changed the file since: undo it in the editor instead'} onClick={() => void undo(ref)}>
                Undo
              </button>
            </div>
          </div>
        );
      })}
      {!changed.length && <div className="ide-empty">Nothing new from agents. When an agent changes the code, its lines are marked in teal and listed here.</div>}
    </ToolWindowFrame>
  );
}
