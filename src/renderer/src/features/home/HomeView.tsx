import { Bot, FolderClock } from 'lucide-react';
import { request, useApp } from '@/state/store';
import { AgentStrip } from './AgentStrip';
import { ContinueCard } from './ContinueCard';
import { enterProject } from './goHome';
import { RecentCard } from './RecentCard';
import { StartActions } from './StartActions';
import { useRecent } from './useRecent';
import './home.css';

/**
 * The Home page behind "Robot Studio" in the top bar (brief 102): the project open now, the
 * ways to start another, the projects opened lately, and how an agent connects.
 */
export function HomeView() {
  const version = useApp((s) => s.info?.version);
  const { list, refresh } = useRecent();
  const current = list?.find((p) => p.current);
  const others = list?.filter((p) => !p.current) ?? [];

  const open = async (path: string) => {
    if (await request('recent.open', { path })) enterProject();
  };
  const forget = async (path: string) => {
    await request('recent.forget', { path });
    refresh();
  };

  return (
    <div className="home">
      <div className="home-inner">
        <section className="home-hero">
          <div className="home-intro">
            <div className="home-title">
              <span className="home-mark">
                <Bot size={24} strokeWidth={2.2} />
              </span>
              <div>
                <h1>Robot Studio</h1>
                <p>Design a robot whole — its mechanics, wiring, boards and code — together with AI agents, and watch every step live.</p>
              </div>
            </div>
            <h2 className="home-label">Start</h2>
            <StartActions />
          </div>
          <div className="home-current">
            <h2 className="home-label">Continue where you left off</h2>
            <ContinueCard thumbnail={current?.thumbnail} />
          </div>
        </section>

        <AgentStrip />

        <section className="home-recent">
          <div className="home-label-row">
            <h2 className="home-label">Recent projects</h2>
            {others.length > 0 && <span className="home-count">{others.length}</span>}
          </div>
          {list && others.length === 0 ? (
            <div className="recent-none">
              <FolderClock size={20} />
              <span>The projects you open or make appear here, newest first — so you can go back to any of them in one click.</span>
            </div>
          ) : (
            <div className="recent-grid">
              {others.map((p) => (
                <RecentCard key={p.path} project={p} onOpen={() => void open(p.path)} onForget={() => void forget(p.path)} />
              ))}
            </div>
          )}
        </section>

        <footer className="home-foot">
          Robot Studio {version} · projects are saved as you work · Esc goes back to where you were
        </footer>
      </div>
    </div>
  );
}
