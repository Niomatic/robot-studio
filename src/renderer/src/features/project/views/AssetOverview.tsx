import { Wrench } from 'lucide-react';
import { stepAssets } from '@core/solid';
import { useApp } from '@/state/store';
import { Block, Page, fileOf, type OverviewProps } from './blocks';

/** An imported model: what it is for, and the parts of the robot that are built from it. */
export function AssetOverview({ file, listing, go }: OverviewProps) {
  const users = useApp((s) => s.project!.customModules.filter((m) => stepAssets(m.solid?.features ?? []).some((asset) => file.path.endsWith(`/${asset}`))));
  return (
    <Page lead="Geometry imported from a STEP file. It is kept with the project, so the parts made from it can always be built again — on any computer the project is opened on.">
      <Block title="Used by">
        {users.map((m) => {
          const path = fileOf.module(listing, m.id);
          return (
            <button key={m.id} className="pv-row pv-click" disabled={!path} onClick={() => path && go(path)}>
              <span className="pv-icon tone-make">
                <Wrench size={14} />
              </span>
              <span className="pv-row-main">
                <b>{m.name}</b>
                {m.description && <span>{m.description}</span>}
              </span>
            </button>
          );
        })}
        {!users.length && <div className="pv-none">No part uses it any more.</div>}
      </Block>
    </Page>
  );
}
