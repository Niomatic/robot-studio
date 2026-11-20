import { AI_FORMAT_INFO } from '@core/ai/models';
import type { AiModel, TensorSpec } from '@core/ai/types';
import { TaskIcon } from '../TaskIcon';

function Tensor({ tensor }: { tensor: TensorSpec }) {
  return (
    <li className="ai-tensor">
      <b>{tensor.name}</b>
      <span>
        {tensor.dtype} [{tensor.shape.join(', ')}]
      </span>
    </li>
  );
}

/** What the model reads and what it gives, as a picture: its inputs, the model, its outputs — read from its file. */
export function ModelSignature({ model }: { model: AiModel }) {
  const known = !!(model.inputs?.length || model.outputs?.length);
  return (
    <section className="ai-block">
      <h3>What it reads and gives</h3>
      {known ? (
        <div className="ai-signature">
          <ul>{model.inputs?.map((t) => <Tensor key={t.name} tensor={t} />)}</ul>
          <div className="ai-signature-wire" aria-hidden />
          <div className={`ai-signature-model task-${model.task}`}>
            <TaskIcon task={model.task} size={18} />
            <b>{model.name}</b>
            <small>{AI_FORMAT_INFO[model.format].label}</small>
          </div>
          <div className="ai-signature-wire" aria-hidden />
          <ul>{model.outputs?.map((t) => <Tensor key={t.name} tensor={t} />)}</ul>
        </div>
      ) : (
        <p className="ai-quiet">
          {AI_FORMAT_INFO[model.format].read
            ? 'This file holds weights only: what the model reads and gives is decided by the code that builds its architecture.'
            : `Robot Studio does not read ${AI_FORMAT_INFO[model.format].label} files: ${AI_FORMAT_INFO[model.format].what.toLowerCase()}.`}
        </p>
      )}
      {known && <p className="ai-quiet">Read from {model.main}. A size written as a word or "?" is one that is not fixed — a batch, a sequence.</p>}
    </section>
  );
}
