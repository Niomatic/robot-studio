import { Boxes, Bot, Cable, Hammer, ListOrdered } from 'lucide-react';
import { refRanges, unfitted } from '@core/build';
import { useApp, useLookup } from '@/state/store';
import { Kits } from './assemble/Kits';
import { StepPlayer } from './assemble/StepPlayer';
import './assemble/assemble.css';
import { SectionHead } from './SectionFolder';
import { ExportButton, SheetHead, Tag, type SheetProps } from './SheetHead';

/**
 * Step 4 (briefs 174, 214): how the robot goes together — the steps its designer wrote, one at a time with a picture of
 * each and of every part it fits; then the kit of every sub-assembly, drawn built, in the order they are built.
 */
export function AssembleSheet({ plan, status, folder, show }: SheetProps) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const { steps, stages, wires, tools } = plan.assembly;
  const loose = steps.length ? unfitted(project, lookup) : [];
  return (
    <>
      <SheetHead step="assemble" icon={Hammer} title="Assemble the robot" lead="The made parts, the bought parts and the boards put together: the steps in the order they are done, and the kit of each sub-assembly." status={status}>
        {stages.length > 0 && <ExportButton folder={folder} steps={['assemble']} label="Export the assembly guide" />}
      </SheetHead>
      <div className="bd-body workspace-dock-scroll">
        {!stages.length && <p className="bd-none">The robot has no parts yet. Once it has, the order it is put together in appears here.</p>}
        {stages.length > 0 &&
          (steps.length ? (
            <section className="bd-shop" id="bd-assemble-steps">
              <SectionHead folder={<ListOrdered />} title="The steps" line="Written by its designer, in the order they are done: what is fitted, with which tools" count={steps.length} unit={steps.length === 1 ? 'step' : 'steps'}>
                {tools.length > 0 && (
                  <span className="as-alltools" title={tools.join(', ')}>
                    {tools.length} {tools.length === 1 ? 'tool' : 'tools'} in all
                  </span>
                )}
              </SectionHead>
              <StepPlayer steps={steps} />
              {loose.length > 0 && (
                <p className="bd-note warn">
                  <b>
                    {loose.length} {loose.length === 1 ? 'part is' : 'parts are'} in no step yet
                  </b>{' '}
                  (fasteners and wires are not counted): <span className="mono">{refRanges(loose.map((p) => p.id), 90)}</span>
                </p>
              )}
            </section>
          ) : (
            <div className="bd-tools-none">
              <Bot size={22} />
              <div>
                <b>Nobody has written the steps yet.</b>
                <p>What follows is the order the design itself gives: every sub-assembly is built before the one it goes into, each with its kit of parts. The exact steps — what is pressed in first, which servo is centred before its horn goes on — are written by the agent that designs the robot. Ask it for the assembly steps.</p>
              </div>
            </div>
          ))}
        {stages.length > 0 && (
          <section className="bd-shop" id="bd-assemble-kits">
            <SectionHead folder={<Boxes />} title="The kits, in the order they are built" line="Each sub-assembly before the one it goes into — a click shows what it takes" count={stages.length} unit={stages.length === 1 ? 'stage' : 'stages'} />
            <Kits stages={stages} />
          </section>
        )}
        {wires > 0 && (
          <div className="bd-wires-last">
            <Cable size={15} />
            <span>
              Last, lay the <b>{wires}</b> {wires === 1 ? 'wire' : 'wires'}, once what they join is in place.
            </span>
            <button className="bd-link" onClick={() => show('buy', 'buy-wires')}>
              Their cut list is in step 1
            </button>
          </div>
        )}
        {tools.length > 0 && (
          <div className="as-toolline">
            <span>Tools in all</span>
            {tools.map((t) => (
              <Tag key={t}>{t}</Tag>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
