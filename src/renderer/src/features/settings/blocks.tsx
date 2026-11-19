import { buildFolderName } from '@core/build/layout';
import { VIEW_DISPLAYS, VIEW_PROJECTIONS } from '@core/robotView';
import type { Theme } from '@core/types';
import { DisplayIcon, ProjectionIcon } from '@/features/robot/viewIcons';
import { DISPLAY, PROJECTION } from '@/features/robot/ViewModes';
import { useSetting } from '@/state/settings';
import { useApp } from '@/state/store';
import { BuildFolderPicture, ThemePicture } from './pictures';

/** A row that is window state, not a setting of the table: shared by every window, and the same for every project. */
function WindowRow({ label, detail, children }: { label: string; detail: string; children: React.ReactNode }) {
  return (
    <div className="set-row stack">
      <div className="set-top">
        <div className="set-head">
          <div className="set-label">{label}<span className="set-tag" title="Every window shows it the same way, and it stays as it is from project to project">Every window</span></div>
          <div className="set-detail">{detail}</div>
        </div>
      </div>
      {children}
    </div>
  );
}

const THEMES: { id: Theme; name: string; detail: string }[] = [
  { id: 'dark', name: 'Dark', detail: 'Calm in a dim room' },
  { id: 'light', name: 'Light', detail: 'Clear in daylight' },
];

/** Dark or light (brief 35): the same switch as the sun and moon in the top bar. */
export function AppearanceBlock() {
  const theme = useApp((s) => s.theme);
  const setTheme = useApp((s) => s.setTheme);
  return (
    <WindowRow label="Theme" detail="The colours of every place, the 3D views, the sheets and the code. The sun and the moon in the top bar switch it too.">
      <div className="set-choices pictured" role="radiogroup" aria-label="Theme">
        {THEMES.map((item) => (
          <button key={item.id} role="radio" aria-checked={theme === item.id} className={`set-choice ${theme === item.id ? 'on' : ''}`} onClick={() => setTheme(item.id)}>
            <ThemePicture theme={item.id} />
            <span className="set-choice-name">{item.name}</span>
            <span className="set-choice-detail">{item.detail}</span>
          </button>
        ))}
      </div>
    </WindowRow>
  );
}

/** How the robot is drawn (brief 135): the same choices as the bar over the 3D view. */
export function RobotViewBlock() {
  const view = useApp((s) => s.robotView);
  const setView = useApp((s) => s.setRobotView);
  return (
    <>
      <WindowRow label="Projection" detail="How depth is drawn in the 3D view. The first icon of the bar over the view switches it.">
        <div className="set-choices iconic" role="radiogroup" aria-label="Projection">
          {VIEW_PROJECTIONS.map((projection) => (
            <button key={projection} role="radio" aria-checked={view.projection === projection} className={`set-choice ${view.projection === projection ? 'on' : ''}`} onClick={() => setView({ projection })}>
              <span className="set-icon"><ProjectionIcon projection={projection} size={34} /></span>
              <span className="set-choice-name">{PROJECTION[projection].name}</span>
              <span className="set-choice-detail">{PROJECTION[projection].says}</span>
            </button>
          ))}
        </div>
      </WindowRow>
      <WindowRow label="Display" detail="How the parts are drawn. The second icon of the bar over the view opens the same choices.">
        <div className="set-choices iconic" role="radiogroup" aria-label="Display">
          {VIEW_DISPLAYS.map((display) => (
            <button key={display} role="radio" aria-checked={view.display === display} className={`set-choice ${view.display === display ? 'on' : ''}`} onClick={() => setView({ display })}>
              <span className="set-icon"><DisplayIcon display={display} size={34} /></span>
              <span className="set-choice-name">{DISPLAY[display].name}</span>
              <span className="set-choice-detail">{DISPLAY[display].says}</span>
            </button>
          ))}
        </div>
      </WindowRow>
    </>
  );
}

/** A few lines of a board's code as the editor shows them with these settings: font size, wrapping, minimap, parameter names. */
export function CodePreview() {
  const size = useSetting('code.fontSize');
  const wrap = useSetting('code.wordWrap');
  const minimap = useSetting('code.minimap');
  const hints = useSetting('code.parameterHints');
  const hint = (name: string) => (hints ? <span className="cp-hint">{name}:</span> : null);
  return (
    <div className={`code-preview ${wrap ? 'wrap' : ''}`} style={{ fontSize: size, lineHeight: `${Math.round(size * 1.54)}px` }} aria-label="How code looks with these settings">
      <div className="cp-lines">
        {[
          <><span className="cp-k">void</span> <span className="cp-f">stepLeg</span>(<span className="cp-t">uint8_t</span> leg) {'{'}</>,
          <>  <span className="cp-v">pwm</span>.<span className="cp-f">setPWM</span>({hint('channel')}<span className="cp-n">3</span>, {hint('on')}<span className="cp-n">0</span>, {hint('off')}<span className="cp-f">pulse</span>(<span className="cp-n">90</span>)); <span className="cp-c">// lift the coxa before the femur turns, so the foot clears the ground</span></>,
          <>  <span className="cp-f">delay</span>({hint('ms')}<span className="cp-n">20</span>);</>,
          <>{'}'}</>,
        ].map((line, i) => (
          <div key={i} className="cp-row">
            <span className="cp-number">{12 + i}</span>
            <span className="cp-code">{line}</span>
          </div>
        ))}
      </div>
      {minimap && <div className="cp-minimap" aria-hidden>{[60, 90, 40, 14, 70, 50, 30, 80].map((w, i) => <span key={i} style={{ width: `${w}%` }} />)}</div>}
    </div>
  );
}

/** Where Export all writes, as folders. */
export function BuildFolderBlock() {
  const folder = useSetting('build.folder');
  const exportsDir = useApp((s) => s.info?.dataDir);
  const robot = useApp((s) => s.project?.name ?? 'Robot');
  // The data folder's exports folder, as the server names it, when the setting names none.
  const sep = exportsDir?.includes('\\') ? '\\' : '/';
  return <BuildFolderPicture folder={folder || `${exportsDir ?? 'Robot Studio'}${sep}exports`} robot={buildFolderName(robot)} />;
}
