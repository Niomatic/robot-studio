import { CircleAlert, CircleCheck, HardDrive, Loader, Unplug } from 'lucide-react';
import type { ProgramItem } from '@core/build';
import { useApp } from '@/state/store';

export function ControllerStatus({ item }: { item: ProgramItem }) {
  const job = useApp((state) => state.firmware?.job);
  const result = useApp((state) => state.firmware?.results[item.partId]);
  if (item.route === 'copy') return <span className="bp-status info"><HardDrive size={13} /> Copy files</span>;
  if (item.route === 'vendor') return <span className="bp-status"><Unplug size={13} /> Vendor tools</span>;
  if (job && (!job.partId || job.partId === item.partId)) {
    const label = job.kind === 'upload' ? 'Programming' : job.kind === 'build' ? 'Building' : 'Setting up';
    return <span className="bp-status info"><Loader size={13} className="spin" /> {label}</span>;
  }
  if (result?.ok && result.action === 'upload') return <span className="bp-status ok"><CircleCheck size={13} /> Programmed</span>;
  if (result && !result.ok) return <span className="bp-status warn"><CircleAlert size={13} /> {result.action === 'upload' ? 'Upload failed' : 'Build failed'}</span>;
  return <span className="bp-status warn"><CircleAlert size={13} /> {item.files.length ? 'Not programmed' : 'Source needed'}</span>;
}
