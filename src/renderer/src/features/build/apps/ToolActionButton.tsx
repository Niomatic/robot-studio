import { ExternalLink, Hammer, Loader, Play, Rocket, TriangleAlert } from 'lucide-react';
import { ROLE_LABEL, actionCommand, describeAction } from '@core/extensions';
import type { ExtensionAction } from '@core/types';
import { useApp } from '@/state/store';
import type { Tools } from '../useExtensions';
import { toolActionState } from './toolActions';

export function ToolActionButton({ id, action, tools, primary = false }: { id: string; action: ExtensionAction; tools: Tools; primary?: boolean }) {
  const project = useApp((s) => s.project)!;
  const run = useApp((s) => s.run);
  const { running, missing, blocked } = toolActionState(id, action, run, tools.state);
  const Icon = running ? Loader : missing ? TriangleAlert
    : action.kind === 'open' ? ExternalLink : action.role === 'build' ? Hammer : action.role === 'deploy' ? Rocket : Play;
  const tooltip = [action.role && ROLE_LABEL[action.role], action.detail, describeAction(project, action), actionCommand(action)].filter(Boolean).join('\n');
  return (
    <button type="button" className={primary ? 'btn primary' : 'btn'} disabled={!!blocked} title={blocked ?? tooltip} onClick={() => void tools.press(id, action.id)}>
      <Icon size={14} className={running ? 'spin' : undefined} aria-hidden="true" />
      {running ? 'Running…' : action.label}
    </button>
  );
}
