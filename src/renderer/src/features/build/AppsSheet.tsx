import { Bot, LayoutGrid, Monitor, Server, Smartphone, type LucideIcon } from 'lucide-react';
import { PLATFORM_INFO } from '@core/extensions';
import type { ExtensionPlatform } from '@core/types';
import { RunConfirm } from './apps/RunConfirm';
import { ToolConsole } from './apps/ToolConsole';
import { SheetHead, type SheetProps } from './SheetHead';
import { ToolCard } from './ToolCard';
import { useExtensions } from './useExtensions';
import './apps/apps.css';

const PLATFORM_ICON: Record<ExtensionPlatform, LucideIcon> = { desktop: Monitor, server: Server, mobile: Smartphone };

export function AppsSheet({ plan, status, openTool, selectTool }: SheetProps & { openTool: string | null; selectTool(id: string | null): void }) {
  const extensions = plan.apps.flatMap((group) => group.apps);
  const tools = useExtensions();
  const verdict = extensions.length ? `${extensions.length} ${extensions.length === 1 ? 'tool' : 'tools'} in this project` : 'No apps or tools yet';
  return (
    <>
      <SheetHead step="apps" icon={LayoutGrid} title="Apps & tools" lead="Open, build and deploy the tools that come with your robot." status={{ ...status, verdict }} />
      <div className="bd-body ba-body workspace-dock-scroll">
        <div className="ba-content">
          {plan.apps.map((group) => {
            const Icon = PLATFORM_ICON[group.platform];
            const id = `bd-apps-${group.platform}`;
            return (
              <section key={group.platform} className="ba-group" id={id} aria-labelledby={`${id}-title`}>
                <header className="ba-group-head">
                  <span><Icon size={19} aria-hidden="true" /></span>
                  <h2 id={`${id}-title`}>{PLATFORM_INFO[group.platform].label}</h2>
                </header>
                <div className="ba-tool-list">
                  {group.apps.map((extension) => (
                    <ToolCard key={extension.id} extension={extension} tools={tools} open={openTool === extension.id}
                      toggle={() => selectTool(openTool === extension.id ? null : extension.id)} />
                  ))}
                </div>
              </section>
            );
          })}
          {!extensions.length && (
            <p className="ba-empty"><Bot size={20} aria-hidden="true" /> Ask your agent to add the apps and tools your robot needs.</p>
          )}
          <ToolConsole extensions={extensions} />
        </div>
      </div>
      {tools.asking && <RunConfirm asking={tools.asking} answer={tools.answer} />}
    </>
  );
}
