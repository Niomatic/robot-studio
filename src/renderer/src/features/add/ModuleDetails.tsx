import { Box, DraftingCompass, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { GROUP_INFO, moduleGroup } from '@core/groups';
import { libraryOfPart } from '@core/library/browse';
import { partDrawingSvg } from '@core/library/partDrawing';
import { standardPictureUrl } from '@core/library/standard';
import { CATEGORY_LABEL, PROCESS_LABEL, type ModuleDef } from '@core/types';
import { assemblyLabel } from '@/ui/assemblyLabel';
import { Specs } from '@/features/inspector/sections/Specs';
import { FootprintPreview } from '@/features/library/FootprintPreview';
import { PartPreview } from '@/features/parts/PartPreview';
import { useApp } from '@/state/store';
import { GroupIcon } from '@/ui/GroupIcon';
import '@/features/inspector/inspector.css';
import '@/features/library/library.css';

/** How the picked part is looked at: turning in 3D, or as its dimension drawing. */
export type PartLook = '3d' | 'drawing';

interface ModuleDetailsProps {
  def: ModuleDef;
  /** Sub-assembly the part will go into; '' = directly under the robot. */
  into: string;
  onInto(assemblyId: string): void;
  onAdd(): void;
  look: PartLook;
  onLook(look: PartLook): void;
}

/**
 * The part that is picked in the catalogue: what it looks like, what it is, and the button that
 * adds it. A part whose drawing can be made from its data has a switch on its picture: its
 * dimension drawing — for a standard board component its footprint — and back to 3D (brief 149).
 */
export function ModuleDetails({ def, into, onInto, onAdd, look, onLook }: ModuleDetailsProps) {
  const project = useApp((s) => s.project)!;
  const libraryRev = useApp((s) => s.libraryRev);
  const group = moduleGroup(def);
  const made = def.manufacturing;
  // Without its name: that is written right under the picture.
  const drawing = useMemo(() => partDrawingSvg(def, { title: false }), [def]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the libraries in effect are not a value React sees: their revision is
  const from = useMemo(() => libraryOfPart(def.id), [def.id, libraryRev]);
  const picture = standardPictureUrl(def.id);
  // A standard board component is drawn as what the board carries of it: its land pattern, to scale.
  const footprint = !drawing && !!picture;
  const drawn = look === 'drawing' && (!!drawing || footprint);
  const what = footprint ? 'footprint on the board, to scale' : 'dimension drawing';
  return (
    <div className="add-details">
      <div className={`add-preview ${drawn ? 'drawn' : ''}`}>
        {/* The drawing is written by the studio's own code from numbers and escaped text. */}
        {!drawn ? <PartPreview module={def} /> : drawing ? <div className="part-drawing" dangerouslySetInnerHTML={{ __html: drawing }} /> : <div className="part-drawing"><FootprintPreview def={def} /></div>}
        {(drawing || footprint) && (
          <button className={`preview-switch ${drawn ? 'on' : ''}`} aria-pressed={drawn} title={drawn ? `Its ${what} — click to turn it in 3D again` : `Turning in 3D — click for its ${what}`} onClick={() => onLook(drawn ? '3d' : 'drawing')}>
            {drawn ? <Box size={14} /> : <DraftingCompass size={14} />}
            {drawn ? '3D' : footprint ? 'Footprint' : 'Drawing'}
          </button>
        )}
      </div>
      <div className="add-details-body">
        <div className="add-title">
          {picture && <img src={picture} alt="" width={44} height={44} />}
          <div className="insp-title">{def.name}</div>
        </div>
        <div className="facts">
          <span className="fact" title={`${GROUP_INFO[group].what} — ${GROUP_INFO[group].holds}.`}>
            <GroupIcon group={group} size={12} />
            {GROUP_INFO[group].label}
          </span>
          {made ? <span className="fact make">Made here · {PROCESS_LABEL[made.process]}</span> : <span className="fact buy">Bought</span>}
          <span className="fact">{CATEGORY_LABEL[def.category]}</span>
          {def.standard && <span className="fact">{def.standard}</span>}
          {from && (
            <span className="fact" title={`From the library ${from.library.name}: ${from.group.name}`}>
              {from.library.name}
            </span>
          )}
        </div>
        {def.description && <p className="desc">{def.description}</p>}
        <Specs def={def} />
      </div>
      <div className="add-details-foot">
        {project.assemblies.length > 0 && (
          <div className="field">
            <label>Goes into</label>
            <select className="input" value={into} onChange={(e) => onInto(e.target.value)}>
              <option value="">Robot (top level)</option>
              {project.assemblies.map((a) => (
                <option key={a.id} value={a.id}>
                  {assemblyLabel(project, a.id)}
                </option>
              ))}
            </select>
          </div>
        )}
        <button className="btn primary block" onClick={onAdd}>
          <Plus size={14} /> Add to the robot
        </button>
      </div>
    </div>
  );
}
