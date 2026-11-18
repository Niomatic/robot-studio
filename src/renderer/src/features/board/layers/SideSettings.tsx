import { pcbConfiguration, PCB_MASK_COLORS, type PcbMaskColor } from '@core/pcbConfiguration';
import { explicitPcbStackup, PCB_SILK_COLORS, type PcbSilkColor } from '@core/pcbStack';
import { formatPcbLength, type PcbUnits } from '@core/pcbUnits';
import type { Project } from '@core/types';
import { dispatch } from '@/state/store';
import { MaskPadsAndVias } from '../graphics/BoardGraphicsPanel';
import type { BoardGraphicsController } from '../graphics/useBoardGraphics';
import { MASK_SWATCH, maskColorName } from '../maskColors';

type Side = 'top' | 'bottom';
const INK: Record<PcbSilkColor, string> = { white: '#f4f4ee', black: '#16171a', yellow: '#e6cf3c' };
const SIDE = { top: 'top', bottom: 'bottom' } as const;

/** One side of the stack changed, guarded by what the stack said: a layer panel's change is one Undo step (brief 162). */
function setSide(project: Project, boardId: string, key: 'masks' | 'silkscreen', side: Side, value: unknown) {
  const explicit = explicitPcbStackup(pcbConfiguration(project.pcb).stackup), current = explicit[key];
  void dispatch({ type: 'pcb.configure', projectId: project.id, boardId, configuration: { stackup: { [key]: { ...current, [side]: value } } }, expected: { stackup: { [key]: current } } } as never);
}

/** A silkscreen's own ink (brief 162): the colour this side is printed in, or none — then nothing drawn on it is made. */
export function InkSettings({ project, boardId, side }: { project: Project; boardId: string; side: Side }) {
  const ink = pcbConfiguration(project.pcb).stackup.stack.silkscreen[side];
  return <div className="pcb-zone-field"><span>Ink · {ink ?? 'none: this side is not printed'}</span>
    <div className="pcb-mask-colors" role="radiogroup" aria-label={`${SIDE[side]} silkscreen ink`}>
      {PCB_SILK_COLORS.map((item) => <button key={item} type="button" role="radio" aria-checked={ink === item} aria-label={item} title={`${item[0].toUpperCase() + item.slice(1)} ink`} className={ink === item ? 'on' : ''} style={{ background: INK[item] }} onClick={() => setSide(project, boardId, 'silkscreen', side, item)} />)}
      <button type="button" role="radio" aria-checked={!ink} aria-label="None" title="No silkscreen on this side" className={'pcb-swatch-none' + (!ink ? ' on' : '')} onClick={() => setSide(project, boardId, 'silkscreen', side, null)} />
    </div>
  </div>;
}

/** A mask's own colour and thickness, this side only (brief 162); how it meets pads and vias is the board's, for both. */
export function MaskSideSettings({ project, boardId, side, units, graphics }: { project: Project; boardId: string; side: Side; units: PcbUnits; graphics: BoardGraphicsController }) {
  const mask = pcbConfiguration(project.pcb).stackup.stack.masks[side];
  const pick = (color: PcbMaskColor | null) => setSide(project, boardId, 'masks', side, color ? { color, thickness: mask?.thickness ?? .02 } : null);
  return <>
    <div className="pcb-zone-field"><span>Colour · {mask ? `${maskColorName(mask.color)}, ${formatPcbLength(mask.thickness, units)} thick` : 'none: the copper of this side is bare'}</span>
      <div className="pcb-mask-colors" role="radiogroup" aria-label={`${SIDE[side]} solder mask colour`}>
        {PCB_MASK_COLORS.map((item) => <button key={item} type="button" role="radio" aria-checked={mask?.color === item} aria-label={maskColorName(item)} title={`${maskColorName(item)} mask on the ${side}`} className={mask?.color === item ? 'on' : ''} style={{ background: MASK_SWATCH[item] }} onClick={() => pick(item)} />)}
        <button type="button" role="radio" aria-checked={!mask} aria-label="None" title="No solder mask on this side" className={'pcb-swatch-none' + (!mask ? ' on' : '')} onClick={() => pick(null)} />
      </div>
    </div>
    <MaskPadsAndVias pcb={project.pcb} units={units} disabled={graphics.saving} set={graphics.setMask} />
  </>;
}
