import { File, FileCode, ListFilter } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { areaTotals, versionArea, type VersionArea } from '@core/versioning/areas';
import { client } from '@/state/api';
import { AreaBar, AreaIcon, LineCounts, areaInfo } from './areas';
import { CHANGE_LABEL, patchLines, type VersionChange, type VersionDiff, type VersionTarget } from './model';

interface Props extends VersionTarget {
  ready: boolean;
  head?: string;
  commit?: string;
  refresh: number;
  onWorkingCount?: (count: number | null) => void;
}

export function ChangesView({ projectId, revision, ready, head, commit, refresh, onWorkingCount }: Props) {
  const [result, setResult] = useState<{ changes: VersionChange[] } | { error: string } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [area, setArea] = useState<VersionArea | null>(null);
  const changes = result && 'changes' in result ? result.changes : [];
  const picked = changes.find((change) => change.path === selected);

  useEffect(() => {
    if (!ready) return;
    let current = true;
    const timer = window.setTimeout(() => {
      client.call<{ changes: VersionChange[] }>('project.version.changes', { projectId, revision, commit, stats: true }).then(
        (next) => {
          if (!current) return;
          setResult(next);
          onWorkingCount?.(next.changes.length);
        },
        (error: Error) => {
          if (!current) return;
          setResult({ error: error.message });
          onWorkingCount?.(null);
        },
      );
    }, commit ? 0 : 160);
    return () => { current = false; window.clearTimeout(timer); };
  }, [ready, head, projectId, revision, commit, refresh, onWorkingCount]);

  if (onWorkingCount && result && 'changes' in result && !changes.length) return null;
  // Files are grouped by the engineering area they belong to (brief 271): the mechanics, electronics and code of one change apart.
  const totals = areaTotals(changes);
  // An area left with no change (after a commit) shows them all again.
  const only = totals.some((total) => total.area === area) ? area : null;
  const shown = only ? totals.filter((total) => total.area === only) : totals;
  const sum = (key: 'added' | 'deleted') => changes.some((change) => change[key] !== undefined) ? totals.reduce((n, total) => n + total[key], 0) : undefined;

  return (
    <section className="version-changes" aria-label={commit ? 'Files in commit' : 'Uncommitted changes'}>
      {changes.length > 0 && (
        <div className="version-areas">
          <div className="version-areas-head">
            <strong>{changes.length} {changes.length === 1 ? 'file' : 'files'} changed</strong>
            <LineCounts added={sum('added')} deleted={sum('deleted')} />
            <AreaBar totals={totals} />
          </div>
          <div className="version-area-filters" role="group" aria-label="Show the files of one area">
            <button type="button" aria-pressed={!only} onClick={() => setArea(null)}>All areas <span>{changes.length}</span></button>
            {totals.map((total) => (
              <button key={total.area} type="button" aria-pressed={only === total.area} title={areaInfo(total.area).detail}
                onClick={() => setArea(only === total.area ? null : total.area)}>
                <AreaIcon area={total.area} /> {areaInfo(total.area).label} <span>{total.files}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="version-list">
        <h3 className="version-list-heading"><ListFilter size={15} aria-hidden="true" /> {commit ? 'Commit files' : 'Uncommitted files'}
          {result && 'changes' in result && <span className="version-count">{changes.length}</span>}
        </h3>
        {!result && <p className="version-list-empty" role="status">Reading changes…</p>}
        {result && 'error' in result && <p className="version-list-empty project-version-error" role="alert">{result.error}</p>}
        {result && 'changes' in result && !changes.length && <p className="version-list-empty">{commit ? 'No file changes in this commit.' : 'Working project is clean.'}</p>}
        <ul className="version-file-list">
          {shown.map((total) => (
            <Fragment key={total.area}>
              <li className="version-area-head">
                <AreaIcon area={total.area} /><h4>{areaInfo(total.area).label}</h4>
                <LineCounts added={total.added || undefined} deleted={total.deleted || undefined} />
                <span className="version-count">{total.files}</span>
              </li>
              {changes.filter((change) => (change.area ?? versionArea(change.path)) === total.area).map((change) => {
                const slash = change.path.lastIndexOf('/');
                const Icon = change.binary ? File : FileCode;
                return (
                  <li key={change.path}>
                    <button type="button" className="version-file-row" title={change.path} aria-pressed={picked === change} onClick={() => setSelected(change.path)}>
                      <Icon size={15} aria-hidden="true" />
                      <span className="version-file-name"><strong>{change.path.slice(slash + 1)}</strong>{slash >= 0 && <small>{change.path.slice(0, slash)}</small>}</span>
                      <LineCounts added={change.added} deleted={change.deleted} />
                      <span className={`version-file-mark ${change.status}`} title={CHANGE_LABEL[change.status]}>
                        <span aria-hidden="true">{CHANGE_LABEL[change.status][0]}</span>
                        <span className="sr-only">{CHANGE_LABEL[change.status]}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </Fragment>
          ))}
        </ul>
      </div>
      <div className="version-file-detail">
        {picked ? <FileDiff key={picked.path} {...{ projectId, revision, ready, head, commit, refresh }} change={picked} /> : <p className="version-list-empty">Select a file to inspect its changes.</p>}
      </div>
    </section>
  );
}

function FileDiff({ projectId, revision, ready, head, commit, refresh, change }: Props & { change: VersionChange }) {
  const { path, binary } = change;
  const [result, setResult] = useState<VersionDiff | { error: string } | null>(null);
  useEffect(() => {
    if (binary || !ready) return;
    let current = true;
    const timer = window.setTimeout(() => {
      client.call<VersionDiff>('project.version.diff', { projectId, revision, path, commit }).then(
        (next) => { if (current) setResult(next); },
        (error: Error) => { if (current) setResult({ error: error.message }); },
      );
    }, commit ? 0 : 160);
    return () => { current = false; window.clearTimeout(timer); };
  }, [ready, head, projectId, revision, commit, path, binary, refresh]);

  const diff = result && !('error' in result) ? result : null;
  const isBinary = binary || diff?.binary;
  return (
    <>
      <h3 className="version-list-heading version-diff-path"><code title={path}>{path}</code><span className={`version-diff-status ${change.status}`}>{CHANGE_LABEL[change.status]}</span></h3>
      {isBinary && <p className="version-list-empty">Binary file. Git records its full contents.</p>}
      {!isBinary && !result && <p className="version-list-empty" role="status">Reading diff…</p>}
      {!isBinary && result && 'error' in result && <p className="version-list-empty project-version-error" role="alert">{result.error}</p>}
      {!isBinary && diff && (
        <>
          {diff.truncated && <p className="version-list-empty">Preview shortened for this large diff.</p>}
          {diff.patch ? (
            <pre className="version-patch" tabIndex={0} aria-label={`Diff for ${path}`}>
              {patchLines(diff.patch).map(({ text, kind }, index) => <span key={index} className={kind}>{text || '\u00a0'}</span>)}
            </pre>
          ) : <p className="version-list-empty">No text diff available.</p>}
        </>
      )}
    </>
  );
}
