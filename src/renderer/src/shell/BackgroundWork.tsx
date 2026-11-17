import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { JOB_SHOWN_AFTER_MS, type BackgroundJob } from '@core/jobs';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import './backgroundWork.css';

/** The places whose own bar at their foot shows the background work; elsewhere it floats in the corner. */
const HOSTED = new Set(['pcb', 'code']);

/** Re-renders a few times a second while anything runs: a job is shown once it has run a moment, and its time counts. */
function useClock(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [running]);
  return now;
}

const seconds = (job: BackgroundJob, now: number) => `${Math.max(0, Math.round((now - job.startedAt) / 1000))} s`;

/** A ring that fills as the job goes; it turns while how far it is is not known. */
function Ring({ progress }: { progress: number | null }) {
  const r = 6, around = 2 * Math.PI * r;
  return (
    <svg className={'bg-work-ring' + (progress === null ? ' turning' : '')} viewBox="0 0 16 16" aria-hidden>
      <circle cx="8" cy="8" r={r} className="track" />
      <circle cx="8" cy="8" r={r} className="done" strokeDasharray={around} strokeDashoffset={progress === null ? around * .7 : around * (1 - progress)} />
    </svg>
  );
}

function Bar({ progress }: { progress: number | null }) {
  return <span className={'bg-work-bar' + (progress === null ? ' unknown' : '')}><i style={progress === null ? undefined : { width: `${(progress * 100).toFixed(1)}%` }} /></span>;
}

const stop = (job: BackgroundJob) => void client.call('jobs.cancel', { id: job.id }).catch(() => undefined);

/**
 * The server's background work (brief 154): the newest job with what it is doing and how far it is, how many more run,
 * and on a click every job with a way to stop the ones that may be stopped. Nothing shows while the studio is idle, and a
 * job that ends within a moment never shows. `floating` is the corner of the window, for places without a bar at
 * their foot; a place with one (PCB, Code) puts it there and the corner stays empty.
 */
export function BackgroundWork({ floating = false }: { floating?: boolean }) {
  const jobs = useApp((s) => s.jobs), workspace = useApp((s) => s.workspace), home = useApp((s) => s.home);
  const now = useClock(jobs.length > 0);
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null);
  // The list opens upward from the chip, over everything: a bar at the foot of a place clips what overflows it.
  const [at, setAt] = useState<{ right: number; bottom: number } | null>(null);
  const shown = jobs.filter((job) => now - job.startedAt >= JOB_SHOWN_AFTER_MS);
  useEffect(() => { if (!shown.length) setOpen(false); }, [shown.length]);
  useEffect(() => {
    if (!open) return;
    const place = () => { const rect = anchor.current?.getBoundingClientRect(); if (rect) setAt({ right: Math.max(8, window.innerWidth - rect.right), bottom: window.innerHeight - rect.top + 8 }); };
    place();
    const away = (event: PointerEvent) => { const target = event.target as Node; if (!anchor.current?.contains(target) && !list.current?.contains(target)) setOpen(false); };
    window.addEventListener('resize', place);
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', away, true); window.addEventListener('keydown', escape, true);
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', escape, true); window.removeEventListener('resize', place); };
  }, [open]);
  if (floating && !home && HOSTED.has(workspace)) return null;
  if (!shown.length) return null;
  const lead = shown[shown.length - 1];
  const chip = (
    <div ref={anchor} className={'bg-work' + (floating ? ' float' : '') + (open ? ' open' : '')} role="status" aria-live="polite">
      <button className="bg-work-lead" title="Background work — click for all of it" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Ring progress={lead.progress} />
        <span className="bg-work-text"><b>{lead.label}</b>{lead.detail && <span> — {lead.detail}</span>}</span>
        <Bar progress={lead.progress} />
        {shown.length > 1 && <span className="bg-work-more">+{shown.length - 1}</span>}
      </button>
      {lead.cancellable && <button className="bg-work-stop" title={`Stop: ${lead.label}`} onClick={() => stop(lead)}><X size={12} /></button>}
      {open && at && createPortal(
        <div ref={list} className="bg-work-list" role="dialog" aria-label="Background work" style={{ right: at.right, bottom: at.bottom }}>
          <div className="bg-work-head">Background work <span>{shown.length}</span></div>
          {[...shown].reverse().map((job) => (
            <div key={job.id} className="bg-work-row">
              <Ring progress={job.progress} />
              <div className="bg-work-what">
                <b>{job.label}</b>
                <span>{job.detail ?? (job.progress === null ? 'Working' : `${Math.round(job.progress * 100)} %`)}</span>
                <Bar progress={job.progress} />
              </div>
              <span className="bg-work-time">{seconds(job, now)}</span>
              {job.cancellable ? <button className="bg-work-stop" title={`Stop: ${job.label}`} onClick={() => stop(job)}><X size={12} /></button> : <span className="bg-work-stop-space" />}
            </div>
          ))}
        </div>, document.body,
      )}
    </div>
  );
  return floating ? createPortal(chip, document.body) : chip;
}
