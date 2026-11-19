import { CircleCheck, Crosshair, FlaskConical, Loader, Ruler, Slice, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { refRanges, type MakeGroup, type MakeItem, type PartFit } from '@core/build';
import { TOLERANCE_CLASS_LABEL } from '@core/drawing/tolerance';
import { MAKING_OP } from '@core/making';
import { materialSettingFor, materialValuesText, slotText } from '@core/materialSettings';
import type { ModuleDef } from '@core/types';
import type { Machine } from '@core/workshop';
import { DrawingDialog } from '@/features/inspector/sections/Drawing';
import { useApp } from '@/state/store';
import { SimulateButton, SliceLine, sliceParts, useSliceOf, useSlicing } from '@/features/build/workshop/SliceBar';
import { OP_ICON } from './ops';

const grams = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${g >= 100 ? Math.round(g) : Math.round(g * 10) / 10} g`);

/**
 * A made part opened in the Make sheet (brief 203): how it is made, step by step with what each step works on and the
 * numbers it is made with; its specification — material, size, mass, how exact, threads and fits; and making it on the
 * machine of the workshop — whether it fits, its slice, and the way to the printer.
 */
export function PartSpec({ item, group, def, fit, machine, printer }: { item: MakeItem; group: MakeGroup; def?: ModuleDef; fit?: PartFit; machine?: Machine; printer?: Machine }) {
  const select = useApp((s) => s.select);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const [drawing, setDrawing] = useState(false);
  return (
    <div className="mk-spec">
      <section className="mk-spec-col">
        <h4>How it is made</h4>
        {item.stock && (
          <p className="mk-from">
            Cut from <b>{item.stock}</b>
          </p>
        )}
        {group.shop === 'pcb' ? (
          <p className="mk-muted">Made by a board house together with its copper, from the fabrication files of step 3 · Circuit boards.</p>
        ) : item.steps.length ? (
          <ol className="mk-steps">
            {item.steps.map((s, i) => {
              const Icon = OP_ICON[s.op];
              return (
                <li key={i} title={MAKING_OP[s.op].what}>
                  <span className={`mk-step-icon ${i === 0 ? 'shape' : ''}`}>
                    <Icon size={13} />
                  </span>
                  <span className="mk-step-text">
                    <b>
                      {s.label}
                      {s.on && <em> · {s.on}</em>}
                    </b>
                    {s.facts && s.facts.length > 0 && <span className="mk-facts">{s.facts.join(' · ')}</span>}
                    {s.note && <i>{s.note}</i>}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mk-muted">Its route is not said yet — the step that gives it its shape and what is done after. The agent that designs it sets it (set_making).</p>
        )}
        {item.said && <p className="mk-said">{item.said}</p>}
      </section>

      <section className="mk-spec-col">
        <h4>Specification</h4>
        <dl className="mk-dl">
          <Row k="Material">{group.material ?? <span className="mk-warn">Not said</span>}</Row>
          {item.size_mm && <Row k="Size">{item.size_mm.map((n) => Math.round(n * 10) / 10).join(' × ')} mm</Row>}
          {item.mass_g !== undefined && (
            <Row k="Mass">
              {grams(item.mass_g)} each{item.quantity > 1 ? ` · ${grams(item.mass_g * item.quantity)} for all ${item.quantity}` : ''}
            </Row>
          )}
          <Row k="How exact">{item.tolerance ? `ISO 2768-${item.tolerance} · ${TOLERANCE_CLASS_LABEL[item.tolerance]}` : <span className="mk-warn">No general tolerance</span>}</Row>
          {item.threads.length > 0 && <Row k="Threads">{item.threads.join(', ')}</Row>}
          {item.fits.length > 0 && <Row k="Fits">{item.fits.join(' · ')}</Row>}
          <Row k={item.quantity === 1 ? 'Part' : `${item.quantity} parts`}>
            <span className="mono">{refRanges(item.refs, 60)}</span>
          </Row>
        </dl>
      </section>

      <section className="mk-spec-col">
        <h4>{printer ? 'On the printer' : 'On the machine'}</h4>
        {machine ? (
          fit ? (
            <p className={`mk-fit ${fit.fit.fits}`}>
              {fit.fit.fits === 'yes' ? <CircleCheck size={13} /> : <TriangleAlert size={13} />}
              <span>{fit.fit.fits === 'yes' ? `It fits ${machine.name}${item.print?.down ? ' as it is printed' : ''}.` : fit.fit.text}</span>
            </p>
          ) : (
            <p className="mk-muted">Made on {machine.name}; its size is known once it has an exact solid.</p>
          )
        ) : (
          <p className="mk-muted">The workshop has no machine for it yet: nothing checks that it fits one.</p>
        )}
        {machine && group.material && <MaterialLine machine={machine} material={group.material} sheet={item.sheet_mm} />}
        {printer && <Slicing item={item} printer={printer} />}
        <div className="mk-spec-actions">
          <button
            className="btn sm ghost"
            onClick={() => {
              select(item.refs);
              setWorkspace('assembly');
            }}
          >
            <Crosshair size={13} /> Show in the robot
          </button>
          {def && item.formats.includes('pdf') && (
            <button className="btn sm ghost" onClick={() => setDrawing(true)}>
              <Ruler size={13} /> Its drawing
            </button>
          )}
        </div>
      </section>
      {drawing && def && <DrawingDialog def={def} onClose={() => setDrawing(false)} />}
    </div>
  );
}

/**
 * How the machine works the part's material (brief 207): the setting for its sheet's thickness, else for the material —
 * for a printer what its slicer is told, for a laser, a mill or a lathe what is set on the machine. None yet: the way to it.
 */
function MaterialLine({ machine, material, sheet }: { machine: Machine; material: string; sheet?: number }) {
  const open = useApp((s) => s.setWorkshopDialog);
  const setting = materialSettingFor(machine.materialSettings, material, sheet);
  const slot = slotText({ material, ...(sheet !== undefined && machine.kind === 'laser' ? { thickness_mm: sheet } : {}) });
  return setting ? (
    <p className="mk-setting" title={setting.note}>
      <FlaskConical size={13} />
      <span>
        <b>{slotText(setting)}</b> {materialValuesText(machine.kind, setting)} <em className={`mk-setting-src ${setting.source}`}>{setting.source}</em>
      </span>
    </p>
  ) : (
    <p className="mk-muted">
      {machine.name} has no setting for {slot} yet{machine.kind === 'printer' ? ': its slicer profile decides' : ''}.{' '}
      <button className="bd-link" onClick={() => open({ machine: machine.id, tab: 'materials' })}>
        Set it up
      </button>
    </p>
  );
}

const Row = ({ k, children }: { k: string; children: ReactNode }) => (
  <>
    <dt>{k}</dt>
    <dd>{children}</dd>
  </>
);

/** A printed part against its printer: its slice and the way to the printer, or the one thing that is missing. */
function Slicing({ item, printer }: { item: MakeItem; printer: Machine }) {
  const open = useApp((s) => s.setWorkshopDialog);
  const { why, result, stale } = useSliceOf(item, printer);
  const busy = useSlicing();
  const mine = busy.ids.has(item.moduleId);
  if (why) {
    return (
      <div className="mk-slice none">
        <span>{why}.</span>
        {item.formats.includes('stl') && (
          <button className="btn sm" onClick={() => open({ machine: printer.id, tab: 'slicer' })}>
            Set it up…
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="mk-slice">
      {result && <SliceLine item={item} result={result} stale={stale} machine={printer} />}
      <button className={`btn sm ${result && !stale ? '' : 'primary'}`} disabled={busy.name !== null} title={`Slices it for ${printer.name}: print time, filament and the G-code`} onClick={() => void sliceParts(printer, [item])}>
        {mine ? <Loader size={13} className="spin" /> : <Slice size={13} />}
        {mine ? 'Slicing…' : result ? 'Slice again' : `Slice it for ${printer.name}`}
      </button>
      {result && <SimulateButton moduleId={item.moduleId} machine={result.machine} />}
    </div>
  );
}
