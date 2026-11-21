import { CATEGORY_LABEL, type ModuleDef } from '@core/types';
import { PORT_COLORS } from '@/three/build';
import { specLabel } from '@/ui/moduleText';
import { Block, Fact } from '../blocks';
import { specParts } from '../detailsModel';
import { ComputeBlock } from '../compute/ComputeBlock';
import { ActuatorBlock } from '../actuator/ActuatorBlock';

/**
 * The data sheet of a bought part: who makes it and to which standard, its specifications
 * with their units, and where other parts can be mounted on it.
 */
export function SpecSheet({ def, partId }: { def: ModuleDef; partId?: string }) {
  const specs = Object.entries(def.specs);
  return (
    <>
      <Block title="What it is">
        <div className="dt-facts">
          <Fact k="kind">{[CATEGORY_LABEL[def.category], def.subcategory].filter(Boolean).join(' · ')}</Fact>
          {def.manufacturer && <Fact k="maker">{def.manufacturer}</Fact>}
          {def.standard && <Fact k="standard">{def.standard}</Fact>}
          <Fact k="catalogue id" title="The id agents and files know it by">
            <span className="mono">{def.id}</span>
          </Fact>
        </div>
      </Block>

      {/* A computer: what it carries and, in the robot, its budget (brief 217, L1). */}
      {def.compute && <ComputeBlock def={def} partId={partId} />}
      <ActuatorBlock def={def} partId={partId} />

      <Block title="Specifications" right={specs.length || undefined}>
        {specs.length ? (
          <div className="dt-specs">
            {specs.map(([key, value]) => {
              const { name, unit } = specParts(specLabel(key));
              return (
                <div key={key}>
                  <span className="k">{name}</span>
                  <span className="v">
                    {String(value)}
                    {unit && <i>{unit}</i>}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="dt-note">Its catalogue entry states no specifications.</p>
        )}
      </Block>

      {def.ports?.length ? (
        <Block title="Mounting points" right={def.ports.length}>
          <div className="dt-ports">
            {def.ports.map((port) => (
              <div key={port.id} title={port.note}>
                <span className="kind-dot" style={{ background: PORT_COLORS[port.kind] }} />
                <span className="mono grow">{port.id}</span>
                <span className="k">{[port.kind, port.diameter !== undefined ? `Ø${port.diameter}` : null].filter(Boolean).join(' · ')}</span>
              </div>
            ))}
          </div>
        </Block>
      ) : null}
    </>
  );
}
