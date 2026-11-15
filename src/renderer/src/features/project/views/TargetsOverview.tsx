import { Cpu, FileCode, Hammer } from 'lucide-react';
import { UPLOAD_VIA_LABEL } from '@core/types';
import { useApp, useLookup } from '@/state/store';
import { Block, FileLink, Page, Stats, fileOf, plural, type OverviewProps } from './blocks';

/** The build targets: every board that runs a program — which board it is to the compiler, how the program gets onto it, and its files. */
export function TargetsOverview({ listing, go }: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const setWorkspace = useApp((s) => s.setWorkspace);
  const lookup = useLookup();
  const controllers = project.parts.flatMap((part) => {
    const def = lookup(part.moduleId);
    return def?.programmable ? [{ part, def, programmable: def.programmable }] : [];
  });

  return (
    <Page lead="The boards that run a program, and how each is built: the board the compiler builds for, the port it was last sent through, and how the program gets onto the chip.">
      <div className="pv-actions">
        <button className="btn primary" onClick={() => setWorkspace('build')}>
          <Hammer size={14} /> Program them in Build
        </button>
      </div>
      <Stats
        items={[
          { value: controllers.length, label: controllers.length === 1 ? 'controller' : 'controllers' },
          { value: project.firmware.length, label: 'source files' },
        ]}
      />
      <Block title="Controllers" flat>
        <div className="pv-cards">
          {controllers.map(({ part, def, programmable }) => {
            const files = project.firmware.filter((f) => f.partId === part.id);
            return (
              <article key={part.id} className="pv-asm static">
                <header>
                  <Cpu size={15} />
                  <b>
                    {part.id} · {part.name}
                  </b>
                </header>
                <p>{def.name}</p>
                <div className="kv">
                  <span className="k">builds for</span>
                  <span className="v">{part.build?.fqbn ?? programmable.fqbn ?? programmable.platform}</span>
                  <span className="k">gets onto the chip by</span>
                  <span className="v">{programmable.upload ? UPLOAD_VIA_LABEL[programmable.upload.via] : '—'}</span>
                  {part.build?.port && (
                    <>
                      <span className="k">port</span>
                      <span className="v">{part.build.port}</span>
                    </>
                  )}
                  <span className="k">logic</span>
                  <span className="v">{programmable.logicVoltage} V</span>
                </div>
                <div className="pv-tags">
                  {files.map((f) => (
                    <FileLink key={f.path} path={fileOf.code(listing, part.id, f.path)} go={go}>
                      <FileCode size={11} /> <span className="mono">{f.path}</span>
                    </FileLink>
                  ))}
                  {!files.length && <span className="pv-sub">{plural(0, 'source file')}</span>}
                </div>
              </article>
            );
          })}
        </div>
      </Block>
    </Page>
  );
}
