import { PCB_RULE_KEYS, type PcbRuleOverrides } from '@core/pcbConfiguration';

const LABELS: Record<keyof PcbRuleOverrides, string> = { signalWidth: 'Signal route width', powerWidth: 'Power route width', clearance: 'Copper clearance', edgeClearance: 'Board edge clearance', viaDrill: 'Through-via drill', viaDiameter: 'Through-via diameter' };
export function RulesSettings({ rules, change }: { rules: PcbRuleOverrides; change(patch: Partial<PcbRuleOverrides>): void }) {
  return <><div className="pcb-fields">{PCB_RULE_KEYS.map((key) => <label className="pcb-field" key={key}><span>{LABELS[key]} · mm</span><input type="number" step={.05} value={Number.isFinite(rules[key]) ? rules[key] : ''} onChange={(e) => change({ [key]: e.target.valueAsNumber })} /></label>)}</div><p className="pcb-note">Use the chosen fabricator’s limits. Changing these values does not certify the board; run a new rule check before generating fabrication files.</p></>;
}
