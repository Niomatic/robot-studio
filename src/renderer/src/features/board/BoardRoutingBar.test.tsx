import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DEFAULT_PCB_VIEW } from '@core/pcbView';
import { BoardRoutingBar } from './BoardRoutingBar';

const actions = { settings() {}, changeView() {}, via() {}, back() {}, finish() {}, cancel() {}, flip() {} };
const base = { ...actions, native: true, view: DEFAULT_PCB_VIEW, draft: null, status: 'idle' as const, problems: [], saving: false, canBack: false, settingsOpen: false };

it('keeps idle routing compact and advertises only native supported modes', () => {
  const markup = renderToStaticMarkup(<BoardRoutingBar {...base} availableModes={['single', 'differential']} />);
  expect(markup).toContain('Differential pair');
  expect(markup).not.toContain('Tune length');
  expect(markup).not.toContain('Routing angle');
  expect(markup).not.toContain('Routing grid');
  expect(markup).not.toContain('Clearance');
  expect(markup).not.toContain('Finish<');
  expect(markup).toContain('Routing settings');
});

it('shows the native signed tuning measurement without unrelated via controls', () => {
  const draft = { netId: 'P', netIds: ['P', 'N'], net: 'Data', width: .25, source: { projectId: 'P1', boardId: 'PCB1' }, expectedSource: 'native:1', stretches: [] };
  const markup = renderToStaticMarkup(<BoardRoutingBar {...base} view={{ ...DEFAULT_PCB_VIEW, routeOperation: 'tune-skew' }} availableModes={['single', 'tune-skew']} draft={draft} status="clear" measurements={{ mode: 'tune-skew', skew: -.125, target: -.1, tuningStatus: 'tuned' }} />);
  expect(markup).toContain('-0.125 / -0.1 mm'); expect(markup).toContain('In tolerance');
  expect(markup).not.toContain('Place a through via');
});

it('retains honest manual controls if the native provider is unavailable', () => {
  const draft = { netId: 'P', net: 'Signal', width: .25, source: { projectId: 'P1', boardId: 'PCB1' }, expectedSource: 'manual:1', stretches: [] };
  const markup = renderToStaticMarkup(<BoardRoutingBar {...base} native={false} view={{ ...DEFAULT_PCB_VIEW, routeOperation: 'tune-skew' }} draft={draft} status="clear" />);
  expect(markup).toContain('Manual routing'); expect(markup).toContain('Place a through via');
  expect(markup).not.toContain('Flip side');
});
