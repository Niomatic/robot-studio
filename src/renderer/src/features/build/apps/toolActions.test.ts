import { expect, it } from 'vitest';
import type { ExtensionsState, RunState } from '@core/protocol';
import type { Extension, ExtensionAction } from '@core/types';
import { runningTool, toolActionState } from './toolActions';

const launch: ExtensionAction = { id: 'start', label: 'Launch', kind: 'run', file: 'remote.py' };
const open: ExtensionAction = { id: 'read', label: 'Read', kind: 'open', file: 'guide.md' };
const code: ExtensionAction = { id: 'check', label: 'Check', kind: 'code', partId: 'U2', path: 'main.py' };
const tool: Extension = { id: 'remote', title: 'Remote', files: ['remote.py', 'guide.md'], actions: [launch, open, code] };
const files: ExtensionsState = { folder: 'extensions', canOpen: true, items: { remote: { bytes: 42, missing: [], trusted: false } } };

it('keeps opening a document available during another job while guarding code and script execution', () => {
  const busy: RunState = { kind: 'tool', running: true, extension: 'other', action: 'test' };
  expect(toolActionState(tool.id, open, busy, files).blocked).toBeUndefined();
  expect(toolActionState(tool.id, launch, busy, files).blocked).toContain('current program');
  expect(toolActionState(tool.id, code, busy, files).blocked).toContain('current program');
  expect(toolActionState(tool.id, open, null, { ...files, canOpen: false }).blocked).toContain('desktop app');
  const missing = { ...files, items: { remote: { ...files.items.remote, missing: ['remote.py'] } } };
  expect(toolActionState(tool.id, launch, null, missing)).toMatchObject({ missing: true, blocked: 'remote.py is missing.' });
});

it('shows Stop for the owning extension or the exact controller program', () => {
  const launched: RunState = { kind: 'tool', running: true, extension: tool.id, action: launch.id };
  const checked: RunState = { kind: 'run', running: true, partId: 'U2', path: 'main.py' };
  expect(runningTool(tool, launched)).toBe(true);
  expect(runningTool(tool, checked)).toBe(true);
  expect(runningTool(tool, { ...checked, partId: 'U1' })).toBe(false);
  expect(runningTool(tool, { ...checked, running: false })).toBe(false);
  expect(toolActionState(tool.id, launch, checked, files).running).toBe(false);
  expect(toolActionState(tool.id, code, checked, files).running).toBe(true);
});
