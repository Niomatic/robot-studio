import { ChevronRight, FileCode, FileCog, Files, Folder } from 'lucide-react';
import type { ProgramItem } from '@core/build';
import { useApp } from '@/state/store';

export function ProgramFiles({ item, exportPath }: { item: ProgramItem; exportPath: string }) {
  const result = useApp((s) => s.firmware?.results[item.partId]);
  const sourceRoot = item.sketch ? `${item.sketch}/` : '';
  const builtAt = result?.compiled ? new Date(result.finishedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;
  return (
    <details className="bp-files">
      <summary>
        <Files size={15} aria-hidden="true" /> Program files <ChevronRight className="bp-chevron" size={15} aria-hidden="true" />
      </summary>
      <div className="bp-files-body">
        {item.route === 'built-in' && <p>{item.how}</p>}
        <div className="bp-path"><Folder size={15} aria-hidden="true" /><code>{exportPath}</code></div>
        <ul>
          {item.files.map((file) => <li key={file}><FileCode size={14} aria-hidden="true" /><code>{sourceRoot}{file}</code></li>)}
          {item.generated.map((file) => (
            <li key={file}><FileCog size={14} aria-hidden="true" /><code>{sourceRoot}{file}</code><small>{file === item.pinMap ? 'From wiring' : 'From design'}</small></li>
          ))}
          {item.route === 'built-in' && (
            <li><Folder size={14} aria-hidden="true" /><code>compiled/</code><small>{builtAt ? `Last built at ${builtAt}` : 'Available after a build'}</small></li>
          )}
          <li><FileCode size={14} aria-hidden="true" /><code>HOW-TO.txt</code></li>
        </ul>
      </div>
    </details>
  );
}
