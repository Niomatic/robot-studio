import { ArrowLeftRight, CircleDot, MoveHorizontal } from 'lucide-react';
import type { PcbRuleOverrides, PcbStackup } from '@core/pcbConfiguration';
import type { PcbUnits } from '@core/pcbUnits';
import { RuleDiagram } from './RuleDiagram';
import { ViaDiagram } from './ViaDiagram';
import { BoardLengthInput } from './BoardLengthInput';

const LABELS: Record<keyof PcbRuleOverrides, string> = { signalWidth: 'Signal route width', powerWidth: 'Power route width', clearance: 'Copper clearance', edgeClearance: 'Board edge clearance', viaDrill: 'Through-via drill', viaDiameter: 'Through-via diameter' };
export function RulesSettings({ rules, units, stackup, change }: { rules: PcbRuleOverrides; units: PcbUnits; stackup: PcbStackup; change(patch: Partial<PcbRuleOverrides>): void }) {
  const field = (key: keyof PcbRuleOverrides) => <label className="pcb-field" key={key}><span>{LABELS[key]} · {units}</span><BoardLengthInput units={units} value={rules[key]} step={.05} change={(value) => change({ [key]: value })} /></label>;
  return <>
    <section className="pcb-setup-card pcb-setup-via-card"><div><ViaDiagram drill={rules.viaDrill} diameter={rules.viaDiameter} thickness={stackup.thickness} copperLayers={stackup.copperLayers} units={units} /><p className="pcb-setup-diagram-note">Through-via section · depth enlarged for clarity. Barrel plating is schematic; its thickness is not assumed.</p></div><div><h3><CircleDot size={16} />Through-via geometry</h3><div className="pcb-fields">{field('viaDrill')}{field('viaDiameter')}</div><p className="pcb-note">The copper land surrounds the finished drill. The plated barrel connects every copper layer.</p><p className="pcb-setup-callout">Clearance is measured from the copper edge. Use limits confirmed by your fabricator.</p></div></section>
    <div className="pcb-setup-rule-grid">
      <section className="pcb-setup-card"><h3><MoveHorizontal size={16} />Track widths</h3><RuleDiagram units={units} kind="width" width={rules.signalWidth} /><div className="pcb-fields">{field('signalWidth')}{field('powerWidth')}</div><p className="pcb-note">Default widths for unassigned signal and power nets.</p></section>
      <section className="pcb-setup-card"><h3><ArrowLeftRight size={16} />Copper clearance</h3><RuleDiagram units={units} kind="clearance" clearance={rules.clearance} /><div className="pcb-fields">{field('clearance')}{field('edgeClearance')}</div><p className="pcb-note">Copper-to-copper clearance is measured edge to edge.</p></section>
    </div><p className="pcb-note">Assigned net classes supply their own rules; differential coupling remains separate. Settings do not resize existing copper. Run native DRC after applying and before fabrication.</p>
  </>;
}
