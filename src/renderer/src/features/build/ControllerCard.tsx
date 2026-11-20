import { CodeXml, FileCode, FileCog } from 'lucide-react';
import { ROUTE_LABEL, type ProgramItem } from '@core/build';
import { ProgramPanel } from '@/features/code/ProgramPanel';
import { useApp, useLookup } from '@/state/store';
import { Block, type SheetProps } from './SheetHead';
import { ToolAvatar } from './ToolAvatar';

/** One controller: how its program gets onto it, the guided way there, and the files that go with it. */
export function ControllerCard({ item, folder, show }: { item: ProgramItem; folder: string; show: SheetProps['show'] }) {
  const part = useApp((s) => s.project!.parts.find((p) => p.id === item.partId));
  const result = useApp((s) => s.firmware?.results[item.partId]);
  const openCode = useApp((s) => s.openCode);
  // What was made for this very board: an installer, a flasher, a panel (brief 133).
  const tools = (useApp((s) => s.project!.extensions) ?? []).filter((e) => e.partId === item.partId);
  const def = useLookup()(part?.moduleId ?? '');
  const src = item.sketch ? `${item.sketch}/` : '';
  const first = item.files.find((f) => f.endsWith('.ino')) ?? item.files[0];
  return (
    <Block id={`program-${item.partId}`} title={`${item.partId} · ${item.board}`} sub={item.name}>
      <div className="bd-ctl">
        <div className="bd-ctl-main">
          <div className="bd-ctl-route">
            <span className={`bd-route ${item.route}`}>{ROUTE_LABEL[item.route]}</span>
            {first && (
              <button className="btn sm ghost" onClick={() => openCode({ partId: item.partId, path: first, line: 1 })}>
                <CodeXml size={13} /> Open the code
              </button>
            )}
          </div>
          <p className="bd-how-text">{item.how}</p>
          {item.route === 'built-in' && part && def && <ProgramPanel part={part} def={def} />}
          {tools.length > 0 && (
            <div className="bd-ctl-tools">
              <span>Made for this board</span>
              {tools.map((e) => (
                <button key={e.id} className="bd-ctl-tool" title={e.description ?? 'Show it in Apps & tools'} onClick={() => show('apps', `tool-${e.id}`)}>
                  <ToolAvatar extension={e} size={20} />
                  {e.title}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="bd-ctl-files">
          <div className="section-title">Goes into {folder}</div>
          {item.files.map((f) => (
            <div key={f} className="bd-ctl-file">
              <FileCode size={13} />
              {src}
              {f}
            </div>
          ))}
          {item.generated.map((g) => (
            <div key={g} className="bd-ctl-file muted">
              <FileCog size={13} />
              {src}
              {g} — made from {g === item.pinMap ? 'the wiring' : 'the design'}
            </div>
          ))}
          {item.route === 'built-in' && (
            <div className={`bd-ctl-file ${result?.compiled ? '' : 'muted'}`}>
              <FileCog size={13} />
              {result?.compiled ? `compiled/ — the build of ${new Date(result.finishedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, while the code is unchanged` : 'compiled/ — once it is built'}
            </div>
          )}
          <div className="bd-ctl-file">
            <FileCode size={13} />
            HOW-TO.txt
          </div>
        </div>
      </div>
    </Block>
  );
}
