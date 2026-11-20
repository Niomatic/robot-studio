import { AlertTriangle, BrainCircuit, Cable, Camera, Cpu, EthernetPort, HardDrive, MemoryStick, Monitor, Plug, Usb, Zap } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { COMPUTE_KIND_LABEL, type ComputeInterfaceKind } from '@core/compute';
import { computeBudget, type ComputeFacts } from '@core/computeBudget';
import type { ModuleDef } from '@core/types';
import { useApp, useLookup } from '@/state/store';
import { Block } from '../blocks';
import { computeTiles, interfaceRows, powerScale, sourcesOf, type ComputeTile } from './computeModel';
import './compute.css';

const TILE_ICON: Record<ComputeTile['key'], ReactNode> = { cpu: <Cpu size={13} />, memory: <MemoryStick size={13} />, ai: <BrainCircuit size={13} />, power: <Zap size={13} /> };
const PORT_ICON: Record<ComputeInterfaceKind, ReactNode> = { csi: <Camera size={14} />, can: <Cable size={14} />, ethernet: <EthernetPort size={14} />, usb: <Usb size={14} />, pcie: <Plug size={14} />, m2: <HardDrive size={14} />, display: <Monitor size={14} /> };
/** More ports than this are drawn as one glyph and a count. */
const GLYPHS = 8;

/**
 * A computer's compute profile in its data sheet (brief 217, L1; brief 129: visual, not a list of fields): its four numbers as
 * tiles, its power modes on one scale, its interfaces as ports — filled where the robot uses one — and, for a part in the robot,
 * its budget: the rail that feeds it and what the rules found. Every figure's source is one fold away.
 */
export function ComputeBlock({ def, partId }: { def: ModuleDef; partId?: string }) {
  const profile = def.compute!;
  const project = useApp((s) => s.project);
  const lookup = useLookup();
  const budget = useMemo(() => (partId && project ? computeBudget(project, lookup) : null), [partId, project, lookup]);
  const facts: ComputeFacts | undefined = budget?.view.computers.find((c) => c.partId === partId);
  // A computer fed by nothing yet says so in its feed row; its issue would say it twice.
  const issues = budget?.issues.filter((issue) => issue.computer === partId && !(issue.rule === 'compute.power' && !facts?.feeds.length)) ?? [];
  const tiles = computeTiles(profile);
  const scale = powerScale(profile, facts?.feeds.flatMap((feed) => (feed.available_W !== undefined ? [feed.available_W] : [])));
  const rows = interfaceRows(profile, facts ? { csi: facts.cameras.filter((c) => c.csi).length, can: new Set(facts.can.map((d) => d.bus ?? d.partId)).size } : {});
  const sources = sourcesOf(profile);

  return (
    <Block title="Compute" right={<span className="cp-kind">{COMPUTE_KIND_LABEL[profile.kind]}</span>}>
      <div className="cp-tiles">
        {tiles.map((tile) => (
          <div key={tile.key} className={`cp-tile ${tile.key}`}>
            <span className="k">
              {TILE_ICON[tile.key]}
              {tile.label}
            </span>
            <span className="v">{tile.value}</span>
            {tile.sub && <span className="s" title={tile.sub}>{tile.sub}</span>}
          </div>
        ))}
      </div>

      {profile.accelerator && profile.accelerator.performance.length > 1 && (
        <div className="cp-figures" title="As its maker states them: never converted">
          {profile.accelerator.performance.map((f, i) => (
            <span key={i} className="cp-figure">
              <b>{f.value}</b> {f.unit}
              {f.basis && <i>{f.basis}</i>}
            </span>
          ))}
        </div>
      )}

      {facts?.accelerators.map((a) => (
        <div key={a.partId} className="cp-stacked" title={`Mounted on it (${a.via}): its figures count for what this computer can run, its power for what it draws`}>
          <BrainCircuit size={13} />
          <span className="grow">
            On it: <b>{a.name}</b> <span className="mono">{a.partId}</span>
          </span>
          <span className="fig">{a.profile.accelerator?.performance.map((f) => `${f.value} ${f.unit}${f.basis ? ` ${f.basis}` : ''}`).join(' · ')}</span>
        </div>
      ))}

      {scale && (
        <div className="cp-power" aria-label="Power modes">
          <div className="cp-scale">
            <span className="band" style={{ left: `${scale.from * 100}%`, width: `${Math.max(0.01, scale.to - scale.from) * 100}%` }} />
            {facts?.feeds.map((feed) => (feed.available_W !== undefined ? (
              <span key={feed.net} className={`avail ${facts.draw_W !== undefined && facts.draw_W > feed.available_W ? 'short' : ''}`} style={{ left: `${Math.min(1, feed.available_W / scale.max) * 100}%` }} title={`${feed.net} gives ${feed.available_W} W`}>
                <i>{feed.net} {feed.available_W} W</i>
              </span>
            ) : null))}
            {scale.modes.map((mode) => (
              <span key={mode.w} className="mode" style={{ left: `${mode.x * 100}%` }} title={`${mode.w} W mode`}>
                <i>{mode.w}</i>
              </span>
            ))}
          </div>
          <span className="cp-scale-note">{profile.power?.basis ?? 'Power modes, W'}</span>
        </div>
      )}

      {facts && (
        <div className="cp-feeds">
          {facts.feeds.length ? (
            facts.feeds.map((feed) => (
              <div key={feed.net} className={`cp-feed ${issues.some((issue) => issue.severity === 'error' && issue.nets?.includes(feed.net)) ? 'bad' : ''}`}>
                <Zap size={13} />
                <span className="grow">
                  Fed from <b>{feed.net}</b>
                  {feed.volts !== null && ` · ${feed.volts} V${feed.peak !== null && feed.peak > feed.volts ? ` (up to ${feed.peak} V)` : ''}`}
                </span>
                <span className="mono">{feed.available_W !== undefined ? `${facts.draw_W ?? '?'} / ${feed.available_W} W` : 'supply states no current'}</span>
              </div>
            ))
          ) : facts.supplyPins.length ? (
            <div className="cp-feed off">
              <Zap size={13} />
              <span className="grow">Its supply input {facts.supplyPins.join(' / ')} is not wired yet</span>
            </div>
          ) : null}
        </div>
      )}

      {rows.length > 0 && (
        <div className="cp-ports">
          {rows.map((row) => (
            <div key={row.kind} className={`cp-port ${row.used !== undefined && row.used > row.count ? 'over' : ''}`}>
              <span className="ico">{PORT_ICON[row.kind]}</span>
              <span className="what">
                <b>{row.label}</b>
                <i title={row.lines.join('; ')}>{row.lines.join(' · ')}</i>
              </span>
              <span className="glyphs" title={row.used !== undefined ? `${row.used} of ${row.count} used by the robot` : `${row.count}`}>
                {row.count <= GLYPHS ? (
                  Array.from({ length: Math.max(row.count, row.used ?? 0) }, (_, i) => <i key={i} className={`${row.used !== undefined && i < row.used ? 'used' : ''} ${i >= row.count ? 'missing' : ''}`} />)
                ) : (
                  <span className="many">×{row.count}</span>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      {issues.length > 0 && (
        <div className={`cp-issues ${issues.some((issue) => issue.severity === 'error') ? 'bad' : ''}`}>
          {issues.map((issue, i) => (
            <p key={i} className={`dt-issue ${issue.severity}`}>
              <AlertTriangle size={13} />
              <span>{issue.message}</span>
            </p>
          ))}
        </div>
      )}

      <div className="cp-facts">
        {profile.module && (
          <div className="cp-module" title="The module plugs into a carrier board with this connector">
            <svg viewBox={`0 0 ${profile.module.size_mm[0]} ${profile.module.size_mm[1]}`} width={42} height={42 * (profile.module.size_mm[1] / profile.module.size_mm[0])} aria-hidden>
              <rect x={0.5} y={0.5} width={profile.module.size_mm[0] - 1} height={profile.module.size_mm[1] - 1} rx={2} />
              <rect className="edge" x={0.5} y={profile.module.size_mm[1] - 6} width={profile.module.size_mm[0] - 1} height={5.5} />
            </svg>
            <span>
              <b>{profile.module.connector}</b>
              <i>{profile.module.size_mm[0]} × {profile.module.size_mm[1]} mm · needs a carrier board</i>
            </span>
          </div>
        )}
        {profile.host && <p className="dt-note">Goes on {profile.host}.</p>}
        {profile.os && <p className="dt-note">Software: {profile.os.name}</p>}
        {profile.accelerator && <p className="dt-note">Accelerator: {profile.accelerator.name}{profile.accelerator.shared ? (profile.kind === 'accelerator' ? " — it works in its host's memory" : ' — it works in the system memory') : ''}.</p>}
      </div>

      {sources.length > 0 && (
        <details className="cp-sources">
          <summary>Where each figure comes from ({sources.length})</summary>
          {sources.map((s) => (
            <div key={s.source}>
              <span className="mono">{s.source}</span>
              <i>{s.of.join(', ')}</i>
            </div>
          ))}
        </details>
      )}
    </Block>
  );
}
