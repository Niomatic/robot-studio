import { Settings as Gear, X } from 'lucide-react';
import { useState } from 'react';
import { AgentConnection } from '@/features/agent/McpDialog';
import { WorkshopBody } from '@/features/build/workshop/WorkshopDialog';
import { AddonsBody } from '@/features/addons/AddonsBody';
import { LibrariesBody } from '@/features/libraries/LibrariesDialog';
import { useApp, type SettingsPage } from '@/state/store';
import { AppearanceBlock, BuildFolderBlock, CodePreview, RobotViewBlock } from './blocks';
import { EnvironmentsPage } from './EnvironmentsPage';
import { SettingRow, type SettingsScope } from './SettingRow';
import { CONNECTED_PAGES, PLACE_PAGES, isSection, pageGroups, pageHasProjectSettings, pageInfo, rowSettings, type PageInfo } from './settingsPages';
import { ToolsPage } from './ToolsPage';
import './settings.css';

/** One page in the list on the left, with how many of its settings differ from their default. */
function NavItem({ page, active, onOpen }: { page: PageInfo; active: boolean; onOpen(): void }) {
  const changed = useApp((s) => rowSettings.filter((def) => def.section === page.id && s.settings[def.key] !== undefined).length);
  const own = useApp((s) => rowSettings.some((def) => def.section === page.id && def.project && s.project?.preferences?.[def.key] !== undefined));
  const Icon = page.icon;
  return (
    <button className={`settings-nav-item ${active ? 'active' : ''}`} onClick={onOpen} title={page.about}>
      <Icon size={16} />
      <span className="settings-nav-name">{page.title}</span>
      {own && <span className="settings-nav-own" title="The open project sets some of these for itself" />}
      {changed > 0 && <span className="settings-nav-count" title={`${changed} changed from the default`}>{changed}</span>}
    </button>
  );
}

/** The settings of a place, by the headings they stand under, with what the table does not hold put in where it belongs. */
function SectionPage({ page, scope, onScope }: { page: SettingsPage; scope: SettingsScope; onScope(scope: SettingsScope): void }) {
  if (!isSection(page)) return null;
  return (
    <>
      {page === 'general' && (
        <section className="set-group">
          <h3>Appearance</h3>
          <AppearanceBlock />
        </section>
      )}
      {page === 'code' && <CodePreview />}
      {pageGroups(page).map(({ group, defs }) => (
        <section key={group} className="set-group">
          <h3>{group}</h3>
          {defs.map((def) => <SettingRow key={def.key} def={def} scope={scope} onScope={onScope} />)}
          {page === 'build' && <BuildFolderBlock />}
        </section>
      ))}
      {page === 'robot' && (
        <section className="set-group">
          <h3>How the robot is drawn</h3>
          <RobotViewBlock />
        </section>
      )}
    </>
  );
}

/**
 * The Settings place (brief 180), behind the gear beside the theme in the top bar. On the left, General and the places
 * that have settings in the order of the top bar; under a line, what the studio connects to and works with. On the right,
 * the page: what each setting changes, a picture where one says it better, and where the value comes from. A page with
 * settings a project may set for itself offers them for all projects — the person's own — or for this project alone.
 */
export function SettingsView() {
  const page = useApp((s) => s.settingsPage) ?? 'general';
  const openSettings = useApp((s) => s.openSettings);
  const projectName = useApp((s) => s.project?.name ?? 'This project');
  const [scope, setScope] = useState<SettingsScope>('person');
  const info = pageInfo(page);
  const offersProject = pageHasProjectSettings(page);
  const shownScope = offersProject ? scope : 'person';
  const Icon = info.icon;

  return (
    <div className="settings">
      <nav className="settings-nav" aria-label="Settings pages">
        <div className="settings-title">
          <span className="settings-mark"><Gear size={17} /></span>
          <div>
            <h1>Settings</h1>
            <p>Yours, for every project</p>
          </div>
        </div>
        {PLACE_PAGES.map((item) => <NavItem key={item.id} page={item} active={page === item.id} onOpen={() => openSettings(item.id)} />)}
        <hr />
        <div className="settings-nav-caption">Tools and connections</div>
        {CONNECTED_PAGES.map((item) => <NavItem key={item.id} page={item} active={page === item.id} onOpen={() => openSettings(item.id)} />)}
      </nav>

      <main className="settings-page">
        <div className="settings-page-inner">
          <header className="settings-head">
            <span className="settings-head-icon"><Icon size={20} /></span>
            <div className="settings-head-text">
              <h2>{info.title}</h2>
              <p>{info.about}</p>
            </div>
            {offersProject && (
              <div className="seg settings-scope" role="radiogroup" aria-label="Set for">
                <button role="radio" aria-checked={shownScope === 'person'} className={shownScope === 'person' ? 'on' : ''} title="Your own settings: every project follows them unless it sets its own" onClick={() => setScope('person')}>All projects</button>
                <button role="radio" aria-checked={shownScope === 'project'} className={shownScope === 'project' ? 'on' : ''} title={`What ${projectName} sets for itself, over yours — saved with the project`} onClick={() => setScope('project')}>
                  This project <span className="settings-scope-name">{projectName}</span>
                </button>
              </div>
            )}
            <button className="icon-btn" title="Close settings (Esc)" onClick={() => openSettings(null)}>
              <X size={17} />
            </button>
          </header>
          {shownScope === 'project' && <div className="settings-scope-note">Set here, a value is saved with {projectName} and holds for it alone, whoever opens it. Settings that are yours only are greyed.</div>}

          {isSection(page) && <SectionPage page={page} scope={shownScope} onScope={setScope} />}
          {page === 'workshop' && <section className="set-group workshop-host"><WorkshopBody /></section>}
          {page === 'agents' && <section className="set-group connected"><AgentConnection /></section>}
          {page === 'environments' && <EnvironmentsPage />}
          {page === 'tools' && <ToolsPage />}
          {page === 'libraries' && <section className="set-group connected"><LibrariesBody /></section>}
          {page === 'addons' && <section className="set-group connected"><AddonsBody /></section>}
          <footer className="settings-foot">Changes take effect at once and are kept on this computer · Esc goes back</footer>
        </div>
      </main>
    </div>
  );
}
