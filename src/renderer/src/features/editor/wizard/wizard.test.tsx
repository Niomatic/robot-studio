import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { HoleWizardPanel } from './HoleWizardPanel';
import { applyHolePreset, changePresetKind } from './presets';
import type { HoleFeature, WizardPanelProps } from './types';

const plain: HoleFeature = { op: 'hole', diameter: 3, at: [2, 4, 0], axis: [0, 0, -1], depth: 8 };
const common: WizardPanelProps = {
  value: plain, positions: [{at: plain.at, axis: [0, 0, -1]}], activePosition: 0, picking: false, canApply: true,
  onChange: vi.fn(), onPositionsChange: vi.fn(), onSelectPosition: vi.fn(), onPick: vi.fn(), onCancelPick: vi.fn(), onApply: vi.fn(), onCancel: vi.fn(),
  resultView: false, onResultView: vi.fn(),
};

it('adopts published seat sizes while retaining holes, positions and blind depth', () => {
  const drilled: HoleFeature = { ...plain, positions: [{ at: [3, 8, 2] }] };
  const tapped = applyHolePreset(drilled, { kind: 'tapped', size: 'M8x1' });
  expect(tapped).toMatchObject({ at: drilled.at, positions: drilled.positions, depth: 8, diameter: 8, profile: { type: 'tapped', representation: 'tap-drill' } });
  const bore = changePresetKind(tapped, 'counterbore');
  expect(bore).toMatchObject({ preset: { kind: 'counterbore', size: 'M8' }, diameter: 9, profile: {type:'counterbore', diameter: 15} });
  const resized = applyHolePreset({ ...tapped, profile: { type: 'tapped', thread: 'M8x1', representation: 'modeled', depth: 4 } }, { kind: 'tapped', size: 'M4' });
  expect(resized.profile).toMatchObject({ type: 'tapped', thread: 'M4', depth: 4, representation: 'modeled' });
});

it('shows the resulting bore and section for standard, saved legacy and external threads', () => {
  const tapped = applyHolePreset(plain, {kind:'tapped',size:'M3'});
  const html = renderToStaticMarkup(<HoleWizardPanel {...common} value={tapped} />);
  expect(html).toContain('Ø2.5 bore');
  expect(html).toContain('ISO 261');
  expect(html).toContain('Tap-drill bore');
  expect(html).toContain('Accept tapped hole');
  const legacy = renderToStaticMarkup(<HoleWizardPanel {...common} value={{ ...plain, profile: { type: 'tapped', thread: 'M3' } }} />);
  expect(legacy).toContain('Ø3 bore');
  expect(legacy).toContain('Nominal bore (legacy)');
  const die = renderToStaticMarkup(<HoleWizardPanel {...common} value={{op:'externalThread',thread:'M4',at:plain.at,axis:[0,0,-1],length:6}} />);
  expect(die).toContain('Ø4 shaft');
  expect(die).toContain('Thread length');
  expect(die).not.toContain('Hole type');
});

it('announces a pending kernel build while keeping cancellation available', () => {
  const html = renderToStaticMarkup(<HoleWizardPanel {...common} validating />);
  expect(html).toContain('role="status"');
  expect(html).toContain('Checking solid…');
  expect(html).toContain('Cancel</button>');
  const accept = html.split('<button').find((button) => button.includes('Accept hole</button>'));
  expect(accept?.split('>')[0]).toContain('disabled=""');
});
