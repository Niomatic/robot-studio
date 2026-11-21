import { Box, ChevronRight, Copy, ShoppingBag, TriangleAlert, Weight } from 'lucide-react';
import { useMemo } from 'react';
import { buildBom, totalMass } from '@core/checks';
import { GROUP_INFO, groupOf } from '@core/groups';
import { isRouted } from '@core/routes';
import { CATEGORY_LABEL, PROCESS_LABEL, type ModuleDef, type PartInstance } from '@core/types';
import { PickedFace } from '@/features/inspector/sections/PickedFace';
import { ProgramState } from '@/features/inspector/sections/Program';
import { Wire } from '@/features/inspector/sections/Wire';
import { useApp, useIssues, useLookup, type DetailsTab } from '@/state/store';
import { GroupIcon } from '@/ui/GroupIcon';
import { Meter, Stat } from '../blocks';
import { BoardCard } from '../BoardCard';
import { PcbCard } from '../PcbCard';
import { massText, shareText, sizeOf } from '../detailsModel';
import { Moves } from '../Moves';
import { PartHero } from '../PartHero';
import { PROCESS_ICON } from '../process';
import { PinStrip, usePins } from './Wiring';

/**
 * A part at a glance: the part itself to turn, what is wrong with it if anything, the three
 * numbers a person asks for first, whether it is made or bought, how far it is wired — and,
 * where the robot is looked at in 3D, how it moves.
 */
export function PartOverview({ part, def, go, schematic = false, projectPart }: { part: PartInstance; def: ModuleDef; go(tab: DetailsTab): void; schematic?: boolean; projectPart: boolean }) {
  const project = useApp((s) => s.project)!;
  const select = useApp((s) => s.select);
  // How a part moves belongs to the places that show the robot: on a schematic sheet a joint's slider would move nothing in sight.
  const in3d = useApp((s) => s.workspace === 'assembly' || s.workspace === 'motion');
  const { pins, wired } = usePins(part, def);
  const lookup = useLookup();
  const issues = useIssues();
  const made = def.manufacturing;
  const group = groupOf(part, def);
  const same = project.parts.filter((p) => p.moduleId === def.id);
  const robotMass = useMemo(() => totalMass(buildBom(project, lookup)), [project, lookup]);
  const size = useMemo(() => sizeOf(def), [def]);
  const mine = issues.filter((i) => i.parts?.includes(part.id));
  const hasError = mine.some((issue) => issue.severity === 'error');
  const wire = isRouted(part);
  const ProcessIcon = made ? PROCESS_ICON[made.process] : projectPart ? Box : ShoppingBag;
  const source = made
    ? [made.material, made.fill !== undefined ? `${Math.round(made.fill * 100)} % fill` : '', made.tolerance ? `ISO 2768-${made.tolerance}` : ''].filter(Boolean).join(' · ') || 'A part designed for this robot'
    : [def.manufacturer, def.standard].filter(Boolean).join(' · ') || (projectPart ? 'Manufacturing process not set' : 'A standard part');

  return (
    <>
      {!wire && <PartHero def={def} />}

      {mine.length > 0 && (
        <details key={part.id} className={`dt-block dt-checks ${hasError ? 'bad' : 'warn'}`} open={hasError}>
          <summary><TriangleAlert size={14} />{mine.length === 1 ? '1 design check' : `${mine.length} design checks`} <ChevronRight size={14} /></summary>
          {mine.slice(0, 3).map((issue, i) => (
            <p key={i} className="dt-issue">
              <TriangleAlert size={13} />
              <span>{issue.message}</span>
            </p>
          ))}
          {mine.length > 3 && <button type="button" className="btn sm" onClick={() => useApp.getState().setDrawer('problems')}>View all project checks <ChevronRight size={12} /></button>}
        </details>
      )}

      {def.description && !def.board && <p className="dt-lead">{def.description}</p>}

      {!wire && (
        <div className="dt-stats">
          <Stat
            icon={<Weight size={12} />}
            label="Mass"
            value={def.mass_g !== undefined ? massText(def.mass_g) : '—'}
            sub={def.mass_g !== undefined && robotMass > 0 ? `${shareText(def.mass_g, robotMass)} of the robot` : 'not given'}
            share={def.mass_g !== undefined && robotMass > 0 ? <Meter value={def.mass_g / robotMass} tone={made ? 'make' : 'accent'} /> : undefined}
            title={robotMass > 0 ? `The whole robot: ${massText(robotMass)}` : undefined}
          />
          <Stat icon={<Box size={12} />} label="Size" value={`${size[0]} × ${size[1]}`} sub={`× ${size[2]} mm`} title={`${size.join(' × ')} mm, in the part's own frame`} />
          <Stat
            icon={<Copy size={12} />}
            label="In the robot"
            value={`× ${same.length}`}
            sub={same.length > 1 ? 'select them all' : 'the only one'}
            title={same.length > 1 ? `Select all ${same.length}: ${same.map((p) => p.id).join(', ')}` : undefined}
            onClick={same.length > 1 ? () => select(same.map((p) => p.id)) : undefined}
          />
        </div>
      )}

      {/* On a schematic sheet the first thing a part can do is go to its PCB, or onto it (brief 182). */}
      {schematic && <PcbCard part={part} def={def} />}

      {def.board && <BoardCard def={def} />}

      <button className={`dt-source ${made ? 'make' : 'buy'}`} title={made ? 'Build: how it is made, the files a maker needs — and making it on your machine' : 'Its data sheet'} onClick={() => go(made ? 'making' : 'specs')}>
        <span className="ico">
          <ProcessIcon size={18} />
        </span>
        <span className="grow">
          <b>{made ? `Made here · ${PROCESS_LABEL[made.process]}` : projectPart ? 'Project part' : `Bought · ${wire ? (def.subcategory ?? CATEGORY_LABEL[def.category]) : CATEGORY_LABEL[def.category]}`}</b>
          <i>{source}</i>
        </span>
        <ChevronRight size={15} />
      </button>

      <div className="dt-group" title={GROUP_INFO[group].rule}>
        <GroupIcon group={group} size={14} />
        <b>{GROUP_INFO[group].label}</b>
        <span>{GROUP_INFO[group].what}</span>
      </div>

      {def.programmable && (
        <button className="dt-program" title="Its program: files, build state and the way onto the board" onClick={() => go('program')}>
          <ProgramState part={part} />
          <ChevronRight size={14} />
        </button>
      )}

      {pins.length > 0 && (
        <button className="dt-block dt-jump" title="Its pins and what they are wired to" onClick={() => go('wiring')}>
          <h4>
            Wiring
            <span className="right">
              {wired} of {pins.length} pins wired <ChevronRight size={13} />
            </span>
          </h4>
          <PinStrip pins={pins} />
        </button>
      )}

      {wire ? <Wire part={part} def={def} /> : in3d && <Moves part={part} />}
      <PickedFace part={part} def={def} />
    </>
  );
}
