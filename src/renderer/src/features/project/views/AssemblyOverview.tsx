import { ArrowUpRight, Boxes } from 'lucide-react';
import { useMemo } from 'react';
import { childAssemblies, partsIn } from '@core/assembly';
import { buildBom, totalMass } from '@core/checks';
import { GROUP_INFO, PART_GROUPS, groupCounts, groupOf, moduleGroup } from '@core/groups';
import { joints } from '@core/joints';
import type { Assembly, PartGroup } from '@core/types';
import { useApp, useLookup } from '@/state/store';
import { GroupIcon } from '@/ui/GroupIcon';
import { Block, GroupBar, Page, Stats, fileOf, plural, type OverviewProps } from './blocks';

const kg = (grams: number): string => (grams >= 1000 ? `${(grams / 1000).toFixed(2)} kg` : `${Math.round(grams)} g`);

/**
 * The assembly file: the robot as what it is made of — how many parts and what kind, the
 * sub-assemblies it is built from, and every kind of part with how many the robot takes.
 */
export function AssemblyOverview({ listing, go }: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const setWorkspace = useApp((s) => s.setWorkspace);
  const setFocusAssembly = useApp((s) => s.setFocusAssembly);
  const counts = useMemo(() => groupCounts(project, lookup), [project, lookup]);
  const bom = useMemo(() => buildBom(project, lookup), [project, lookup]);
  const made = bom.filter((l) => l.sourcing === 'make');
  const bought = bom.filter((l) => l.sourcing === 'buy');
  const most = Math.max(1, ...PART_GROUPS.map((g) => counts[g]));

  const groupsOf = (id: string): Record<PartGroup, number> => {
    const out = Object.fromEntries(PART_GROUPS.map((g) => [g, 0])) as Record<PartGroup, number>;
    for (const part of partsIn(project, id)) out[groupOf(part, lookup(part.moduleId))]++;
    return out;
  };
  const open = (assembly: Assembly) => {
    setFocusAssembly(assembly.id);
    setWorkspace('assembly');
  };
  const top = childAssemblies(project, undefined);

  return (
    <Page lead={`${project.name} as one assembly: ${plural(project.parts.length, 'part')} built up from ${plural(project.assemblies.length, 'sub-assembly', 'sub-assemblies')}. Every part sits in one of the five standard groups, and is either made here or bought.`}>
      <Stats
        items={[
          { value: project.parts.length, label: 'parts' },
          { value: project.assemblies.length, label: 'sub-assemblies' },
          { value: made.reduce((n, l) => n + l.quantity, 0), label: 'made here', tone: 'var(--make)', title: plural(made.length, 'design') },
          { value: bought.reduce((n, l) => n + l.quantity, 0), label: 'bought', tone: 'var(--accent)', title: plural(bought.length, 'kind') },
          { value: joints(project).length, label: 'joints' },
          { value: kg(totalMass(bom)), label: 'mass', title: 'The parts whose mass is known, added up' },
        ]}
      />

      <Block title="By standard group">
        {PART_GROUPS.map((g) => (
          <div key={g} className="pv-row">
            <span className="pv-icon" style={{ color: `var(--group-${g})`, background: `color-mix(in srgb, var(--group-${g}) 14%, transparent)` }}>
              <GroupIcon group={g} size={15} />
            </span>
            <span className="pv-row-main">
              <b>{GROUP_INFO[g].label}</b>
              <span>{GROUP_INFO[g].what}</span>
            </span>
            <span className="pv-meter">
              <span style={{ width: `${(counts[g] / most) * 100}%`, background: `var(--group-${g})` }} />
            </span>
            <span className="pv-count">{counts[g]}</span>
          </div>
        ))}
      </Block>

      <Block title="Sub-assemblies" aside="a click opens it in the Robot place" flat>
        {top.length ? (
          <div className="pv-cards">
            {top.map((assembly) => {
              const inner = childAssemblies(project, assembly.id);
              const groups = groupsOf(assembly.id);
              return (
                <article key={assembly.id} className="pv-asm" role="button" tabIndex={0} onClick={() => open(assembly)} onKeyDown={(e) => e.key === 'Enter' && open(assembly)}>
                  <header>
                    <Boxes size={15} />
                    <b>{assembly.name}</b>
                    <span className="pv-count">{partsIn(project, assembly.id).length}</span>
                    <ArrowUpRight size={13} className="pv-go" />
                  </header>
                  <GroupBar counts={groups} />
                  {assembly.description && <p>{assembly.description}</p>}
                  {inner.length > 0 && (
                    <div className="pv-tags">
                      {inner.map((child) => (
                        <button
                          key={child.id}
                          className="pv-tag link"
                          title={`Open ${child.name} in the Robot place`}
                          onClick={(e) => {
                            e.stopPropagation();
                            open(child);
                          }}
                        >
                          {child.name} <em>{partsIn(project, child.id).length}</em>
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="pv-card">
            <div className="pv-none">No sub-assemblies: every part sits directly in the robot.</div>
          </div>
        )}
      </Block>

      <Block title="What it is made of" aside={`${plural(bom.length, 'kind')} of part · a click shows one`}>
        {[...made, ...bought]
          .sort((a, b) => (a.sourcing === b.sourcing ? b.quantity - a.quantity || a.name.localeCompare(b.name) : a.sourcing === 'make' ? -1 : 1))
          .map((line) => {
            const group = moduleGroup(lookup(line.moduleId));
            const path = fileOf.module(listing, line.moduleId);
            return (
              <button key={line.moduleId} className="pv-row pv-click dense" disabled={!path} onClick={() => path && go(path)}>
                <GroupIcon group={group} size={13} />
                <span className="pv-row-main">
                  <b>{line.name}</b>
                </span>
                <span className={`pv-pill ${line.sourcing}`}>{line.sourcing === 'make' ? 'Made here' : 'Bought'}</span>
                <span className="pv-count">× {line.quantity}</span>
              </button>
            );
          })}
      </Block>
    </Page>
  );
}
