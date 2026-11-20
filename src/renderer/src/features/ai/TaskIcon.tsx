import { AudioLines, Box, Eye, MessagesSquare, Route, type LucideIcon } from 'lucide-react';
import type { AiTask } from '@core/ai/types';

/** One picture per kind of model, in the colour the AI place gives that kind. */
const ICONS: Record<AiTask, LucideIcon> = { policy: Route, vision: Eye, language: MessagesSquare, speech: AudioLines, other: Box };

export function TaskIcon({ task, size = 16 }: { task: AiTask; size?: number }) {
  const Icon = ICONS[task];
  return <Icon size={size} />;
}

/** The tile a model is known by in a list and at the head of its sheet. */
export function TaskTile({ task, large = false }: { task: AiTask; large?: boolean }) {
  return (
    <span className={`ai-tile task-${task}${large ? ' large' : ''}`} aria-hidden>
      <TaskIcon task={task} size={large ? 20 : 15} />
    </span>
  );
}
