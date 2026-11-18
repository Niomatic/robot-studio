import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { electricalFixture } from '../../../../../server/kicad/fixture';
import { BoardSetupDialog, type BoardSetupTab } from './BoardSetupDialog';
import { formatPcbLength } from '@core/pcbUnits';

vi.mock('@/state/store', () => ({ useApp: (selector: (state: { catalog: [] }) => unknown) => selector({ catalog: [] }), dispatch: vi.fn() }));
vi.mock('./PcbModal', () => ({ PcbModal: ({ children, expanded, title }: { children: ReactNode; expanded?: boolean; title: string }) => <section data-expanded={expanded}><header>{title}</header>{children}</section> }));

it('keeps the expanded shell, all six navigation actions and the Apply/Cancel footer on every page', () => {
  const project = electricalFixture();
  const pages: BoardSetupTab[] = ['board', 'stackup', 'rules', 'netClasses', 'scopedRules', 'holes', 'engineering'];
  for (const tab of pages) {
    const markup = renderToStaticMarkup(<BoardSetupDialog project={project} boardId="PCB1" initialTab={tab} close={() => {}} />);
    expect(markup).toContain('data-expanded="true"');
    expect(markup).toContain('aria-label="Board setup pages"'); expect(markup.match(/aria-current="page"/g)).toHaveLength(1);
    expect(markup).toContain(`data-setup-page="${tab}"`); expect(markup).toContain('<footer>');
    expect(markup).toContain('>Cancel</button>'); expect(markup).toContain('>Apply changes</button>');
    expect(markup).toContain('Mounting holes'); expect(markup).toContain('Net classes'); expect(markup).toContain('Engineering');
  }
});

it('uses one board unit selector and converts stack, hole and engineering length fields consistently', () => {
  const project = electricalFixture();
  project.pcb.holes = [{ id: 'H1', at: [10, 10], diameter: 3.4 }];
  project.pcb.engineering = { temperatureRise: 20, ambient: 40, minCopper: .03, minPlating: .025, widthTolerance: .1, drillTolerance: .05, currents: [], notes: [], sources: [] };
  for (const units of ['mm', 'mil', 'in'] as const) {
    project.pcb.units = units;
    for (const tab of ['board', 'stackup', 'rules', 'netClasses', 'scopedRules', 'holes', 'engineering'] as const) {
      const markup = renderToStaticMarkup(<BoardSetupDialog project={project} boardId="PCB1" initialTab={tab} close={() => {}} />);
      expect(markup.match(/aria-label="Board units"/g)).toHaveLength(1);
      if (units !== 'mm') expect(markup).not.toContain('· mm');
      if (tab === 'stackup') expect(markup).toContain(formatPcbLength(.035, units));
      if (tab === 'engineering') { expect(markup).toContain('Allowed temperature rise · °C'); expect(markup).toContain('Track / land width loss · %'); }
    }
  }
});
