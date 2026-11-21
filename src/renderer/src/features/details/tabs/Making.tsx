import { Circle, CircleDot, Download, FileAxis3d, FileBox, PencilRuler, Ruler, ScrollText, SquareDashed } from 'lucide-react';
import type { ReactNode } from 'react';
import { TOLERANCE_CLASSES, TOLERANCE_CLASS_LABEL, featureLimits, formatLimits, generalTolerance } from '@core/drawing/tolerance';
import { MAKING_OP, bendFacts, describeRef, stockText } from '@core/making';
import { manufacturingProcesses, outlineUnavailable } from '@core/makingProcesses';
import { PROCESS_LABEL, type ModuleDef, type ToleranceClass } from '@core/types';
import { useMadeFiles } from '@/features/inspector/sections/HowMade';
import { Specs } from '@/features/inspector/sections/Specs';
import { dispatch, useApp } from '@/state/store';
import { Block, Fact, Meter, Stat } from '../blocks';
import { massText, sizeOf } from '../detailsModel';
import { PROCESS_ICON, PROCESS_WHAT, materialFacts, partColor } from '../process';
import { MakeIt } from './MakeIt';

/** One file a maker works from: what it is, what it is for, and the button that saves or opens it. */
function FileTile({ icon, name, what, title, disabled, onClick }: { icon: ReactNode; name: string; what: string; title?: string; disabled?: boolean; onClick(): void }) {
  return (
    <button className="dt-file" disabled={disabled} title={title ?? what} onClick={onClick}>
      <span className="ico">{icon}</span>
      <span className="grow">
        <b>{name}</b>
        <i>{what}</i>
      </span>
      <Download size={13} className="get" />
    </button>
  );
}

/**
 * Building a made part (briefs 36, 86, 129, 137, 201): the process and the material as two cards, making it on the machine of
 * the workshop — sliced and sent to the printer, for a printed part —, its route step by step and what it is cut from,
 * the files a maker needs, how much of it is material and how exact it has to be.
 */
export function Making({ def }: { def: ModuleDef }) {
  const made = def.manufacturing!;
  const count = useApp((s) => s.project!.parts.filter((p) => p.moduleId === def.id).length);
  // Only a part of this project can be changed; a library part shows what it carries.
  const own = useApp((s) => s.project!.customModules.some((m) => m.id === def.id));
  const setWorkspace = useApp((s) => s.setWorkspace);
  const { desktop, needsDesktop, save, saveOutline } = useMadeFiles(def);
  const ProcessIcon = PROCESS_ICON[made.process];
  const material = materialFacts(made.material);
  const processes = manufacturingProcesses(made);
  const sheet = processes.includes('laser-cut') || processes.includes('sheet-metal');
  const unavailable = outlineUnavailable(made);
  const solid = !!def.solid && made.process !== 'pcb';
  const longest = Math.max(...sizeOf(def));
  const allowed = made.tolerance ? generalTolerance(made.tolerance, longest) : null;
  const features = made.tolerances ?? [];
  const setTolerance = (tolerance: ToleranceClass | null) => void dispatch({ type: 'module.tolerances', id: def.id, tolerance });

  return (
    <>
      <div className="dt-pair">
        <div className="dt-card make">
          <span className="k">Process</span>
          <span className="ico">
            <ProcessIcon size={20} />
          </span>
          <b>{processes.map((process) => PROCESS_LABEL[process]).join(' · ')}</b>
          <i>{PROCESS_WHAT[made.process]}</i>
        </div>
        <div className="dt-card">
          <span className="k">Material</span>
          <span className="swatch" style={{ background: partColor(def) }} />
          <b>{made.material ?? 'Not chosen'}</b>
          <i>{material ? `${material.kind} · ${material.density}` : made.material ? 'as named by its designer' : 'say what it is made of'}</i>
        </div>
      </div>

      <MakeIt def={def} />

      {made.process !== 'pcb' && (
        <Block title="How it is made" right={made.steps?.length ? `${made.steps.length} ${made.steps.length === 1 ? 'step' : 'steps'}` : 'not said'}>
          {made.stock && (
            <p className="dt-from">
              Cut from <b>{stockText(made.stock)}</b>
            </p>
          )}
          {made.steps?.length ? (
            <ol className="dt-route">
              {made.steps.map((step, i) => (
                <li key={i} title={MAKING_OP[step.op].what}>
                  <span className="n">{i + 1}</span>
                  <span className="grow">
                    <b>{MAKING_OP[step.op].label}</b>
                    {step.on && <em>{step.on.map(describeRef).join(', ')}</em>}
                    {!!bendFacts(step.bend).length && <em>{bendFacts(step.bend).join(', ')}</em>}
                    {step.note && <i>{step.note}</i>}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="dt-note">Its route is not said yet: the step that gives it its shape, and what is done to it after. The agent that designs it sets it (set_making); until then a workshop cannot tell how to make it.</p>
          )}
        </Block>
      )}

      {solid && (
        <Block title="Files">
          <div className="dt-files">
            <FileTile icon={<FileBox size={17} />} name="STL" what="A mesh, for 3D printing" disabled={!desktop} title={needsDesktop} onClick={() => void save('stl')} />
            <FileTile icon={<FileAxis3d size={17} />} name="STEP" what="The exact solid, for CNC or CAD" disabled={!desktop} title={needsDesktop} onClick={() => void save('step')} />
            {sheet && <FileTile icon={<ScrollText size={17} />} name="DXF" what="The outline a laser cuts by, 1 : 1" disabled={!desktop || !!unavailable} title={unavailable ?? needsDesktop} onClick={() => void saveOutline()} />}
            <FileTile icon={<Ruler size={17} />} name="Drawing" what="Views, sizes, holes, tolerances" onClick={() => useApp.getState().openWindow({ drawing: def.id })} />
          </div>
          {def.parametric && (
            <button className="btn ghost sm" style={{ marginTop: 8 }} title="Change its numbers in Parts" onClick={() => setWorkspace('mechanical')}>
              <PencilRuler size={13} /> Edit the shape
            </button>
          )}
        </Block>
      )}

      <div className="dt-stats">
        <Stat icon={<Circle size={12} />} label="Each" value={def.mass_g !== undefined ? massText(def.mass_g) : '—'} sub="mass of one" />
        <Stat icon={<CircleDot size={12} />} label="To make" value={`× ${count}`} sub={count === 1 ? 'one piece' : 'identical pieces'} />
        <Stat icon={<Circle size={12} />} label="All of them" value={def.mass_g !== undefined ? massText(def.mass_g * count) : '—'} sub="material in total" />
      </div>

      {made.fill !== undefined && (
        <Block title="Fill" right={`${Math.round(made.fill * 100)} %`}>
          <Meter value={made.fill} tone="make" />
          <p className="dt-note">How much of its volume is material — walls and infill. Its mass follows from it.</p>
        </Block>
      )}

      {solid && (
        <Block title="How exact" right={made.tolerance ? `ISO 2768-${made.tolerance}` : 'not set'}>
          <div className="dt-classes" title="The general tolerance of every size that states none of its own (ISO 2768-1)">
            {TOLERANCE_CLASSES.map((c) => (
              <button key={c} className={made.tolerance === c ? 'on' : ''} disabled={!own} onClick={() => setTolerance(made.tolerance === c ? null : c)}>
                <b>{c}</b>
                {TOLERANCE_CLASS_LABEL[c]}
              </button>
            ))}
          </div>
          <p className="dt-note">
            {made.tolerance
              ? allowed !== null
                ? `Every size that states nothing of its own may be off by ±${allowed} mm on its longest side (${longest} mm), less on shorter ones.`
                : 'Every size that states nothing of its own follows this class.'
              : 'No general tolerance yet: a workshop cannot tell how exact this part has to be.'}
          </p>
          {features.length > 0 && (
            <div className="dt-fits">
              {features.map((t, i) => {
                const limits = featureLimits(t);
                return (
                  <div key={i} className="dt-fit" title={t.note}>
                    {t.feature === 'hole' ? <SquareDashed size={13} /> : <CircleDot size={13} />}
                    <span className="grow">
                      {t.feature === 'hole' ? 'Hole' : 'Shaft'} Ø{t.diameter}
                      {t.near ? ' (one)' : ''}
                    </span>
                    {t.thread && <b>{t.thread}</b>}
                    {t.fit && <b>{t.fit}</b>}
                    {limits && <span className="mono">{formatLimits(limits)}</span>}
                  </div>
                );
              })}
            </div>
          )}
          {(made.ra_um !== undefined || made.finish || made.revision) && (
            <div className="dt-facts">
              {made.ra_um !== undefined && <Fact k="surface roughness">Ra {made.ra_um} µm</Fact>}
              {made.finish && <Fact k="finish">{made.finish}</Fact>}
              {made.revision && <Fact k="drawing revision">{made.revision}</Fact>}
            </div>
          )}
        </Block>
      )}

      {made.note && (
        <Block title="For the maker">
          <p className="dt-quote">{made.note}</p>
        </Block>
      )}

      {made.process === 'pcb' && (
        <Block title="Circuit board">
          <p className="dt-note">Its copper, drills and the files a board house needs are in the PCB place.</p>
          <button className="btn sm" style={{ marginTop: 8 }} onClick={() => (def.board ? useApp.getState().openPcb(def.board.id) : setWorkspace('pcb'))}>
            Open PCB
          </button>
        </Block>
      )}

      {Object.keys(def.specs).length > 0 && <Specs def={def} />}
    </>
  );
}
