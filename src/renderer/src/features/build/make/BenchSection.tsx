import { Wrench } from 'lucide-react';
import { benchTools, type BenchLine } from '@core/build';
import { MAKING_OP } from '@core/making';
import type { MakingOp } from '@core/types';
import { useLookup } from '@/state/store';
import { PartThumb } from '@/ui/PartThumb';
import { MachineArt } from '@/features/build/workshop/MachineArt';
import { OP_ICON } from './ops';

/**
 * What is done to the parts after the machine that shaped them (brief 203): the tools it takes, then the work by kind —
 * pressed in, drilled, reamed, tapped — each part with what it is done on and the tool.
 */
export function BenchSection({ bench }: { bench: BenchLine[] }) {
  const lookup = useLookup();
  const tools = benchTools(bench);
  const ops = [...new Set(bench.map((b) => b.op))] as MakingOp[];
  return (
    <section className="mk-shop" id="bd-make-bench">
      <header className="mk-shop-head">
        <span className="mk-shop-art">
          <MachineArt kind="other" size={50} />
        </span>
        <span className="mk-shop-text">
          <h2>After the machines</h2>
          <p>Bench work — what is drilled, reamed, tapped, pressed in or finished once a part has its shape.</p>
        </span>
        <span className="mk-shop-count">
          <b>{bench.length}</b> {bench.length === 1 ? 'job' : 'jobs'}
          <i>{ops.length === 1 ? 'one kind of work' : `${ops.length} kinds of work`}</i>
        </span>
      </header>
      {tools.length > 0 && (
        <div className="mk-tools">
          <span className="mk-tools-k">Tools it takes</span>
          {tools.map((t) => (
            <span key={t} className="mk-tool">
              <Wrench size={11} />
              {t}
            </span>
          ))}
        </div>
      )}
      {ops.map((op) => {
        const Icon = OP_ICON[op];
        const jobs = bench.filter((b) => b.op === op);
        return (
          <div key={op} className="mk-bench-op">
            <div className="mk-bench-head">
              <span className="mk-step-icon">
                <Icon size={13} />
              </span>
              <b>{MAKING_OP[op].label}</b>
              <span>{MAKING_OP[op].what.replace(/^./, (c) => c.toUpperCase())}</span>
            </div>
            {jobs.map((b, i) => (
              <div key={i} className="mk-job">
                <PartThumb def={lookup(b.moduleId)} size={30} />
                <span className="mk-job-part">
                  <b>{b.part}</b>
                  <span className="mk-qty">× {b.quantity}</span>
                </span>
                <span className="mk-job-what">{b.what || '—'}</span>
                {b.tool && <span className="mk-tool">{b.tool}</span>}
              </div>
            ))}
          </div>
        );
      })}
    </section>
  );
}
