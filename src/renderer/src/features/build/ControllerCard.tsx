import { ChevronDown, CodeXml, Cpu, HardDrive, Unplug } from 'lucide-react';
import type { ProgramItem } from '@core/build';
import { ProgramPanel } from '@/features/code/ProgramPanel';
import { useApp, useLookup } from '@/state/store';
import { PartThumb } from '@/ui/PartThumb';
import type { SheetProps } from './SheetHead';
import { ToolAvatar } from './ToolAvatar';
import { ControllerStatus } from './program/ControllerStatus';
import { ProgramFiles } from './program/ProgramFiles';

interface Props {
  item: ProgramItem;
  exportPath: string;
  group: string;
  initiallyOpen: boolean;
  show: SheetProps['show'];
}

export function ControllerCard({ item, exportPath, group, initiallyOpen, show }: Props) {
  const part = useApp((s) => s.project!.parts.find((p) => p.id === item.partId));
  const extensions = useApp((s) => s.project!.extensions);
  const tools = extensions?.filter((extension) => extension.partId === item.partId);
  const openCode = useApp((s) => s.openCode);
  const def = useLookup()(part?.moduleId ?? '');
  const first = item.files.find((file) => file.toLowerCase().endsWith('.ino')) ?? item.files[0];
  const builtIn = item.route === 'built-in';
  const HandoffIcon = item.route === 'copy' ? HardDrive : Unplug;

  return (
    <details id={`bd-program-${item.partId}`} className="bp-controller" name={group} open={initiallyOpen}>
      <summary className="bp-controller-head">
        <PartThumb def={def} size={40} fallback={<Cpu size={19} />} />
        <span className="bp-identity">
          <strong>{item.name}</strong>
          <span><b>{item.partId}</b> {item.board}</span>
        </span>
        <ControllerStatus item={item} />
        <ChevronDown className="bp-chevron" size={15} aria-hidden="true" />
      </summary>
      <div className="bp-controller-body">
        {builtIn ? part && def && <ProgramPanel part={part} def={def} variant="build" /> : (
          <div className="bp-handoff">
            <HandoffIcon size={19} aria-hidden="true" />
            <div>
              <h3>{item.route === 'copy' ? 'Copy the program to the device' : 'Use the vendor tools'}</h3>
              <p>{item.how}</p>
            </div>
          </div>
        )}
        {(first || !!tools?.length) && (
          <div className="bp-controller-links">
            {first && (
              <button className="btn sm ghost" onClick={() => openCode({ partId: item.partId, path: first, line: 1 })}>
                <CodeXml size={14} /> Open code
              </button>
            )}
            {tools?.map((tool) => (
              <button key={tool.id} className="btn sm ghost" title={tool.description ?? 'Show in Apps & tools'} onClick={() => show('apps', `tool-${tool.id}`)}>
                <ToolAvatar extension={tool} size={18} /> {tool.title}
              </button>
            ))}
          </div>
        )}
        <ProgramFiles item={item} exportPath={exportPath} />
      </div>
    </details>
  );
}
