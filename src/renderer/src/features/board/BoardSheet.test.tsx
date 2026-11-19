import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { PcbPad } from '@core/pcb';
import { DEFAULT_PCB_VIEW } from '@core/pcbView';
import type { ModuleDef } from '@core/types';
import { BoardSheet } from './BoardSheet';
import { BoardNetLabels } from './labels/BoardNetLabels';
import type { BoardPathDraft } from './boardRouteDraft';

it('keeps both explicitly paired nets visible during native routing', () => {
  const project = createProject('Pair preview');
  project.pcb.traces = ['P', 'N'].map((netId, i) => ({ id: netId, netId, layer: 'top', width: .25, points: [[1, i + 1], [20, i + 1]] }));
  const draft = { netId: 'P', netIds: ['P', 'N'], net: 'Data', width: .25, source: { projectId: project.id, boardId: 'PCB1' }, expectedSource: 'native:1', stretches: [] };
  const markup = renderToStaticMarkup(<svg><BoardSheet project={project} lookup={() => undefined} pads={[]} rats={[]} view={DEFAULT_PCB_VIEW} selection={[]} copper={null} draft={draft} cursor={null} marks={[]} scale={15} onFootprint={() => {}} onPad={() => {}} onCopper={() => {}} /></svg>);
  expect(markup).toContain('data-net-id="P"'); expect(markup).toContain('data-net-id="N"');
  expect(markup).not.toContain('opacity:0.12');
});

it('previews manual through-vias and copper clearance using the assigned net class', () => {
  const project = createProject('Class preview');
  project.nets = [{ id: 'N1', name: 'Signal', nodes: [] }];
  project.pcb.netClasses = { classes: [{ id: 'DATA', name: 'Data', minWidth: .2, trackWidth: .25, maxWidth: .5, clearance: .4, viaDrill: .4, viaDiameter: .6 }], assignments: [{ netId: 'N1', classId: 'DATA' }] };
  const draft: BoardPathDraft = { netId: 'N1', net: 'Signal', width: .25, source: { projectId: project.id, boardId: 'PCB1' }, expectedSource: '1', stretches: [{ layer: 'top', points: [[5, 5], [10, 5]] }, { layer: 'bottom', points: [[10, 5], [15, 5]] }] };
  const markup = renderToStaticMarkup(<svg><BoardSheet project={project} lookup={() => undefined} pads={[]} rats={[]} view={DEFAULT_PCB_VIEW} selection={[]} copper={null} draft={draft} cursor={null} marks={[]} scale={15} onFootprint={() => {}} onPad={() => {}} onCopper={() => {}} /></svg>);
  expect(markup).toContain('class="via-ring" cx="10" cy="5" r="0.3"');
  expect(markup).toContain('class="pcb-route-clearance"');
  expect(markup).toContain('stroke-width="1.05"');
});

it('shows the current copper layer as it is and the others grey (brief 163), dims foreign nets and reveals pad identity at readable zoom', () => {
  const project = createProject('Display');
  project.pcb.traces = [{ id: 'T1', netId: 'N1', layer: 'top', width: .25, points: [[1, 1], [5, 5]] }, { id: 'T2', netId: 'N2', layer: 'top', width: .25, points: [[8, 1], [8, 5]] }, { id: 'T3', netId: 'N1', layer: 'bottom', width: .25, points: [[1, 1], [5, 5]] }];
  const props = { project, lookup: () => undefined, pads: [{ key: 'J1.1', number: '1', partId: 'J1', pinId: 'VCC', name: 'Supply', side: 'top' as const, x: 1, y: 1, size: [1.7, 1.7] as [number, number], drill: 1, shape: 'circle' as const, rotation: 90, netId: 'N1', net: 'VCC' }], rats: [], selection: [], copper: null, draft: null, cursor: null, marks: [], onFootprint() {}, onPad() {}, onCopper() {} };
  const view = { ...DEFAULT_PCB_VIEW, focusedNetId: 'N1', singleLayer: true, showPadLabels: true };
  const markup = renderToStaticMarkup(<svg><BoardSheet {...props} view={view} scale={15} /></svg>);
  expect(markup).toContain('<g data-layer-group="top">');
  expect(markup).toContain('<g class="pcb-muted" data-layer-group="bottom">');
  // A mask shown alone: every copper layer grey, the plated pad too.
  const mask = renderToStaticMarkup(<svg><BoardSheet {...props} view={{ ...view, currentLayer: 'top-mask' }} scale={15} /></svg>);
  expect(mask).toContain('<g class="pcb-muted" data-layer-group="top">');
  expect(mask).toContain('<g class="pcb-muted" data-pad="J1.1"');
  expect(markup).toContain('opacity:0.12');
  // The net is written inside its pad once it can be read (brief 165), its number above it when pad numbers are asked for.
  const labels = renderToStaticMarkup(<svg><BoardNetLabels project={project} pads={props.pads} view={view} scale={15} /></svg>);
  expect(labels).toContain('>VCC</text>');
  expect(labels).not.toContain('>1</text>');
  expect(renderToStaticMarkup(<svg><BoardNetLabels project={project} pads={props.pads} view={view} scale={20} /></svg>)).toContain('>1</text>');
  const overview = renderToStaticMarkup(<svg><BoardSheet {...props} view={view} scale={4} /></svg>);
  expect(renderToStaticMarkup(<svg><BoardNetLabels project={project} pads={props.pads} view={view} scale={4} /></svg>)).not.toContain('VCC');
  const hidden = renderToStaticMarkup(<svg><BoardSheet {...props} view={{ ...view, hiddenLayers: ['top'] }} scale={15} /></svg>);
  // Its eye hides the current layer itself; the others stay grey.
  expect(hidden).not.toContain('data-copper-layer="top"');
  expect(hidden).toContain('<g class="pcb-muted" data-layer-group="bottom">');
});

it('uses layer copper and common plated-pad colors while retaining physical shapes, drills and pad identities', () => {
  const project = createProject('EDA appearance');
  const module: ModuleDef = { id: 'connector', name: 'Connector', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, footprint: { width: 10, height: 6 } };
  project.parts = [{ id: 'J1', name: 'Connector', moduleId: module.id, position: [0, 0, 0], rotation: [0, 0, 0] }];
  project.pcb.placements.J1 = { x: 14, y: 20, rotation: 270, side: 'bottom' };
  project.pcb.traces = [{ id: 'T1', netId: 'N1', layer: 'top', width: .3, points: [[1, 2], [14, 2]] }, { id: 'T2', netId: 'N2', layer: 'bottom', width: .75, points: [[3, 4], [18, 4]] }];
  project.pcb.vias = [{ id: 'V1', netId: 'N1', at: [12, 8], diameter: 1.4, drill: .8 }];
  const pads: PcbPad[] = [
    { key: 'J1.1', number: '1', partId: 'J1', pinId: 'VCC', name: 'Supply', side: 'bottom', x: 10, y: 20, size: [2.2, 1.8], drill: 1, shape: 'rect', rotation: 270, netId: 'N1', net: 'VCC' },
    { key: 'J1.JP3.1', number: 'JP3.1', partId: 'J1', pinId: 'GND', name: 'Ground', side: 'bottom', x: 14, y: 20, size: [2.4, 1.6], drill: .9, shape: 'oval', rotation: 270, netId: 'N2', net: 'GND' },
    { key: 'J1.3', number: '3', partId: 'J1', pinId: 'NC', name: 'Unused', side: 'bottom', x: 18, y: 20, size: [1.7, 1.7], drill: .8, shape: 'circle', rotation: 270 },
  ];
  const before = JSON.stringify({ project, pads });
  const props = { project, lookup: () => module, pads, rats: [], selection: [], copper: null, draft: null, cursor: null, marks: [], onFootprint() {}, onPad() {}, onCopper() {} };
  const markup = renderToStaticMarkup(<svg><BoardSheet {...props} view={DEFAULT_PCB_VIEW} scale={15} /></svg>);
  expect(markup).toContain('class="pcb-eda-drawing"');
  // Off the current layer, a footprint's outline is faded toward grey but still picked (brief 167).
  expect(markup).toContain('class="fp-hit pcb-faded" pointer-events="all"');
  // The component is picked under the copper: a track over it takes the pointer (brief 178); its drawn body takes none.
  expect(markup.indexOf('class="fp-hit')).toBeLessThan(markup.indexOf('data-track-hit="T1"'));
  expect(markup).toContain('class="fp-body pcb-faded" pointer-events="none"');
  const routing = renderToStaticMarkup(<svg><BoardSheet {...props} view={DEFAULT_PCB_VIEW} routing routeProblems={[{ kind: 'trace', message: 'Clearance failure', at: [12.34, 21.56] }]} scale={15} /></svg>);
  expect(routing).toContain('class="fp-hit pcb-faded" pointer-events="none"');
  expect(routing).toContain('class="pad"');
  expect(routing).toContain('data-track-hit="T1"');
  expect(routing).toContain('data-route-violation="trace" transform="translate(12.34,21.56)"');
  expect(markup).toContain('stroke:var(--copper-top)');
  expect(markup).toContain('stroke:var(--copper-bottom);opacity:0.72');
  expect(markup).toContain('stroke-width="0.3"');
  expect(markup).toContain('stroke-width="0.75"');
  expect(markup).toContain('points="1,2 14,2"');
  expect(markup.match(/fill:var\(--pcb-2d-pad\)/g)).toHaveLength(3);
  expect(markup).not.toContain('hsl(');
  expect(markup).toContain('translate(10,20) rotate(-270)');
  expect(markup).toContain('width="2.2" height="1.8" rx="0"');
  expect(markup).toContain('width="2.4" height="1.6" rx="0.8"');
  expect(markup).toContain('class="pad-hole" r="0.5"');
  expect(markup).toContain('data-first-pad="J1.1"');
  expect(markup).not.toContain('data-first-pad="J1.JP3.1"');
  expect(JSON.stringify({ project, pads })).toBe(before);
  const noReferences = renderToStaticMarkup(<svg><BoardSheet {...props} view={{ ...DEFAULT_PCB_VIEW, showReferences: false }} scale={15} /></svg>);
  expect(noReferences).not.toContain('data-first-pad=');
});

it('turns the cursor along each segment and shows the corners of the selected track where Select can edit copper (brief 152)', () => {
  const project = createProject('Copper edit');
  project.pcb.traces = [{ id: 'TR1', netId: 'N1', layer: 'top', width: .25, points: [[1, 1], [10, 1]] }, { id: 'TR2', netId: 'N1', layer: 'top', width: .25, points: [[10, 1], [10, 9]] }];
  project.pcb.vias = [{ id: 'VI1', netId: 'N1', at: [10, 9], drill: .4, diameter: .8 }];
  const props = { project, lookup: () => undefined, pads: [], rats: [], view: DEFAULT_PCB_VIEW, selection: [], draft: null, cursor: null, marks: [], scale: 15, onFootprint() {}, onPad() {}, onCopper() {} };
  const plain = renderToStaticMarkup(<svg><BoardSheet {...props} copper="TR1" /></svg>);
  expect(plain).toContain('data-track-edge="0"'); expect(plain).not.toContain('cursor:url'); expect(plain).not.toContain('pcb-track-corner');
  const editing = renderToStaticMarkup(<svg><BoardSheet {...props} copper="TR1" editing={{ slide: true, drag: true }} /></svg>);
  expect(editing.match(/cursor:url/g)).toHaveLength(2);
  expect(editing).toContain('ns-resize'); expect(editing).toContain('ew-resize');
  expect(editing.match(/class="pcb-track-corner"/g)).toHaveLength(1);
  expect(editing).toContain('data-track-corner="TR1" x="9.766666666666667"');
  expect(editing).toMatch(/class="via-ring"[^>]*style="cursor:move"/);
  const routing = renderToStaticMarkup(<svg><BoardSheet {...props} copper="TR1" routing editing={{ slide: true, drag: true }} /></svg>);
  expect(routing).not.toContain('cursor:url'); expect(routing).not.toContain('pcb-track-corner');
});

it('marks a locked component with a small padlock after its reference, the same size at any zoom, with no disc (brief 188)', () => {
  const project = createProject('Locks');
  const def = { id: 'mcu', name: 'Controller', category: 'controller', domain: 'electronic', specs: {}, geometry: { primitives: [] }, footprint: { width: 20, height: 10 }, pins: [] } as unknown as ModuleDef;
  project.parts = [{ id: 'U1', name: 'Controller', moduleId: 'mcu', position: [0, 0, 0], rotation: [0, 0, 0] }, { id: 'U2', name: 'Other', moduleId: 'mcu', position: [0, 0, 0], rotation: [0, 0, 0] }];
  project.pcb.placements = { U1: { x: 30, y: 30, rotation: 0, side: 'top', locked: true }, U2: { x: 70, y: 30, rotation: 0, side: 'top' } };
  const sheet = (scale: number, showReferences = true) => renderToStaticMarkup(<svg><BoardSheet project={project} lookup={() => def} pads={[]} rats={[]} view={{ ...DEFAULT_PCB_VIEW, showReferences }} selection={[]} copper={null} draft={null} cursor={null} marks={[]} scale={scale} onFootprint={() => {}} onPad={() => {}} onCopper={() => {}} /></svg>);
  const lock = (markup: string) => markup.match(/class="pcb-position-lock" transform="translate\(([-\d.]+),([-\d.]+)\) scale\(([-\d.e]+)\)"/);
  const at = lock(sheet(10))!;
  expect(sheet(10).match(/pcb-position-lock/g)).toHaveLength(1);
  expect(sheet(10)).not.toMatch(/pcb-position-lock[^>]*>\s*<circle/);
  // After "U1", on its line: right of the middle, at the reference's height (5 mm above the 10 mm courtyard, then 7 px).
  expect(Number(at[1])).toBeGreaterThan(30);
  expect(Number(at[2])).toBeCloseTo(30 - 5 - 7 / 10, 6);
  // Drawn in screen pixels: the scale is the zoom's inverse, so it keeps its size.
  expect(Number(at[3])).toBeCloseTo(1 / 10, 6);
  expect(Number(lock(sheet(40))![3])).toBeCloseTo(1 / 40, 6);
  // References hidden: inside the courtyard's top right corner.
  const inside = lock(sheet(10, false))!;
  expect(Number(inside[1])).toBeLessThan(40);
  expect(Number(inside[2])).toBeGreaterThan(25);
});
