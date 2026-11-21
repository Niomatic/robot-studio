import { Check, Crosshair, Eye, LoaderCircle, MousePointer2, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { HoleSpecification, ThreadSpecification } from './HoleSpecification';
import { WizardPositions } from './WizardPositions';
import { WizardSection } from './WizardSection';
import type { WizardPanelProps } from './types';
import './wizard.css';

export function HoleWizardPanel(p: WizardPanelProps) {
  const [positions, setPositions] = useState(false);
  const { value } = p;
  const shaft = value.op === 'externalThread';
  const tapped = !shaft && value.profile?.type === 'tapped';
  const noun = shaft ? 'thread' : tapped ? 'tapped hole' : 'hole';
  const action = !shaft && p.positions.length > 1 ? `Accept ${p.positions.length} ${noun}s` : `Accept ${noun}`;
  const selected = p.positions[p.activePosition];
  const duplicate = /positions\[(\d+)\] duplicates a hole position/.exec(p.error ?? '');
  const error = duplicate ? `Set a different centre for position ${Number(duplicate[1]) + 2}. It shares a centre and axis with another hole.` : p.error;
  return <div className="hole-wizard" aria-label={shaft ? 'External thread settings' : 'Hole Wizard settings'}>
    <div className="wizard-pages" role="group" aria-label="Wizard steps">
      <button type="button" aria-pressed={!positions} onClick={() => setPositions(false)}><SlidersHorizontal size={14} />Specification</button>
      <button type="button" aria-pressed={positions} onClick={() => setPositions(true)}><Crosshair size={14} />{shaft ? 'Position' : 'Positions'}{!shaft && <small>{p.positions.length}</small>}</button>
    </div>
    <div className="wizard-body">
      <div className="cad-preview-views" role="group" aria-label="Preview display">
        <button type="button" aria-pressed={!p.resultView} disabled={!selected || p.busy || p.picking} onClick={() => p.onResultView(false)}><i data-cut />Machined faces</button>
        <button type="button" aria-pressed={p.resultView} disabled={!selected || p.busy || p.picking} onClick={() => p.onResultView(true)}><Eye size={14} />Result</button>
      </div>
      {positions ? <WizardPositions {...p} /> : <>
        <div className="wizard-placement">
          <button className="btn sm" type="button" aria-pressed={p.picking} disabled={p.busy}
            onClick={() => p.picking ? p.onCancelPick() : p.onPick('replace')}><MousePointer2 size={14} />
            {shaft ? 'Pick shaft on model' : selected ? 'Reposition on face' : 'Place on face'}</button>
          {selected && <code title="Active position in millimetres">{selected.at.map((n) => Number(n.toFixed(2))).join(' , ')} mm</code>}
        </div>
        <WizardSection value={value} />
        {shaft ? <ThreadSpecification value={value} onChange={p.onChange} /> : <HoleSpecification value={value} onChange={p.onChange} />}
      </>}
      {error && <p className="wizard-error" role="alert">{error}</p>}
    </div>
    <footer className="wizard-actions">
      <button className="btn sm" type="button" onClick={p.onCancel} disabled={p.busy}><X size={13} />Cancel</button>
      <span className="wizard-validating" role="status" aria-atomic="true">{p.validating && <><LoaderCircle className="spin" aria-hidden="true" size={14} />Checking solid…</>}</span>
      <button className="btn sm primary" type="button" onClick={p.onApply} disabled={!p.canApply || p.validating || p.busy}><Check size={14} />{action}</button>
    </footer>
  </div>;
}
