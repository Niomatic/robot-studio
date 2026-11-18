import { Grid3x3, ListChecks, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { ercRule } from '@core/schematicErc';
import { DEFAULT_PIN_MAP, ERC_DEFAULT_SEVERITIES, ERC_LEVEL_WORDS, ERC_PIN_KIND_WORDS, ERC_PIN_KINDS, ercPinMap, ercSeverities, type ErcLevel, type ErcSeverity } from '@core/schematicErcSettings';
import { dispatch, useApp } from '@/state/store';
import { Tabs } from '@/ui/Tabs';
import { SchematicModal } from '@/features/wiring/SchematicModal';
import '@/features/wiring/schematicErc.css';

/** The rules as a person looks for them: what a pin needs, then wires and labels, names, buses, parts, libraries. */
const GROUPS: { title: string; rules: string[] }[] = [
  { title: 'Pins', rules: ['pin_not_connected', 'pin_not_driven', 'power_pin_not_driven', 'missing_power_pin', 'missing_input_pin', 'missing_bidi_pin', 'no_connect_connected', 'no_connect_dangling'] },
  { title: 'Wires and labels', rules: ['wire_dangling', 'unconnected_wire_endpoint', 'endpoint_off_grid', 'four_way_junction', 'label_dangling', 'global_label_dangling', 'single_global_label', 'label_multiple_wires'] },
  { title: 'Names', rules: ['multiple_net_names', 'similar_labels', 'similar_power', 'similar_label_and_power', 'same_local_global_label', 'hier_label_mismatch', 'duplicate_sheet_names', 'conflicting_netclasses', 'undefined_netclass', 'unresolved_variable'] },
  { title: 'Buses', rules: ['bus_definition_conflict', 'bus_entry_needed', 'bus_to_bus_conflict', 'bus_to_net_conflict', 'net_not_bus_member'] },
  { title: 'Parts and units', rules: ['duplicate_reference', 'unannotated', 'extra_units', 'missing_unit', 'different_unit_footprint', 'different_unit_net', 'unit_value_mismatch'] },
  { title: 'Libraries', rules: ['footprint_link_issues', 'footprint_filter', 'lib_symbol_issues', 'lib_symbol_mismatch', 'simulation_model_issue'] },
];
const SEVERITY_WORDS: Record<ErcSeverity, string> = { error: 'Error', warning: 'Warning', ignore: 'Ignore' };
const NEXT: Record<ErcLevel, ErcLevel> = { 0: 1, 1: 2, 2: 0 };

/**
 * How strict KiCad's electrical rule check is (brief 166, S3): each rule an error, a warning or ignored, and the pin conflicts
 * map — which kinds of pin may share a net — as KiCad's own settings have them, kept with the project. A draft until Save.
 */
export function SchematicErcSettings({ close }: { close(): void }) {
  const own = useApp((s) => s.project?.ercSettings);
  const [tab, setTab] = useState<'rules' | 'pins'>('rules');
  const [severities, setSeverities] = useState(() => ercSeverities(own));
  const [map, setMap] = useState(() => ercPinMap(own));
  const [busy, setBusy] = useState(false);
  const changedRules = Object.keys(ERC_DEFAULT_SEVERITIES).filter((rule) => severities[rule] !== ERC_DEFAULT_SEVERITIES[rule]).length;
  const changedCells = map.reduce((sum, row, i) => sum + row.filter((level, j) => j <= i && level !== DEFAULT_PIN_MAP[i][j]).length, 0);
  const setCell = (i: number, j: number) => setMap((now) => {
    const next = now.map((row) => [...row]), level = NEXT[now[i][j]];
    next[i][j] = level; next[j][i] = level;
    return next;
  });
  const save = async () => {
    if (busy) return;
    setBusy(true);
    const asked = Object.fromEntries(Object.keys(ERC_DEFAULT_SEVERITIES).map((rule) => [rule, severities[rule] === ERC_DEFAULT_SEVERITIES[rule] ? null : severities[rule]]));
    const result = await dispatch({ type: 'schematic.erc.settings', severities: asked, pinMap: changedCells ? map : null });
    setBusy(false);
    if (result) close();
  };
  return <SchematicModal wide title="Rule check settings" description="How strict KiCad's electrical rule check is for this robot. Kept with the project and written into the KiCad project the check runs on." close={close}>
    <form className="schematic-erc-settings" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <Tabs<'rules' | 'pins'> tab={tab} onPick={setTab} label="Rule check settings" tabs={[
        { id: 'rules', label: changedRules ? `Rules · ${changedRules} changed` : 'Rules', icon: <ListChecks size={14} /> },
        { id: 'pins', label: changedCells ? `Pin conflicts · ${changedCells} changed` : 'Pin conflicts', icon: <Grid3x3 size={14} /> },
      ]} />
      <div className="schematic-erc-settings-body">
        {tab === 'rules' ? GROUPS.map((group) => <section key={group.title}>
          <h4>{group.title}</h4>
          {group.rules.map((rule) => {
            const words = ercRule(rule), now = severities[rule], fallback = ERC_DEFAULT_SEVERITIES[rule];
            return <div key={rule} className={'schematic-erc-rule' + (now !== fallback ? ' changed' : '')}>
              <span><b>{words.label}</b><small>{words.what}{now !== fallback ? ` KiCad's default: ${SEVERITY_WORDS[fallback].toLowerCase()}.` : ''}</small></span>
              <div className="seg" role="radiogroup" aria-label={words.label}>
                {(['error', 'warning', 'ignore'] as const).map((level) => <button key={level} type="button" role="radio" aria-checked={now === level} className={(now === level ? 'on ' : '') + level} onClick={() => setSeverities((all) => ({ ...all, [rule]: level }))}>{SEVERITY_WORDS[level]}</button>)}
              </div>
            </div>;
          })}
        </section>) : <div className="schematic-erc-matrix-wrap">
          <p>Two pins on one net whose kinds meet in a cell: fine, a warning or an error (KiCad's "pins in conflict"). A click on a cell changes it; a pair of kinds has one answer both ways round.</p>
          <table className="schematic-erc-matrix">
            <thead><tr><th />{ERC_PIN_KINDS.map((kind) => <th key={kind} title={ERC_PIN_KIND_WORDS[kind].label}>{ERC_PIN_KIND_WORDS[kind].short}</th>)}</tr></thead>
            <tbody>{ERC_PIN_KINDS.map((row, i) => <tr key={row}>
              <th>{ERC_PIN_KIND_WORDS[row].label}</th>
              {ERC_PIN_KINDS.map((column, j) => {
                if (j > i) return <td key={column} />;
                const level = map[i][j], words = `${ERC_PIN_KIND_WORDS[row].label} with ${ERC_PIN_KIND_WORDS[column].label.toLowerCase()}: ${ERC_LEVEL_WORDS[level].toLowerCase()}`;
                return <td key={column}><button type="button" className={`schematic-erc-cell l${level}${level !== DEFAULT_PIN_MAP[i][j] ? ' changed' : ''}`} title={words} aria-label={words} onClick={() => setCell(i, j)}>{level === 2 ? 'E' : level === 1 ? 'W' : ''}</button></td>;
              })}
            </tr>)}</tbody>
          </table>
          <div className="schematic-erc-legend"><span><i className="l0" />Fine</span><span><i className="l1" />Warning</span><span><i className="l2" />Error</span><span><i className="changed" />Not KiCad's default</span></div>
        </div>}
      </div>
      <footer>
        <button type="button" className="btn" disabled={!changedRules && !changedCells} onClick={() => { setSeverities({ ...ERC_DEFAULT_SEVERITIES }); setMap(DEFAULT_PIN_MAP.map((row) => [...row])); }}><RotateCcw size={13} />KiCad's defaults</button>
        <span className="spacer" />
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </footer>
    </form>
  </SchematicModal>;
}
