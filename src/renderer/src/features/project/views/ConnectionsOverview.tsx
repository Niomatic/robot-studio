import { ArrowRight, Cpu, Smartphone } from 'lucide-react';
import { useMemo } from 'react';
import { CONNECTION_KINDS, controlName } from '@core/controls';
import type { Connection, ConnectionKind } from '@core/types';
import { CONNECTION_ICON } from '@/features/controls/icons';
import { useApp } from '@/state/store';
import { Block, FileLink, Page, Stats, fileOf, plural, type OverviewProps } from './blocks';
import { InputCaps, sameControls } from './ControlsOverview';

/** Who is at the far end of each kind of connection, as a person thinks of it. */
const SENDER: Record<Exclude<ConnectionKind, 'other'>, string> = {
  wifi: 'A phone or a computer on its network',
  bluetooth: 'A paired phone or gamepad',
  usb: 'A computer on a cable',
  internet: 'A server on the Internet',
  radio: 'A radio transmitter',
};
const sender = (connection: Connection): string => (connection.kind === 'other' ? connection.name : SENDER[connection.kind]);

/** The connections file: each way a command reaches the robot drawn as the path it takes — from whom, how, to which board — and what travels on it. */
export function ConnectionsOverview({ listing, go }: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const connections = project.connections ?? [];
  const groups = useMemo(() => sameControls(project), [project]);
  const boards = new Set(connections.flatMap((c) => (c.controller ? [c.controller] : [])));

  return (
    <Page lead="How commands reach the robot: who sends them, how they travel and which board listens — and what each connection carries.">
      <Stats
        items={[
          { value: connections.length, label: connections.length === 1 ? 'connection' : 'connections' },
          { value: boards.size, label: boards.size === 1 ? 'board listens' : 'boards listen' },
          { value: groups.filter((links) => links[0].via).length, label: 'controls carried' },
        ]}
      />
      <Block title="Connections" flat>
        {connections.length ? (
          <div className="pv-stack">
            {connections.map((connection) => {
              const Icon = CONNECTION_ICON[connection.kind];
              const board = project.parts.find((p) => p.id === connection.controller);
              // Its program: the file it starts in when it has one.
              const code = board && [...project.firmware.filter((f) => f.partId === board.id)].sort((a, b) => Number(b.path.startsWith('main.')) - Number(a.path.startsWith('main.')))[0];
              const carried = groups.filter((links) => links[0].via === connection.id);
              return (
                <article key={connection.id} className="pv-connection">
                  <header>
                    <span className="pv-icon big tone-control">
                      <Icon size={18} />
                    </span>
                    <span className="pv-row-main">
                      <b>{connection.name}</b>
                      <span>
                        {CONNECTION_KINDS[connection.kind]} · {connection.id}
                      </span>
                    </span>
                  </header>
                  <div className="pv-path" aria-label={`${sender(connection)} to ${board?.name ?? 'no board yet'} by ${CONNECTION_KINDS[connection.kind]}`}>
                    <span className="pv-node">
                      <Smartphone size={15} />
                      {sender(connection)}
                    </span>
                    <span className="pv-wire">
                      <span className="pv-wire-label">
                        <Icon size={12} />
                        {CONNECTION_KINDS[connection.kind]}
                      </span>
                      <ArrowRight size={14} />
                    </span>
                    <span className={`pv-node ${board ? 'board' : 'missing'}`}>
                      <Cpu size={15} />
                      {board ? `${board.id} · ${board.name}` : 'No board listens yet'}
                    </span>
                  </div>
                  {connection.note && <p className="pv-effect">{connection.note}</p>}
                  <div className="pv-carries">
                    <span className="pv-sub">{carried.length ? `Carries ${plural(carried.length, 'control')}` : 'No control says it arrives by this connection.'}</span>
                    {carried.map((links) => (
                      <span key={links[0].id} className="pv-carried">
                        <InputCaps inputs={links.flatMap((l) => (l.input ? [l.input] : []))} />
                        {controlName(project, links[0])}
                      </span>
                    ))}
                  </div>
                  {code && (
                    <footer>
                      <FileLink path={fileOf.code(listing, code.partId, code.path)} go={go} title="The program on the board that listens">
                        <span className="mono">
                          {code.partId}/{code.path}
                        </span>
                      </FileLink>
                    </footer>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="pv-card">
            <div className="pv-none">No connections yet. An agent adds them (set_connection), or Add → Connection in the Robot place.</div>
          </div>
        )}
      </Block>
    </Page>
  );
}
