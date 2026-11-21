import { FolderOpen, Lock, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { SETTING_DEFAULTS, settingText, type SettingKey, type SettingValue } from '@core/settings';
import { setPersonSettings, setProjectSettings } from '@/state/settings';
import { request, useApp } from '@/state/store';
import { NumberField } from '@/ui/NumberField';
import { CornersPicture, NetNamesPicture, PinsPicture, RegionsPicture, SnapPicture, StartPicture, UnitsPicture, WheelPicture } from './pictures';
import type { SettingRowDef } from './settingsPages';

export type SettingsScope = 'person' | 'project';

/** The picture of one choice of a setting, where a picture says it better than its name. */
function choicePicture(key: SettingKey, value: string): ReactNode {
  switch (key) {
    case 'general.start': return <StartPicture start={value as 'project' | 'home'} />;
    case 'general.wheelZoom': return <WheelPicture zoom={value as 'in' | 'out'} />;
    case 'schematic.pins': return <PinsPicture pins={value as 'all' | 'connected'} />;
    case 'schematic.wireCorners': return <CornersPicture corners={value as 'square' | 'diagonal'} />;
    case 'pcb.units': return <UnitsPicture units={value as 'mm' | 'mil' | 'in'} />;
    case 'pcb.regions': return <RegionsPicture regions={value as 'manual' | 'auto'} />;
    case 'pcb.netNames': return <NetNamesPicture when={value as 'off' | 'early' | 'readable' | 'late'} />;
    default: return null;
  }
}

const SNAP: Partial<Record<SettingKey, 'move' | 'turn' | 'joint'>> = { 'robot.snapMove': 'move', 'robot.snapTurn': 'turn', 'robot.snapJoint': 'joint' };

/**
 * One setting of the table (core/settings.ts): its name, what it changes, where its value comes from, and its control.
 * In the scope of the project, a setting the project may set is set for it alone; the others are the person's.
 */
export function SettingRow({ def, scope, onScope }: { def: SettingRowDef; scope: SettingsScope; onScope(scope: SettingsScope): void }) {
  const person = useApp((s) => s.settings[def.key]);
  const own = useApp((s) => (def.project ? s.project?.preferences?.[def.key] : undefined));
  const projectName = useApp((s) => s.project?.name ?? 'This project');
  const desktop = useApp((s) => !!s.info?.desktop);
  const fallback = SETTING_DEFAULTS[def.key];
  const mine = person ?? fallback;
  const locked = scope === 'project' && !def.project;
  const value = (scope === 'project' && def.project ? (own ?? mine) : mine) as SettingValue;

  const set = (next: SettingValue | null) => void (scope === 'project' && def.project ? setProjectSettings({ [def.key]: next }) : setPersonSettings({ [def.key]: next }));

  // Where the value comes from, in a line, with the one thing that puts it back.
  let source: ReactNode = null;
  if (locked) source = <span className="set-source"><Lock size={11} /> The same for every project — set it under All projects</span>;
  else if (scope === 'project') {
    source = own !== undefined
      ? <span className="set-source project">Set for {projectName} · yours is {settingText(def.key, mine)} <button className="link" onClick={() => set(null)}>Use yours</button></span>
      : <span className="set-source">Follows yours: {settingText(def.key, mine)}</span>;
  } else if (own !== undefined) {
    source = <span className="set-source project">{projectName} sets its own: {settingText(def.key, own as SettingValue)} <button className="link" onClick={() => onScope('project')}>Show</button></span>;
  }
  const changed = !locked && (scope === 'project' ? own !== undefined : person !== undefined && person !== fallback);

  const head = (
    <div className="set-head">
      <div className="set-label">
        {def.label}
        {def.scope === 'machine' && <span className="set-tag" title="Kept on this computer: it does not follow you to another one">This computer</span>}
      </div>
      <div className="set-detail">{def.detail}</div>
      {source}
    </div>
  );
  const reset = changed && (
    <button className="icon-btn sm set-reset" title={scope === 'project' ? 'Follow your setting again' : `Back to the default: ${settingText(def.key, fallback)}`} onClick={() => set(null)}>
      <RotateCcw size={13} />
    </button>
  );

  if (def.kind === 'choice') {
    const pictured = def.choices.some((choice) => choicePicture(def.key, choice.value));
    return (
      <div className={`set-row stack ${locked ? 'locked' : ''}`} data-setting={def.key}>
        <div className="set-top">{head}{reset}</div>
        <div className={`set-choices ${pictured ? 'pictured' : ''}`} role="radiogroup" aria-label={def.label}>
          {def.choices.map((choice) => (
            <button key={choice.value} role="radio" aria-checked={value === choice.value} disabled={locked} className={`set-choice ${value === choice.value ? 'on' : ''}`} onClick={() => value !== choice.value && set(choice.value)}>
              {choicePicture(def.key, choice.value)}
              <span className="set-choice-name">{choice.label}</span>
              {choice.detail && <span className="set-choice-detail">{choice.detail}</span>}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (def.kind === 'number') {
    const snap = SNAP[def.key];
    return (
      <div className={`set-row ${locked ? 'locked' : ''}`} data-setting={def.key}>
        {snap && <div className="set-pic">{<SnapPicture kind={snap} step={value as number} />}</div>}
        {head}
        <div className="set-control">
          <div className="set-number">
            <NumberField value={value as number} min={def.min} max={def.max} step={def.step} disabled={locked} onCommit={(n) => set(n)} />
            <span className="set-unit">{def.unit}</span>
            {reset}
          </div>
          <div className="set-presets">
            {def.presets.map((preset) => (
              <button key={preset} disabled={locked} className={`set-preset ${value === preset ? 'on' : ''}`} onClick={() => set(preset)}>
                {preset}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (def.kind === 'switch') {
    return (
      <div className={`set-row ${locked ? 'locked' : ''}`} data-setting={def.key}>
        {head}
        <div className="set-control row">
          {reset}
          <button role="switch" aria-checked={!!value} aria-label={def.label} disabled={locked} className={`set-toggle ${value ? 'on' : ''}`} onClick={() => set(!value)}>
            <span />
          </button>
        </div>
      </div>
    );
  }

  // A folder on this computer: chosen with the desktop's dialog, or typed in a browser.
  const choose = async () => {
    const picked = await request<{ folder?: string; cancelled?: boolean }>('settings.chooseFolder', { title: def.label });
    if (picked?.folder) set(picked.folder);
  };
  return (
    <div className="set-row stack" data-setting={def.key}>
      <div className="set-top">{head}{reset}</div>
      <div className="set-folder">
        <FolderOpen size={15} />
        <span className="set-path" title={String(value) || undefined}>{settingText(def.key, value)}</span>
        {desktop ? (
          <button className="btn sm" onClick={() => void choose()}>Choose…</button>
        ) : (
          <form className="set-type-path" onSubmit={(e) => { e.preventDefault(); const text = new FormData(e.currentTarget).get('path'); if (typeof text === 'string' && text.trim()) set(text.trim()); }}>
            <input className="input" name="path" placeholder="Full path of a folder" spellCheck={false} />
            <button className="btn sm" type="submit">Use</button>
          </form>
        )}
      </div>
    </div>
  );
}
