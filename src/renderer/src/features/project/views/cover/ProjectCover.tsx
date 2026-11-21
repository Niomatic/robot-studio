import { Box, Image, ImagePlus, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { dispatch, useApp } from '@/state/store';
import { DefaultProjectCover } from './DefaultProjectCover';
import { projectCoverFile } from './projectCoverFile';

export function ProjectCover() {
  const name = useApp((s) => s.project!.name);
  const sourceId = useApp((s) => s.project!.id);
  const hasParts = useApp((s) => !!s.project?.parts.length);
  const filePath = useApp((s) => s.filePath);
  const image = useApp((s) => s.project!.coverImageDataUrl);
  const connected = useApp((s) => s.connected);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const request = useRef(0);
  const action = image || hasParts ? 'Replace image' : 'Choose image';

  useEffect(() => () => { request.current++; }, []);

  const save = async (file?: File) => {
    if (busy || !connected) return;
    const run = ++request.current;
    const stillCurrent = () => {
      const current = useApp.getState();
      return request.current === run && current.project?.id === sourceId && current.filePath === filePath;
    };
    setBusy(true);
    setError('');
    try {
      const imageDataUrl = file ? await projectCoverFile(file) : null;
      if (!stillCurrent()) return;
      const result = await dispatch({ type: 'project.cover.set', imageDataUrl }, filePath);
      if (!stillCurrent()) return;
      if (!result) setError('The image change could not be saved.');
      else if (!file) trigger.current?.focus();
    } catch (cause) {
      if (stillCurrent()) setError((cause as Error).message);
    } finally {
      if (stillCurrent()) setBusy(false);
    }
  };

  return (
    <figure className="project-overview-cover" aria-busy={busy}>
      <button ref={trigger} type="button" className="project-cover-picker" aria-label={action}
        aria-disabled={busy || !connected} onClick={() => { if (!busy && connected) picker.current?.click(); }}>
        {image ? <img src={image} alt={`Project image for ${name}`} draggable={false} /> : <DefaultProjectCover name={name} />}
        <span className="project-cover-action"><ImagePlus size={14} aria-hidden="true" />{busy ? 'Updating image…' : action}</span>
      </button>
      <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Project image file" hidden onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) void save(file);
      }} />
      <figcaption>
        <span>{image ? <Image size={13} aria-hidden="true" /> : <Box size={13} aria-hidden="true" />}
          {image ? 'Custom image' : hasParts ? '3D render' : 'Project image'}</span>
        {image && <button type="button" className="btn ghost sm" disabled={busy || !connected} onClick={() => void save()}>
          <RotateCcw size={13} aria-hidden="true" /> Use default
        </button>}
      </figcaption>
      {error && <p className="project-overview-error" role="alert">{error}</p>}
    </figure>
  );
}
