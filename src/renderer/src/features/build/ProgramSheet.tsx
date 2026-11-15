import { CodeXml, Cpu, FileCode, FileCog } from 'lucide-react';
import { ROUTE_LABEL, STEP_FOLDER, type ProgramItem, type ProgramRoute } from '@core/build';
import { ProgramPanel } from '@/features/code/ProgramPanel';
import { useApp, useLookup } from '@/state/store';
import { Block, ExportButton, SheetHead, type SheetProps } from './SheetHead';
import { ToolAvatar } from './ToolAvatar';

const LEGEND: [ProgramRoute, string][] = [
  ['built-in', 'The whole way is open source — arduino-cli, and the uploader that comes with the board package: avrdude for AVR, esptool for ESP32, picotool for RP2040. Robot Studio runs them itself.'],
  ['copy', 'A computer that runs Linux gets files, not firmware: they are exported with a note on how to copy them onto it.'],
  ['vendor', "A chip Robot Studio cannot write — arduino-cli has no board for it, or it needs an external programmer: its sources are exported for the tool its maker provides."],
];

/** Step 4: each controller, how its program gets onto it, the guided way there, and the files that go with it. */
export function ProgramSheet({ plan, status, folder, show }: SheetProps) {
  return (
    <>
      <SheetHead icon={Cpu} title="4 · Program the controllers" lead="Each controller, how its program gets onto it, and the files that go with it." status={status}>
        {plan.program.length > 0 && <ExportButton folder={folder} steps={['program']} label="Export programs" />}
      </SheetHead>
      <div className="bd-body">
        {!plan.program.length && <p className="bd-none">This robot has no controller yet. A board that runs a program — an ESP32, an Arduino, a Raspberry Pi — appears here when it is added.</p>}
        {plan.program.map((item) => (
          <Controller key={item.partId} item={item} show={show} />
        ))}
        {plan.program.length > 0 && (
          <div className="bd-legend">
            {LEGEND.map(([route, text]) => (
              <div key={route} className="bd-legend-item">
                <span className={`bd-route ${route}`}>{ROUTE_LABEL[route]}</span>
                <p>{text}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function Controller({ item, show }: { item: ProgramItem; show: SheetProps['show'] }) {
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
                <button key={e.id} className="bd-ctl-tool" title={e.description ?? 'Show it in Apps & tools'} onClick={() => show('tools', `tool-${e.id}`)}>
                  <ToolAvatar extension={e} size={20} />
                  {e.title}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="bd-ctl-files">
          <div className="section-title">
            Goes into {STEP_FOLDER.program}/{item.folder}
          </div>
          {item.files.map((f) => (
            <div key={f} className="bd-ctl-file">
              <FileCode size={13} />
              {src}
              {f}
            </div>
          ))}
          <div className="bd-ctl-file muted">
            <FileCog size={13} />
            {src}
            {item.pinMap} — made from the wiring
          </div>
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
