import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { electricalFixture, fixtureLookup } from '../../../../server/kicad/fixture';
import { BoardContext } from './BoardContext';

vi.mock('@/state/store', () => ({ dispatch: vi.fn(), useApp: { getState: vi.fn() } }));
vi.mock('@/state/api', () => ({ client: { call: vi.fn() } }));

it('shows compact lock/unlock controls and disables pose editing and unplace for locked components', () => {
  const project = electricalFixture(), partId = project.parts[0].id;
  const props = { project, boardId: 'PCB1', lookup: fixtureLookup(project), partId, copperId: null, close() {}, setup() {}, schematic() {}, robot() {}, remove() {}, tab: 'placement' as const, onTab() {} };
  const unlocked = renderToStaticMarkup(<BoardContext {...props} />);
  expect(unlocked).toContain('Lock position');
  expect(unlocked).toContain('aria-pressed="false"');
  expect(unlocked.match(/<input[^>]*disabled/g)).toBeNull();
  project.pcb.placements[partId].locked = true;
  const locked = renderToStaticMarkup(<BoardContext {...props} />);
  expect(locked).toContain('Unlock position');
  expect(locked).toContain('aria-pressed="true"');
  expect(locked.match(/<input[^>]*disabled/g)).toHaveLength(3);
  expect(locked).toMatch(/<select[^>]*disabled/);
  expect(locked).toMatch(/<button[^>]*disabled[^>]*>Apply placement/);
  const overview = renderToStaticMarkup(<BoardContext {...props} tab="overview" />);
  expect(overview).toMatch(/<button[^>]*disabled=""[^>]*title="Unlock its position first"/);
  expect(overview).toContain('Position locked');
});

it('edits a selected track’s width and a via’s size in Properties (brief 152)', () => {
  const project = electricalFixture(), trace = project.pcb.traces[0];
  project.pcb.vias.push({ id: 'VI1', netId: trace.netId, at: [30, 20], drill: .4, diameter: .8 });
  const props = { project, boardId: 'PCB1', lookup: fixtureLookup(project), partId: null, close() {}, setup() {}, schematic() {}, robot() {}, remove() {} };
  const track = renderToStaticMarkup(<BoardContext {...props} copperId={trace.id} tab="size" onTab={() => {}} />);
  expect(track).toContain('Width · mm');
  expect(track).toMatch(/<input[^>]*value="0.25"/);
  expect(track).toMatch(/<button[^>]*disabled[^>]*>Apply width/);
  const via = renderToStaticMarkup(<BoardContext {...props} copperId="VI1" tab="size" onTab={() => {}} />);
  expect(via).toContain('Diameter · mm'); expect(via).toContain('Drill · mm');
  expect(via).toMatch(/<button[^>]*disabled[^>]*>Apply size/);
});

it('gives a component, a track, a via and the board their own tabs and pictures (brief 153)', () => {
  const project = electricalFixture(), trace = project.pcb.traces[0], partId = project.parts[0].id;
  project.pcb.vias.push({ id: 'VI1', netId: trace.netId, at: [30, 20], drill: .4, diameter: .8 });
  const props = { project, boardId: 'PCB1', lookup: fixtureLookup(project), partId: null, copperId: null, close() {}, setup() {}, schematic() {}, robot() {}, remove() {} };
  const tabs = (markup: string) => [...markup.matchAll(/role="tab"[^>]*>(?:<svg.*?<\/svg>)?([A-Za-z]+)<\/button>/g)].map((match) => match[1]);
  const part = renderToStaticMarkup(<BoardContext {...props} partId={partId} />);
  expect(tabs(part)).toEqual(['Overview', 'Placement', 'Pads', 'Footprint']);
  expect(part).toContain('data-pcbd-art="footprint"'); expect(part).toContain('Position free');
  expect(renderToStaticMarkup(<BoardContext {...props} partId={partId} tab="placement" onTab={() => {}} />)).toContain('data-pcbd-art="placement"');
  const pads = renderToStaticMarkup(<BoardContext {...props} partId={partId} tab="pads" onTab={() => {}} />);
  expect(pads).toContain('SIGNAL'); expect(pads).toContain('not wired');
  const track = renderToStaticMarkup(<BoardContext {...props} copperId={trace.id} />);
  expect(tabs(track)).toEqual(['Overview', 'Size', 'Net']);
  expect(track).toContain('data-pcbd-art="track"'); expect(track).toContain('data-pcbd-gauge');
  expect(renderToStaticMarkup(<BoardContext {...props} copperId={trace.id} tab="net" onTab={() => {}} />)).toContain('Pads it joins');
  const via = renderToStaticMarkup(<BoardContext {...props} copperId="VI1" />);
  expect(via).toContain('data-pcbd-art="via"'); expect(via).toContain('2 copper layers joined');
  const board = renderToStaticMarkup(<BoardContext {...props} />);
  expect(tabs(board)).toEqual(['Overview', 'Stackup', 'Rules']);
  expect(board).toContain('data-pcbd-art="board"');
  expect(renderToStaticMarkup(<BoardContext {...props} tab="stackup" onTab={() => {}} />)).toContain('data-pcbd-stack="2"');
});
