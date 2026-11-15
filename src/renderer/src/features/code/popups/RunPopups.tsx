import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { checkDeployTarget } from '@core/deploy';
import type { PythonInterpreterInfo } from '@core/protocol';
import { client } from '@/state/api';
import { dispatch, request, useApp } from '@/state/store';
import { matchScore } from '../model/match';
import { useCode } from '../ide/codeStore';
import { ListPopup, type ListItem } from './ListPopup';

const close = () => useCode.getState().setPopup(null);

type Found = { list: PythonInterpreterInfo[]; chosen: PythonInterpreterInfo | null };

/**
 * The Python interpreter runs use (brief 126), as JetBrains' interpreter switcher: the ones found on
 * this computer with their versions; a path typed in is tried and kept too.
 */
export function InterpreterPopup() {
  const [found, setFound] = useState<Found | null>(null);
  const load = (refresh: boolean) => void client.call<Found>('python.interpreters', { refresh }).then(setFound, () => setFound({ list: [], chosen: null }));
  useEffect(() => load(false), []);
  const choose = (path: string) => void request('python.choose', { path }).then((r) => r && useApp.getState().toast('info', `Python files run with ${path} now.`));
  const items = useCallback(
    (q: string): ListItem[] => {
      const rows: ListItem[] = (found?.list ?? [])
        .filter((i) => !q || matchScore(q, i.version) > 0 || i.path.toLowerCase().includes(q.toLowerCase()))
        .map((i) => ({
          key: i.path,
          icon: <span className="ide-fi py">py</span>,
          label: `Python ${i.version}`,
          detail: i.path,
          right: found?.chosen?.path === i.path ? 'in use' : i.launcherDefault ? 'py default' : i.source === 'added' ? 'added' : undefined,
          run: () => choose(i.path),
        }));
      if (/[\\/]/.test(q)) rows.push({ key: 'typed', label: `Use ${q}`, detail: 'a python.exe of your own', run: () => choose(q) });
      rows.push({ key: 'again', label: 'Look again', detail: 'after installing a Python', run: () => { setFound(null); load(true); useCode.getState().setPopup({ kind: 'interpreter' }); } });
      return rows;
    },
    [found],
  );
  return <ListPopup title={found ? 'Python interpreter' : 'Looking for Python on this computer…'} placeholder="Filter, or paste the path of a python.exe" items={items} width={620} onClose={close} />;
}

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'robot';

/**
 * Where a Raspberry Pi's files go (brief 126): user@host, the folder on it, the SSH port. Signing in
 * is with the person's SSH key: Robot Studio never asks for a password, and says how to set one up.
 */
export function DeploySettings({ partId }: { partId: string }) {
  const part = useApp((s) => s.project?.parts.find((p) => p.id === partId));
  const known = part?.build?.deploy;
  const [host, setHost] = useState(known?.host ?? 'pi@raspberrypi.local');
  const [path, setPath] = useState(known?.path ?? `~/${slug(useApp.getState().project?.name ?? 'robot')}`);
  const [port, setPort] = useState(String(known?.port ?? 22));
  let problem = '';
  try {
    checkDeployTarget({ host, path, port: Number(port) });
  } catch (e) {
    problem = (e as Error).message;
  }
  const save = async (andDeploy: boolean) => {
    if (problem) return;
    const done = await dispatch({ type: 'firmware.config', partId, deploy: { host, path, port: Number(port) } });
    if (!done) return;
    close();
    if (andDeploy) {
      useCode.getState().showTool('run');
      void request('run.deploy', { partId });
    }
  };
  return createPortal(
    <div className="ide-pop-veil" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        className="ide-pop small deploy"
        role="dialog"
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') close();
          if (e.key === 'Enter') void save(true);
        }}
      >
        <div className="ide-pop-head">
          <span className="ide-pop-title">Deploy {partId} to a Raspberry Pi</span>
        </div>
        <div className="ide-form">
          <label>
            Device
            <input className="input mono" autoFocus spellCheck={false} value={host} onChange={(e) => setHost(e.target.value)} placeholder="pi@raspberrypi.local" />
          </label>
          <label>
            Folder on it
            <input className="input mono" spellCheck={false} value={path} onChange={(e) => setPath(e.target.value)} placeholder="~/hexapod" />
          </label>
          <label>
            SSH port
            <input className="input mono" spellCheck={false} value={port} onChange={(e) => setPort(e.target.value)} />
          </label>
          <p className={`note${problem ? ' bad' : ''}`}>
            {problem || (
              <>
                The files are copied with this computer's own <code>ssh</code> and <code>tar</code>, signing in with your SSH key: no password is asked or kept. No key on the
                Pi yet? Run <code>ssh-copy-id {host}</code> once in a terminal.
              </>
            )}
          </p>
        </div>
        <div className="ide-pop-foot">
          <span className="grow" />
          <button className="btn sm" disabled={!!problem} onClick={() => void save(false)}>
            Save
          </button>
          <button className="btn sm primary" disabled={!!problem} onClick={() => void save(true)}>
            Save and deploy
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
