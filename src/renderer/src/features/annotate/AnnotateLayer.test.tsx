import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { AnnotateLayer } from './AnnotateLayer';

const app = { project: { annotations: [] }, workspace: 'mechanical', home: false, settingsPage: null as string | null };
const notes = { hosts: 0, mode: false, trayOpen: false };
vi.mock('@/state/store', () => ({ useApp: (read: (s: typeof app) => unknown) => read(app) }));
vi.mock('./annotateStore', () => ({ useAnnotate: (read: (s: typeof notes) => unknown) => read(notes) }));
vi.mock('./AnnotationComposer', () => ({ AnnotationComposer: () => null }));
vi.mock('./AnnotationsDialog', () => ({ AnnotationsDialog: () => null }));
vi.mock('./AnnotateHalo2D', () => ({ AnnotateHalo2D: () => null }));
vi.mock('./AnnotationTray', () => ({ AnnotationTray: () => null }));
vi.mock('./targets', () => ({ sameTarget: vi.fn(), targetNow: vi.fn() }));

it('places one annotation toggle in the bottom dock and yields to a workspace that already provides it', () => {
  const render = () => renderToStaticMarkup(<AnnotateLayer />);
  expect(render()).toMatch(/class="dock float workspace-dock[^"]*" role="group" aria-label="Annotation tools"[\s\S]*Add AI annotation/);
  expect(render()).not.toContain('<footer');
  expect(render().match(/Add AI annotation/g)).toHaveLength(1);
  notes.hosts = 1;
  try { expect(render()).not.toContain('Add AI annotation'); }
  finally { notes.hosts = 0; }
});

it('keeps the dock off Home and Settings', () => {
  for (const update of [{ home: true }, { settingsPage: 'appearance' }]) {
    const initial = { ...app };
    Object.assign(app, update);
    try { expect(renderToStaticMarkup(<AnnotateLayer />)).not.toContain('Add AI annotation'); }
    finally { Object.assign(app, initial); }
  }
});
