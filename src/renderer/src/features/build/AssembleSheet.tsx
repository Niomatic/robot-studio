import { Boxes, Bot, Cable, Crosshair, Hammer, ListOrdered, PackageCheck } from 'lucide-react';
import { refRanges, unfitted, type AssemblyStage, type KitLine, type WrittenStep } from '@core/build';
import { useApp, useLookup } from '@/state/store';
import { GroupIcon } from '@/ui/GroupIcon';
import { SectionHead } from './SectionFolder';
import { ExportButton, SheetHead, Tag, type SheetProps } from './SheetHead';

/** Step 4: how the robot goes together — the steps its designer wrote, and the kit of every sub-assembly in the order they are built. */
export function AssembleSheet({ plan, status, folder, show }: SheetProps) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const { steps, stages, wires, tools } = plan.assembly;
  const loose = steps.length ? unfitted(project, lookup) : [];
  return (
    <>
      <SheetHead step="assemble" icon={Hammer} title="Assemble the robot" lead="How it all goes together: the steps in the order they are done, and the kit of parts each sub-assembly takes." status={status}>
        {stages.length > 0 && <ExportButton folder={folder} steps={['assemble']} label="Export the assembly guide" />}
      </SheetHead>
      <div className="bd-body">
        {!stages.length && <p className="bd-none">The robot has no parts yet. Once it has, the order it is put together in appears here.</p>}
        {stages.length > 0 &&
          (steps.length ? (
            <section className="bd-shop" id="bd-assemble-steps">
              <SectionHead folder={<ListOrdered />} title="The steps" line="Written by its designer, in the order they are done: what is fitted, with which tools" count={steps.length} unit={steps.length === 1 ? 'step' : 'steps'} />
              {tools.length > 0 && (
                <div className="bd-toolline">
                  <span>Tools in all</span>
                  {tools.map((t) => (
                    <Tag key={t}>{t}</Tag>
                  ))}
                </div>
              )}
              <ol className="bd-timeline">
                {steps.map((step, i) => (
                  <Step key={step.id} step={step} n={i + 1} />
                ))}
              </ol>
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
            <SectionHead folder={<Boxes />} title="The kits, in the order they are built" line="Each sub-assembly before the one it goes into, with the parts it takes" count={stages.length} unit={stages.length === 1 ? 'stage' : 'stages'} />
            <div className="bd-stages">
              {stages.map((stage, i) => (
                <Stage key={stage.id} stage={stage} letter={String.fromCharCode(65 + (i % 26))} />
              ))}
            </div>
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
      </div>
    </>
  );
}

const Kit = ({ lines }: { lines: KitLine[] }) => (
  <div className="bd-kit">
    {lines.map((k) => (
      <span key={k.moduleId} className={`bd-kit-line ${k.fastener ? 'fastener' : ''}`} title={`${refRanges(k.refs, 60)}${k.made ? ' — made for this robot' : ''}`}>
        <b>{k.quantity} ×</b>
        {!k.fastener && <GroupIcon group={k.group} size={11} />}
        {k.name}
        {k.made && <i>made</i>}
      </span>
    ))}
  </div>
);

function Step({ step, n }: { step: WrittenStep; n: number }) {
  const select = useApp((s) => s.select);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const refs = step.kit.flatMap((k) => k.refs);
  return (
    <li className="bd-tl-step">
      <span className="bd-tl-n">{n}</span>
      <div className="bd-tl-body">
        <div className="bd-tl-head">
          <h4>{step.title}</h4>
          {step.assembly && <Tag>{step.assembly}</Tag>}
          {refs.length > 0 && (
            <button
              className="btn sm ghost"
              title="Show these parts in the robot"
              onClick={() => {
                select(refs);
                setWorkspace('assembly');
              }}
            >
              <Crosshair size={12} />
            </button>
          )}
        </div>
        {step.text && <p>{step.text}</p>}
        {step.tools.length > 0 && (
          <div className="bd-toolline">
            <span>Tools</span>
            {step.tools.map((t) => (
              <Tag key={t}>{t}</Tag>
            ))}
          </div>
        )}
        {step.kit.length > 0 && <Kit lines={step.kit} />}
      </div>
    </li>
  );
}

function Stage({ stage, letter }: { stage: AssemblyStage; letter: string }) {
  const selectAssembly = useApp((s) => s.selectAssembly);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const parts = stage.kit.filter((k) => !k.fastener);
  const fasteners = stage.kit.filter((k) => k.fastener);
  return (
    <article className="bd-stage" id={`bd-stage-${stage.id}`}>
      <header>
        <span className="bd-stage-n">{letter}</span>
        <div className="bd-stage-text">
          <h4>{stage.title}</h4>
          <span>
            {stage.path} · {stage.pieces} {stage.pieces === 1 ? 'piece' : 'pieces'}
            {stage.joints ? ` · ${stage.joints} ${stage.joints === 1 ? 'joint' : 'joints'}` : ''}
          </span>
        </div>
        {stage.count > 1 && (
          <Tag tone="accent" title={stage.copies.length > 1 ? stage.copies.join(', ') : `One in each of ${stage.count} sub-assemblies built alike`}>
            {stage.count} built alike
          </Tag>
        )}
        {stage.id !== 'robot' && (
          <button
            className="btn sm ghost"
            title="Show it in the robot"
            onClick={() => {
              selectAssembly(stage.id);
              setWorkspace('assembly');
            }}
          >
            <Crosshair size={12} />
          </button>
        )}
      </header>
      {stage.takes.length > 0 && (
        <div className="bd-toolline">
          <PackageCheck size={12} />
          <span>Takes, built before</span>
          {stage.takes.map((t) => (
            <Tag key={t} tone="ok">
              {t}
            </Tag>
          ))}
        </div>
      )}
      {parts.length > 0 && <Kit lines={parts} />}
      {fasteners.length > 0 && (
        <>
          <div className="bd-kit-label">Held by</div>
          <Kit lines={fasteners} />
        </>
      )}
    </article>
  );
}
