import { ArrowUpRight } from 'lucide-react';
import { boardById } from '@core/boards';
import { MANIFEST_NAME } from '@core/package';
import type { SchematicAppearance, SchematicAppearanceGroup } from '@core/schematicAppearance';
import { useApp } from '@/state/store';
import { Page, type OverviewProps } from './blocks';

/** Whose picture a file is, from its manifest id ("part:U1", "board:PCB1", "group:modules"). */
function owner(id: string | undefined): { kind: string; id: string } | null {
  const at = id?.indexOf(':') ?? -1;
  return id && at > 0 ? { kind: id.slice(0, at), id: id.slice(at + 1) } : null;
}

/** A project cover or a schematic picture, with a link to the place that shows it. */
export function PictureOverview({ file, go }: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const setWorkspace = useApp((s) => s.setWorkspace);
  if (file.kind === 'project-cover') return (
    <Page>
      {project.coverImageDataUrl
        ? <img className="pv-picture" src={project.coverImageDataUrl} alt={`Project image for ${project.name}`} />
        : <div className="pv-none">The project image was removed.</div>}
      <div className="pv-actions"><button type="button" className="btn" onClick={() => go(MANIFEST_NAME)}>Project overview <ArrowUpRight size={13} /></button></div>
    </Page>
  );
  const of = owner(file.id);
  const part = of?.kind === 'part' ? project.parts.find((p) => p.id === of.id) : undefined;
  let look: SchematicAppearance | undefined;
  try {
    look = part ? part.schematicAppearance : of?.kind === 'board' ? boardById(project, of.id).appearance : of?.kind === 'group' ? project.schematicAppearance?.[of.id as SchematicAppearanceGroup] : undefined;
  } catch { look = undefined; }
  const whose = part ? `${part.id} · ${part.name}` : of?.kind === 'board' ? `board ${of.id}` : of ? `the ${of.id} group` : 'an item';
  return (
    <Page lead={`The picture of ${whose}. It is shown in the top band of its symbol on the schematic sheet, in the navigator and in System Overview, so the robot's boards and modules are recognised at a glance. It is kept here as a file of its own.`}>
      {look?.imageDataUrl ? <img className="pv-picture" src={look.imageDataUrl} alt={`Picture of ${whose}`} /> : <div className="pv-none">The picture is not in the project any more.</div>}
      <div className="pv-actions"><button className="btn" onClick={() => setWorkspace('schematic')}>Open in Schematic <ArrowUpRight size={13} /></button></div>
    </Page>
  );
}
