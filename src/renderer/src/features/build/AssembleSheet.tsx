import { Boxes, Cable, ChevronRight, Hammer, ListOrdered, Wrench } from 'lucide-react';
import { refRanges, unfitted } from '@core/build';
import { useApp, useLookup } from '@/state/store';
import { Kits } from './assemble/Kits';
import { StepPlayer } from './assemble/StepPlayer';
import type { AssemblyPlayback } from './assemble/useAssemblyPlayback';
import { ExportButton, SheetHead, Tag, type SheetProps } from './SheetHead';
import './assemble/assemble.css';

export function AssembleSheet({ plan, status, folder, show, playback }: SheetProps & { playback: AssemblyPlayback }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const { steps, stages, wires, tools } = plan.assembly;
  const loose = steps.length ? unfitted(project, lookup) : [];
  const hasPlan = steps.length > 0 || stages.length > 0 || wires > 0;
  return (
    <>
      <SheetHead step="assemble" icon={Hammer} title="Assemble the robot" lead="Follow the assembly sequence for your robot." status={status}>
        {stages.length > 0 && <ExportButton folder={folder} steps={['assemble']} label="Export assembly guide" />}
      </SheetHead>
      <div className="bd-body as-body workspace-dock-scroll">
        <div className="as-content">
          {steps.length > 0 ? (
            <section className="as-steps" id="bd-assemble-steps" aria-label="Assembly steps">
              <StepPlayer steps={steps} playback={playback} />
              {loose.length > 0 && (
                <p className="bd-note warn">
                  <b>{loose.length} {loose.length === 1 ? 'part is' : 'parts are'} still unassigned to a step.</b>{' '}
                  <span className="mono">{refRanges(loose.map((part) => part.id), 90)}</span>
                </p>
              )}
            </section>
          ) : (
            <div className="as-empty">
              <ListOrdered size={20} aria-hidden="true" />
              <div>
                <strong>{hasPlan ? 'Assembly steps haven’t been written' : 'This robot has no parts yet'}</strong>
                <p>{stages.length > 0 ? 'Use the kits below for the build order, or ask your agent to write the steps.' : hasPlan ? 'Ask your agent to write the assembly steps.' : 'Add parts to see their assembly order here.'}</p>
              </div>
            </div>
          )}
          {stages.length > 0 && (
            <section className="as-kits" id="bd-assemble-kits" aria-labelledby="as-kits-title">
              <header className="as-section-head">
                <span className="as-section-icon"><Boxes size={18} aria-hidden="true" /></span>
                <div>
                  <h2 id="as-kits-title">Assembly kits</h2>
                  <p>{stages.length} {stages.length === 1 ? 'stage' : 'stages'} in build order</p>
                </div>
              </header>
              <Kits stages={stages} />
            </section>
          )}
          {wires > 0 && (
            <div className="as-wire-row">
              <Cable size={16} aria-hidden="true" />
              <span>Lay the <b>{wires} {wires === 1 ? 'wire' : 'wires'}</b> after fitting the parts they connect.</span>
              <button type="button" className="btn sm ghost" onClick={() => show('buy', 'buy-wires')}>Wire cut list</button>
            </div>
          )}
          {tools.length > 0 && (
            <details className="as-tool-list" onToggle={(event) => { if (event.currentTarget.open) playback.pause(); }}>
              <summary><Wrench size={15} aria-hidden="true" /> Tools for all steps <span>{tools.length}</span><ChevronRight size={15} aria-hidden="true" /></summary>
              <div>{tools.map((tool) => <Tag key={tool}>{tool}</Tag>)}</div>
            </details>
          )}
        </div>
      </div>
    </>
  );
}
