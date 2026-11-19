import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Crosshair, Wrench } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { refRanges, type KitLine, type WrittenStep } from '@core/build';
import { useApp, useLookup } from '@/state/store';
import { PartThumb } from '@/ui/PartThumb';
import { ScenePicture, stepScene } from '../ScenePicture';

/** The step shown, kept while the person visits other places. */
let lastStep = 0;
const players = new Set<(i: number) => void>();

/** Show a step of the assembly — in the player that is open, or in the next that opens (the step tree of the panel). */
export function showAssemblyStep(i: number): void {
  lastStep = i;
  for (const show of players) show(i);
}

/**
 * The steps of putting the robot together, one at a time (brief 214): on the left the whole sequence, on the right the
 * step itself — a picture of what it fits in its place with what is in already faded round it, what to do and with
 * which tools, and every part it fits as a picture. The way on is Next; the parts and the sub-assembly open by
 * themselves to be looked at.
 */
export function StepPlayer({ steps }: { steps: WrittenStep[] }) {
  const [n, setN] = useState(() => Math.min(lastStep, steps.length - 1));
  const go = (i: number) => {
    const next = Math.max(0, Math.min(steps.length - 1, i));
    lastStep = next;
    setN(next);
  };
  useEffect(() => {
    const show = (i: number) => setN(Math.max(0, Math.min(steps.length - 1, i)));
    players.add(show);
    return () => {
      players.delete(show);
    };
  }, [steps.length]);
  const step = steps[n];
  return (
    <div
      className="as-player"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(n + 1);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(n - 1);
        else return;
        e.preventDefault();
      }}
    >
      <ol className="as-rail" aria-label="The steps">
        {steps.map((s, i) => (
          <li key={s.id}>
            <button className={`as-rail-step ${i === n ? 'on' : ''} ${i < n ? 'past' : ''}`} onClick={() => go(i)}>
              <span className="as-rail-n">{i < n ? <Check size={11} strokeWidth={3} /> : i + 1}</span>
              <span className="as-rail-text">
                <b>{s.title}</b>
                {s.assembly && <i>{s.assembly}</i>}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <StepCard key={step.id} step={step} n={n} steps={steps} go={go} />
    </div>
  );
}

function StepCard({ step, n, steps, go }: { step: WrittenStep; n: number; steps: WrittenStep[]; go(i: number): void }) {
  const project = useApp((s) => s.project)!;
  const select = useApp((s) => s.select);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const openWindow = useApp((s) => s.openWindow);
  // What this step fits in colour, and where it goes faded round it.
  const scene = useMemo(() => stepScene(project, step), [project, step]);
  const parts = step.parts;
  const fitted = step.kit.filter((k) => !k.fastener);
  const fasteners = step.kit.filter((k) => k.fastener);
  const showInRobot = () => {
    select(parts);
    setWorkspace('assembly');
  };
  return (
    <article className="as-card">
      <div className="as-hero">
        <ScenePicture ids={scene.ids} ghosts={scene.ghosts} width={560} height={300} title={`${step.title}: in colour what this step fits, faded where it goes`} />
        <span className="as-hero-n">
          Step {n + 1} of {steps.length}
        </span>
        {scene.ids.length > 0 && scene.ghosts.length > 0 && <span className="as-hero-key">{scene.where ? `${scene.where} · ` : ''}In colour: this step · faded: where it goes</span>}
      </div>
      <header className="as-card-head">
        <h3>{step.title}</h3>
        {step.assembly && step.assemblyId && (
          <button className="as-chip" title="Open this sub-assembly by itself, in a window of its own" onClick={() => openWindow({ assembly: step.assemblyId! })}>
            {step.assembly}
            <ArrowUpRight size={12} />
          </button>
        )}
      </header>
      {step.text && <p className="as-text">{step.text}</p>}
      {step.tools.length > 0 && (
        <div className="as-tools">
          <Wrench size={13} />
          {step.tools.map((t) => (
            <span key={t} className="as-tool">
              {t}
            </span>
          ))}
        </div>
      )}
      {fitted.length > 0 && (
        <>
          <div className="as-label">What goes in</div>
          <div className="as-parts">
            {fitted.map((k) => (
              <PartTile key={k.moduleId} line={k} />
            ))}
          </div>
        </>
      )}
      {fasteners.length > 0 && (
        <>
          <div className="as-label">Held by</div>
          <div className="as-parts small">
            {fasteners.map((k) => (
              <PartTile key={k.moduleId} line={k} small />
            ))}
          </div>
        </>
      )}
      <footer className="as-foot">
        <button className="btn" disabled={n === 0} onClick={() => go(n - 1)}>
          <ArrowLeft size={14} /> Previous
        </button>
        {parts.length > 0 && (
          <button className="btn ghost" title="Select these parts in the robot" onClick={showInRobot}>
            <Crosshair size={14} /> Show in the robot
          </button>
        )}
        <span className="as-foot-gap" />
        {n < steps.length - 1 ? (
          <button className="btn primary" onClick={() => go(n + 1)}>
            Next: {steps[n + 1].title.length > 34 ? `${steps[n + 1].title.slice(0, 32)}…` : steps[n + 1].title} <ArrowRight size={14} />
          </button>
        ) : (
          <span className="as-done">
            <Check size={14} /> The last step
          </span>
        )}
      </footer>
    </article>
  );
}

/** One kind of part a step fits: its picture, how many, its name and designators — a click opens it by itself. */
function PartTile({ line, small }: { line: KitLine; small?: boolean }) {
  const lookup = useLookup();
  const openWindow = useApp((s) => s.openWindow);
  return (
    <button className="as-part" title={`${line.name} — open it by itself, to turn it round`} onClick={() => openWindow({ part: line.refs[0] })}>
      <PartThumb def={lookup(line.moduleId)} size={small ? 36 : 58} />
      <span className="as-part-text">
        <b>
          {line.quantity} × {line.name}
        </b>
        <span className="mono">{refRanges(line.refs, 28)}</span>
        {line.made && <i>made for it</i>}
      </span>
    </button>
  );
}
