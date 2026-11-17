import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { createProject, makeLookup } from '@core/project';
import { boardConfigurationDraft } from '../boardConfigurationDraft';
import { BoardStackPreview } from './BoardStackPreview';
import { StackupSettings } from './StackupSettings';
import { RuleDiagram } from './RuleDiagram';
import { NetClassSettings } from './NetClassSettings';
import { ViaDiagram } from './ViaDiagram';
import { formatPcbLength } from '@core/pcbUnits';
import { addLayerPair, scaleStack, setSingleSided } from './stackEdit';

it('renders actual draft board proportions and copper/dielectric depths for every supported layer count', () => {
  const draft = boardConfigurationDraft(createProject('Actual stack').pcb); draft.width = 160; draft.height = 100; draft.stackup = scaleStack(draft.stackup, 2.4);
  const stacks = [setSingleSided(draft.stackup, 'top'), draft.stackup];
  while (stacks.at(-1)!.copperLayers < 10) stacks.push(addLayerPair(stacks.at(-1)!));
  for (const stackup of stacks) {
    const count = stackup.copperLayers, view = { ...draft, stackup };
    const markup = renderToStaticMarkup(<BoardStackPreview draft={view} />);
    expect(markup).toContain(`data-width="160" data-height="100" data-thickness="${stackup.thickness}"`);
    expect(stackup.thickness).toBeCloseTo(2.4, 3);
    expect(markup.match(/data-stack-layer=/g)).toHaveLength(count);
    const depths = [...markup.matchAll(/data-depth-mm="([^"]+)"/g)].map((match) => Number(match[1]));
    expect(depths[0]).toBe(0); if (count > 1) expect(depths.at(-1)).toBeCloseTo(stackup.thickness - .035, 6);
    expect(markup).toContain('thickness enlarged for clarity');
    const editor = renderToStaticMarkup(<StackupSettings draft={view} change={() => {}} />);
    expect(editor.match(/class="pcb-stack-row copper/g)).toHaveLength(count);
    expect(editor.match(/class="pcb-stack-row dielectric/g)).toHaveLength(Math.max(1, count - 1));
  }
  const before = renderToStaticMarkup(<BoardStackPreview draft={draft} />);
  draft.width = 100; draft.stackup.copperThickness = .07;
  expect(renderToStaticMarkup(<BoardStackPreview draft={draft} />)).not.toBe(before);
});

it('updates rule geometry with edited values and never emits invalid SVG coordinates for blank form fields', () => {
  const width = (value: number) => renderToStaticMarkup(<RuleDiagram kind="width" width={value} />);
  expect(width(.25)).toContain('stroke-width="12.5"'); expect(width(.6)).toContain('stroke-width="30"');
  const via = renderToStaticMarkup(<ViaDiagram drill={.4} diameter={.8} thickness={1.6} copperLayers={4} units="mm" />);
  expect(via).toContain('rx="30.5"'); expect(via).toContain('0.4 mm'); expect(via).toContain('Annular copper');
  expect(renderToStaticMarkup(<RuleDiagram kind="clearance" clearance={.2} />)).not.toBe(renderToStaticMarkup(<RuleDiagram kind="clearance" clearance={.4} />));
  for (const kind of ['width', 'clearance'] as const) {
    const markup = renderToStaticMarkup(<RuleDiagram kind={kind} width={NaN} clearance={NaN} />);
    expect(markup).toContain('Enter valid dimensions'); expect(markup).not.toMatch(/(?:NaN|Infinity)/);
  }
  const draft = boardConfigurationDraft(createProject('Blank dimension').pcb); draft.width = NaN;
  const unavailable = renderToStaticMarkup(<BoardStackPreview draft={draft} />);
  expect(unavailable).toContain('role="status"'); expect(unavailable).not.toContain('<svg');
  const invalidVia = renderToStaticMarkup(<ViaDiagram drill={NaN} diameter={.8} thickness={1.6} copperLayers={2} units="in" />);
  expect(invalidVia).not.toMatch(/NaN|Infinity/); expect(invalidVia).toContain('Enter valid via');
});

it('converts every geometric diagram label while keeping the same actual land/hole and stack geometry', () => {
  const draft = boardConfigurationDraft(createProject('Display units').pcb);
  for (const units of ['mm', 'mil', 'in'] as const) {
    draft.units = units;
    const stack = renderToStaticMarkup(<StackupSettings draft={draft} change={() => {}} />);
    expect(stack).toContain(formatPcbLength(.035, units)); expect(stack).not.toContain('µm');
    const via = renderToStaticMarkup(<ViaDiagram drill={.4} diameter={.8} thickness={1.6} copperLayers={4} units={units} />);
    expect(via).toContain(`Ø ${formatPcbLength(.4, units)}`); expect(via).toContain(formatPcbLength(.2, units));
    expect(via).toContain('data-via-drill-mm="0.4" data-via-diameter-mm="0.8"');
    expect(via.match(/data-diagram-label=/g)).toHaveLength(5);
    const leaders = [...via.matchAll(/<g class="pcb-setup-leader".*?<path d="M[^\"]+H([\d.]+)".*?<text x="([\d.]+)"/g)];
    expect(leaders).toHaveLength(5);
    for (const match of leaders) expect(Math.abs(Number(match[1]) - Number(match[2]))).toBeGreaterThanOrEqual(8);
  }
});

it('keeps via leaders outside their label anchors at supported rule extremes in every unit', () => {
  for (const units of ['mm', 'mil', 'in'] as const) for (const [drill, diameter] of [[.2, .4], [3, 3.2], [3, 5]]) for (const thickness of [.4, 6]) {
    const markup = renderToStaticMarkup(<ViaDiagram drill={drill} diameter={diameter} thickness={thickness} copperLayers={6} units={units} />);
    expect(markup).not.toMatch(/NaN|Infinity/); expect(markup).toContain(formatPcbLength((diameter - drill) / 2, units));
    const leaders = [...markup.matchAll(/<g class="pcb-setup-leader".*?<path d="M[^\"]+H([\d.]+)".*?<text x="([\d.]+)"/g)];
    expect(leaders).toHaveLength(5);
    for (const match of leaders) expect(Math.abs(Number(match[1]) - Number(match[2]))).toBeGreaterThanOrEqual(8);
  }
});

it('shows real net membership and draft versus saved rules with only one selected class', () => {
  const current = createProject('Actual board nets'); current.nets = [{ id: 'N1', name: 'I2C SDA', nodes: [] }];
  const draft = structuredClone(current); draft.pcb.netClasses = { classes: [{ id: 'CTRL', name: 'Control', trackWidth: .3, minWidth: .2, maxWidth: .5, clearance: .25 }], assignments: [{ netId: 'N1', classId: 'CTRL' }] };
  const rules = boardConfigurationDraft(draft.pcb).rules;
  const markup = renderToStaticMarkup(<NetClassSettings current={current} draft={draft} lookup={makeLookup(draft, () => undefined)} rules={rules} value={draft.pcb.netClasses} change={() => {}} />);
  expect(markup).toContain('Net class for I2C SDA'); expect(markup).toContain('value="CTRL" selected=""');
  expect(markup).toContain('0.3 mm'); expect(markup).toContain('Saved 0.25 mm'); expect(markup).toContain('Draft · not applied');
  expect(markup.match(/aria-pressed="true"/g)).toHaveLength(1); expect(markup).toContain('Via Ø');
});
