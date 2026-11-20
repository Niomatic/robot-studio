import { FileBox, FolderOpen, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { bytesText, modelFolder } from '@core/ai/models';
import type { AiModel } from '@core/ai/types';
import type { Models } from '../useModels';

/** The model's files as they are in the project folder, and what is done with them: more files, read again, the folder, removal. */
export function ModelFiles({ model, tools }: { model: AiModel; tools: Models }) {
  const [path, setPath] = useState('');
  const [removing, setRemoving] = useState(false);
  const [alsoFiles, setAlsoFiles] = useState(false);
  const gone = new Set(tools.state?.missing[model.id] ?? []);
  const addTyped = async () => {
    if (path.trim() && (await tools.add({ id: model.id, path: path.trim() }))) setPath('');
  };
  return (
    <section className="ai-block" id="ai-block-files">
      <h3>
        Files <span>{modelFolder(model.id)}/</span>
      </h3>
      <ul className="ai-files">
        {model.files.map((file) => (
          <li key={file.path} className={gone.has(file.path) ? 'gone' : ''}>
            <FileBox size={14} />
            <b>{file.path}</b>
            {file.path === model.main && <span className="ai-tag">the model</span>}
            {gone.has(file.path) && <span className="ai-tag err">not on this computer</span>}
            <small title={file.sha256 ? `SHA-256 ${file.sha256}` : undefined}>{bytesText(file.bytes)}</small>
          </li>
        ))}
      </ul>
      <div className="ai-file-actions">
        {tools.desktop ? (
          <button className="btn sm" title="A configuration, a tokenizer, the file an ONNX model keeps its weights in" onClick={() => void tools.add({ id: model.id })}>
            <Plus size={13} /> Add a file…
          </button>
        ) : (
          <span className="ai-path">
            <input className="input" value={path} placeholder="Full path of a file to add" onChange={(e) => setPath(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void addTyped()} />
            <button className="btn sm" disabled={!path.trim()} onClick={() => void addTyped()}>
              Add
            </button>
          </span>
        )}
        <button className="btn sm ghost" title="Reads its files again as they are on disk now: after one was replaced" onClick={() => void tools.reread(model.id)}>
          <RefreshCw size={13} /> Read again
        </button>
        {tools.desktop && (
          <button className="btn sm ghost" onClick={() => tools.reveal(model.id)}>
            <FolderOpen size={13} /> Show the folder
          </button>
        )}
        <button className="btn sm ghost danger ai-remove" onClick={() => setRemoving(!removing)}>
          <Trash2 size={13} /> Remove…
        </button>
      </div>
      {removing && (
        <div className="ai-confirm">
          <p>
            Take <b>{model.name}</b> out of the project? Its files stay in the project folder, so Undo brings it back whole.
          </p>
          <label>
            <input type="checkbox" checked={alsoFiles} onChange={(e) => setAlsoFiles(e.target.checked)} /> Also delete its files from the project folder — this cannot be undone
          </label>
          <div>
            <button className="btn sm" onClick={() => setRemoving(false)}>
              Keep it
            </button>
            <button className="btn sm danger" onClick={() => void tools.remove(model, alsoFiles)}>
              {alsoFiles ? 'Remove and delete its files' : 'Remove from the project'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
