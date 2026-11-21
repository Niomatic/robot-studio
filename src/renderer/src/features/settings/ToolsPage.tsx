import { CircleCheck, CircleDashed, Cpu, Download, FileCode2, RefreshCw, Route, Terminal, Waypoints } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { SystemInterpreters } from '@/state/pythonEnvironments';
import { request, useApp } from '@/state/store';

interface Found { available: boolean; path?: string; version?: string; error?: string }

/** A tool the studio runs on this computer: what it is for, whether it is here, which version, where. */
function ToolCard({ icon, name, does, found, children }: { icon: ReactNode; name: string; does: string; found: Found | null; children?: ReactNode }) {
  const state = !found ? 'looking' : found.available ? 'here' : 'missing';
  return (
    <div className={`tool-card ${state}`}>
      <div className="tool-card-icon">{icon}</div>
      <div className="tool-card-text">
        <div className="tool-card-name">
          {name}
          {found?.available && found.version && <span className="tool-card-version">{found.version}</span>}
        </div>
        <div className="tool-card-does">{does}</div>
        {found?.path && <div className="tool-card-path" title={found.path}>{found.path}</div>}
        {found && !found.available && <div className="tool-card-error">{found.error ?? 'Not found on this computer.'}</div>}
        {children}
      </div>
      <span className={`tool-card-state ${state}`}>
        {state === 'here' ? <CircleCheck size={14} /> : <CircleDashed size={14} />}
        {state === 'here' ? 'Ready' : state === 'missing' ? 'Not found' : 'Looking…'}
      </span>
    </div>
  );
}

/**
 * The programs Robot Studio works with on this computer (brief 180): KiCad, the router, the compiler of the boards, the
 * code's language server, Python. Found by the studio where they are installed; nothing here is a setting to type.
 */
export function ToolsPage() {
  const toolchain = useApp((s) => s.firmware?.toolchain ?? null);
  const openSettings = useApp((s) => s.openSettings);
  const [kicad, setKicad] = useState<Found | null>(null);
  const [router, setRouter] = useState<Found | null>(null);
  const [clangd, setClangd] = useState<Found | null>(null);
  const [python, setPython] = useState<SystemInterpreters | null>(null);
  const [busy, setBusy] = useState(false);

  const look = (refresh = false) => {
    void request<Found>('kicad.status').then((s) => setKicad(s ?? { available: false }));
    void request<Found>('pcb.native.status').then((s) => setRouter(s ?? { available: false }));
    void request<Found>('language.status').then((s) => setClangd(s ?? { available: false }));
    void request<SystemInterpreters>('python.systemInterpreters', { refresh }).then(setPython);
    if (refresh) void request('firmware.refresh');
  };
  useEffect(() => look(), []);

  const choose = async (path: string) => {
    setBusy(true);
    try {
      await request('python.choose', { path });
      setPython(await request<SystemInterpreters>('python.systemInterpreters'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tools-page">
      <div className="tools-actions">
        <button className="btn sm" onClick={() => look(true)}><RefreshCw size={13} /> Look again</button>
      </div>
      <ToolCard icon={<Waypoints size={18} />} name="KiCad" does="Checks the schematic and the boards (ERC, DRC), fills copper pours and writes the files a board house makes a board from." found={kicad} />
      <ToolCard icon={<Route size={18} />} name="KiCad router" does="KiCad's own Push & Shove, differential pairs and length tuning, as you route by hand." found={router} />
      <ToolCard icon={<Cpu size={18} />} name="Arduino CLI" does="Builds the code of a board and uploads it to the board." found={toolchain}>
        {toolchain && !toolchain.available && toolchain.installable && (
          <button className="btn sm primary" onClick={() => void request('firmware.installToolchain')}><Download size={13} /> Install {toolchain.installable.version}</button>
        )}
        {toolchain?.available && toolchain.cores.length > 0 && <div className="tool-card-chips">{toolchain.cores.map((core) => <span key={core.id}>{core.id} {core.version}</span>)}</div>}
      </ToolCard>
      <ToolCard icon={<FileCode2 size={18} />} name="clangd" does="Understands the C++ of the boards in the Code place: completion, where a name is defined and used, renaming." found={clangd} />
      <ToolCard icon={<Terminal size={18} />} name="System Python" does="Runs local Python for projects that use System Python. Manage shared profiles and their packages in Environments." found={python ? { available: !!python.chosen, path: python.chosen?.path, version: python.chosen ? `Python ${python.chosen.version}` : undefined, error: 'No Python interpreter was found. Install Python from python.org, then look again.' } : null}>
        {python && python.list.length > 1 && (
          <div className="tool-card-choices" role="radiogroup" aria-label="Python interpreter">
            {python.list.map((item) => (
              <button key={item.path} role="radio" aria-checked={python.chosen?.path === item.path} disabled={busy} className={`set-preset ${python.chosen?.path === item.path ? 'on' : ''}`} title={`${item.path} — found through ${item.source}`} onClick={() => void choose(item.path)}>
                Python {item.version}
              </button>
            ))}
          </div>
        )}
        <button className="btn sm" onClick={() => openSettings('environments')}>Open Environments</button>
      </ToolCard>
    </div>
  );
}
