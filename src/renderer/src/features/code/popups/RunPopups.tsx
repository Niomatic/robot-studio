import { Settings2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { checkDeployTarget } from '@core/deploy';
import { client } from '@/state/api';
import { pythonEnvironmentDetail, selectProjectEnvironment, useProjectEnvironmentId, usePythonEnvironments } from '@/state/pythonEnvironments';
import { dispatch, request, useApp } from '@/state/store';
import { matchScore } from '../model/match';
import { useCode } from '../ide/codeStore';
import { ListPopup, type ListItem } from './ListPopup';

const close = () => useCode.getState().setPopup(null);

/** The project selects a shared profile for its local Python runs. */
export function EnvironmentPopup() {
  const { state } = usePythonEnvironments();
  const selected = useProjectEnvironmentId();
  const filePath = useApp((s) => s.filePath);
  const missing = !!state && !!selected && !state.environments.some((item) => item.id === selected);
  const items = useCallback(
    (q: string): ListItem[] => {
      const pick = (id: string) => {
        if (id !== selected) void selectProjectEnvironment(id, filePath);
      };
      const icon = <span className="ide-fi py">py</span>;
      const rows: ListItem[] = (state?.environments ?? [])
        .filter((item) => item.available || item.id === selected)
        .filter((item) => !q || matchScore(q, item.name) > 0 || matchScore(q, item.version ?? '') > 0)
        .map((item) => ({
          key: item.id,
          icon,
          label: item.name,
          detail: pythonEnvironmentDetail(item),
          right: [item.id === selected && 'Selected', !item.available && 'Unavailable'].filter(Boolean).join(' · '),
          run: () => pick(item.id),
        }));
      if (!q || matchScore(q, 'System Python') > 0) rows.unshift({ key: '', icon, label: 'System Python', detail: 'Uses this computer’s Python setting', right: !selected ? 'Selected' : undefined, run: () => pick('') });
      rows.sort((a, b) => Number(b.key === selected) - Number(a.key === selected));
      if (!client.view) rows.push({
        key: 'manage',
        icon: <Settings2 size={14} />,
        label: 'Manage environments',
        detail: 'Settings',
        run: () => useApp.getState().openSettings('environments'),
      });
      return rows;
    },
    [state, selected, filePath],
  );
  return (
    <ListPopup
      title="Project environment"
      placeholder="Filter environments"
      items={items}
      width={620}
      onClose={close}
      footer={
        <>
          <span>{missing ? 'The saved environment is unavailable.' : '↑ ↓ move · Enter select · Esc close'}</span>
          {client.view && <span>Manage in Settings → Environments in the main window</span>}
        </>
      }
    />
  );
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
