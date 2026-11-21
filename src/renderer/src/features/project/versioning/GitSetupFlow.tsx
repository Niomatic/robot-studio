import { Check, GitBranch, GitCommitHorizontal, Link2 } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import type { VersionStatus } from './model';
import './setup.css';

export function GitSetupFlow({ status, title, description, children }: {
  status: VersionStatus;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const initialized = status.state === 'ready';
  const committed = Boolean(status.head);
  const linked = Boolean(status.remote);
  const completed = committed ? 2 : initialized ? 1 : 0;
  const progress = committed ? 'Local setup complete' : `${completed} of 2 local steps complete`;
  const steps = [
    { title: 'Initialize Git', Icon: GitBranch, state: initialized ? 'done' : 'current',
      detail: initialized ? 'Done · Local repository ready' : 'Next step · Create a local repository' },
    { title: 'First commit', Icon: GitCommitHorizontal, state: committed ? 'done' : initialized ? 'current' : 'upcoming',
      detail: committed ? 'Done · First version saved' : initialized ? 'Next local step · Record the robot' : 'After Git is initialized' },
    { title: 'Connect remote', Icon: Link2, state: linked ? 'done' : 'optional',
      detail: linked ? 'Done · Remote linked' : 'Optional · Link a Git host' },
  ];

  return (
    <section className="git-setup-flow" aria-labelledby={titleId}>
      <div className="git-flow-copy">
        <span className="git-flow-kicker"><GitBranch size={15} aria-hidden="true" /> Git setup</span>
        <h2 id={titleId}>{title}</h2>
        <p>{description}</p>
        <div className="git-flow-action">{children}</div>
        <div className="git-flow-progress" role="status">
          <progress aria-label="Local Git setup" max={2} value={completed} /> {progress}
        </div>
      </div>
      <div className="git-flow-canvas">
        <ol className="git-flow-steps" aria-label="Git setup steps">
          {steps.map(({ title, Icon, state, detail }, index) => {
            const Mark = state === 'done' ? Check : Icon;
            return (
              <li key={title} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
                <div className="git-flow-node">
                  <span className="git-flow-mark"><Mark size={17} aria-hidden="true" /></span>
                  <div><strong>{title}</strong><small>{detail}</small></div>
                </div>
                {index < steps.length - 1 && (
                  <svg className="git-flow-route" viewBox="0 0 57 28" aria-hidden="true">
                    <path d="M3 0 C3 17 54 11 54 28" />
                  </svg>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
