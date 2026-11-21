import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { DesignToolbar } from './DesignToolbar';

type Props = ComponentProps<typeof DesignToolbar>;
const base: Props = {
  tab: 'sketch', locked: false, hasSolid: true, nestedDepth: 0, laser: false,
  onHoleWizard: vi.fn(), onExternalThread: vi.fn(),
  sketching: false, sketchTool: null, readyProfile: false, canFinishSketch: false, canEditSketch: false,
  onTab: vi.fn(), onTool: vi.fn(), onCut: vi.fn(), onBeginSketch: vi.fn(), onEditSketch: vi.fn(),
  onFinishSketch: vi.fn(), onCancelSketch: vi.fn(),
};
function commands(overrides: Partial<Props>) {
  const html = renderToStaticMarkup(<DesignToolbar {...base} {...overrides} />);
  const buttons = html.match(/<button\b[\s\S]*?<\/button>/g) ?? [];
  return (label: string) => buttons.find((button) => button.includes(`>${label}<`));
}

it('makes geometry tools drawable immediately and keeps unfinished work in the sketch session', () => {
  const fresh = commands({});
  for (const tool of ['New sketch', 'Rectangle', 'Circle', 'Polyline', 'Spline']) {
    expect(fresh(tool)).toContain('cad-tool-icon');
    expect(fresh(tool)).not.toContain('disabled');
  }
  const drawing = commands({ sketching: true, sketchTool: 'circle' });
  expect(drawing('Circle')).toContain('aria-pressed="true"');
  expect(drawing('Features')).toContain('disabled');
  expect(drawing('Finish sketch')).toContain('disabled');
  expect(drawing('Cancel sketch')).not.toContain('disabled');
});

it('marks the current primitive or sketch feature as a preview until the user accepts it', () => {
  for (const [op, label] of [['box', 'Box'], ['cut', 'Extruded cut'], ['extrude', 'Extrude']] as const) {
    const ribbon = commands({ tab: 'features', previewing: op, locked: true });
    expect(ribbon(label)).toContain('aria-pressed="true"');
    expect(ribbon('Sketch')).toContain('disabled');
  }
});

it('only offers compatible consumers for a finished profile', () => {
  const xy = commands({ tab: 'features', readyProfile: true, readyPlane: 'XY', hasSolid: false });
  expect(xy('Extrude')).not.toContain('disabled');
  for (const tool of ['Revolve', 'Extruded cut', 'Manufacturing']) expect(xy(tool)).toContain('disabled');
  for (const tool of ['Box', 'Starting shape', 'New sketch', 'Hole Wizard']) expect(xy(tool)).toBeUndefined();
  for (const tool of ['Edit sketch', 'Discard sketch']) expect(xy(tool)).not.toContain('disabled');
  const readySketchTab = commands({ tab: 'sketch', readyProfile: true, readyPlane: 'XY' });
  expect(readySketchTab('Extrude')).not.toContain('disabled');
  expect(readySketchTab('Rectangle')).toBeUndefined();
  const xz = commands({ tab: 'features', readyProfile: true, readyPlane: 'XZ' });
  expect(xz('Revolve')).not.toContain('disabled');
  expect(xz('Extruded cut')).not.toContain('disabled');
  const laser = commands({ tab: 'features', readyProfile: true, readyPlane: 'XY', laser: true });
  expect(laser('Through cut')).not.toContain('disabled');
  expect(laser('Extrude')).toBeUndefined();
  expect(laser('Revolve')).toBeUndefined();
});

it('limits fastener tools to solids with machining and locks the current wizard', () => {
  expect(commands({ tab: 'features' })('Hole Wizard')).not.toContain('disabled');
  const holes = commands({ tab: 'holes', hasSolid: true });
  expect(holes('Hole Wizard')).not.toContain('disabled');
  expect(holes('External thread')).not.toContain('disabled');
  const active = commands({ tab: 'holes', wizardActive: true });
  expect(active('Sketch')).toContain('disabled');
  expect(active('Tap thread')).toContain('disabled');
  const laser = commands({ tab: 'holes', laser: true });
  expect(laser('Through hole')).not.toContain('disabled');
  expect(laser('Hole Wizard')).toBeUndefined();
  expect(laser('External thread')).toBeUndefined();
});

it('keeps the selected edge-finishing tool visible while the user picks edges', () => {
  const active = commands({ tab: 'features', finishing: 'chamfer', locked: true });
  expect(active('Chamfer')).toContain('aria-pressed="true"');
  expect(active('Fillet')).toContain('aria-pressed="false"');
  for (const tool of ['Chamfer', 'Box', 'Sketch', 'Holes &amp; threads']) expect(active(tool)).toContain('disabled');
});
