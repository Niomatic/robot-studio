import { useRef, useState } from 'react';
import { projectBoards } from '@core/boards';
import { MAX_SCHEMATIC_TITLE, SCHEMATIC_AVATAR_ICONS, schematicAppearanceGroup, validateSchematicAppearance, type ResolvedSchematicAppearance, type SchematicAppearance, type SchematicAppearanceTarget, type SchematicAvatarIcon } from '@core/schematicAppearance';
import { dispatch, useApp, useLookup } from '@/state/store';
import { HardwareAvatar } from '@/features/wiring/HardwareAvatar';
import { SchematicModal } from '@/features/wiring/SchematicModal';
import { appearanceOverride, appearancePreview } from '@/features/wiring/schematicAppearanceDraft';
import { schematicAvatarFile } from '@/features/wiring/schematicAvatarFile';
import '@/features/wiring/schematicAppearance.css';

const LABELS: Record<SchematicAvatarIcon, string> = { board: 'Control board', module: 'Module', sensor: 'Sensor', component: 'Component', motor: 'Motor', 'dc-motor': 'DC motor', bldc: 'Brushless motor', stepper: 'Stepper motor', servo: 'Servo', battery: 'Battery' };
const COLORS = ['#2c907e', '#527fda', '#a278d1', '#ce923f', '#8293a8', '#d76672'];
const GROUP_NAMES: Record<string, string> = { boards: 'Control boards', actuators: 'Actuators', batteries: 'Batteries', modules: 'Modules' };

/** Appearance is a shared undoable command; the preview never writes engineering data. */
export function SchematicAppearanceDialog({ target, close }: { target: SchematicAppearanceTarget; close(): void }) {
  const project = useApp((state) => state.project)!;
  const lookup = useLookup();
  const [patch, setPatch] = useState<SchematicAppearance>({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const upload = useRef(0);
  const name = target.kind === 'board' ? projectBoards(project).find((board) => board.id === target.id)?.name
    : target.kind === 'part' ? project.parts.find((part) => part.id === target.id)?.name
    : GROUP_NAMES[target.id];
  const own = { ...appearanceOverride(project, target), ...patch };
  let preview: ResolvedSchematicAppearance | undefined;
  let hasGroupImage = false;
  try {
    preview = appearancePreview(project, lookup, target, patch);
    hasGroupImage = !!project.schematicAppearance?.[schematicAppearanceGroup(project, lookup, target)]?.imageDataUrl;
  } catch { /* Removed targets stay safely closeable. */ }
  let invalid = '';
  try { validateSchematicAppearance(own); } catch (cause) { invalid = (cause as Error).message; }
  const change = (next: SchematicAppearance) => { setError(''); setPatch((current) => ({ ...current, ...next })); };
  const chooseIcon = (icon?: SchematicAvatarIcon) => { upload.current++; setLoading(false); change({ icon, imageDataUrl: null }); };
  const save = async (reset = false) => {
    if (busy || loading || !preview || !name || !reset && invalid) return;
    const source = project.id;
    setBusy(true);
    const latest = useApp.getState().project;
    if (!latest || latest.id !== source) { setBusy(false); return; }
    const appearance = reset ? null : validateSchematicAppearance({ ...appearanceOverride(latest, target), ...patch });
    const result = await dispatch({ type: 'schematic.appearance.set', target, appearance });
    setBusy(false);
    if (result && useApp.getState().project?.id === source) close();
  };
  const chooseImage = async (image: File) => {
    const request = ++upload.current;
    const source = project.id;
    setLoading(true); setError('');
    try {
      const imageDataUrl = await schematicAvatarFile(image);
      if (upload.current === request && useApp.getState().project?.id === source) change({ imageDataUrl });
    } catch (cause) { if (upload.current === request) setError((cause as Error).message); }
    finally { if (upload.current === request) setLoading(false); }
  };
  return <SchematicModal wide title="Customize avatar" description={name ? `${name} · appearance` : 'This item is no longer available.'} close={close}>
    {!preview || !name ? <div className="schematic-dialog-body"><p className="dialog-note">This item was removed while the dialog was open.</p><button className="btn" onClick={close}>Close</button></div> : <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="schematic-dialog-body schematic-avatar-layout">
        <aside className="schematic-avatar-preview"><HardwareAvatar appearance={preview} size={160} /><p>{preview.imageDataUrl ? 'Custom image' : 'Library illustration'}<small>{target.kind === 'group' ? 'Default for this group' : 'One shared project item'}</small></p></aside>
        <div className="schematic-avatar-fields"><fieldset className="schematic-avatar-icons"><legend>Hardware icon</legend><button type="button" className="schematic-avatar-default" onClick={() => chooseIcon()}>Use default</button><div className="schematic-avatar-icon-grid">{SCHEMATIC_AVATAR_ICONS.map((icon) => <button type="button" className="schematic-avatar-icon-choice" key={icon} aria-label={`Use ${LABELS[icon]} avatar`} aria-pressed={own.icon === icon} onClick={() => chooseIcon(icon)}><HardwareAvatar appearance={{ icon, color: own.color }} size={44} /><span>{LABELS[icon]}</span></button>)}</div></fieldset>
          <label htmlFor="schematic-avatar-color">Accent</label><div className="schematic-avatar-swatches">{COLORS.map((color) => <button type="button" key={color} aria-label={`Use accent ${color}`} aria-pressed={own.color === color} style={{ background: color }} onClick={() => change({ color })} />)}<button type="button" className="schematic-avatar-default" onClick={() => change({ color: undefined })}>Default</button></div><input id="schematic-avatar-color" value={own.color ?? ''} maxLength={7} placeholder="Default color" onChange={(event) => change({ color: event.target.value || undefined })} />
          <label>Custom image</label><input ref={file} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Avatar image file" hidden onChange={(event) => { const image = event.target.files?.[0]; event.target.value = ''; if (image) void chooseImage(image); }} /><div className="schematic-avatar-image-actions"><button type="button" className="btn" disabled={loading} onClick={() => file.current?.click()}>{loading ? 'Reading image…' : 'Choose image…'}</button>{preview.imageDataUrl && <button type="button" className="btn" onClick={() => { upload.current++; setLoading(false); change({ imageDataUrl: null }); }}>Use icon</button>}{target.kind !== 'group' && hasGroupImage && own.imageDataUrl !== undefined && <button type="button" className="btn" disabled={loading} onClick={() => change({ imageDataUrl: undefined })}>Use group image</button>}</div>
          <p className="dialog-note">PNG, JPEG or WebP, best square. Photos are resized and stored with the project.</p>
          {target.kind === 'part' && <><label htmlFor="schematic-avatar-title">Title on the sheet</label><input id="schematic-avatar-title" value={own.title ?? ''} maxLength={MAX_SCHEMATIC_TITLE} placeholder={name} onChange={(event) => change({ title: event.target.value || undefined })} /><p className="dialog-note">Written beside the picture, with the exact module under it. Empty uses the part's name.</p></>}<p className="dialog-note">This changes the avatar. Pins, connections and engineering data stay the same.</p>{(error || invalid) && <p role="alert" className="schematic-avatar-error">{error || invalid}</p>}
        </div>
      </div><footer><button type="button" className="btn schematic-avatar-reset" disabled={busy || loading} onClick={() => void save(true)}>Reset to default</button><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={busy || loading || !!invalid}>{busy ? 'Saving…' : 'Save appearance'}</button></footer>
    </form>}
  </SchematicModal>;
}
