import { ArrowDown, Download } from 'lucide-react';
import { pipelineLabel, type ModelChoice, type TaskExample } from './capabilities';
import { PipelineTile } from './TaskPicker';
import { pipelineHelp } from './taskInfo';

export function ExampleFlow({ example, label }: { example: TaskExample; label: string }) {
  return (
    <div className="ai-model-example">
      <h3>{label}</h3>
      <dl>
        <div><dt>Input</dt><dd>{example.input}</dd></div>
        <div className="ai-example-output"><ArrowDown size={13} aria-hidden /><div><dt>Output</dt><dd>{example.output}</dd></div></div>
      </dl>
    </div>
  );
}

export function ModelExample({ choice }: { choice: ModelChoice }) {
  const example = choice.example ?? pipelineHelp(choice.pipeline)?.example;
  return example ? <ExampleFlow example={example} label={choice.example ? 'Example use' : 'Typical input and output for this task'} /> : null;
}

export function ModelPurpose({ choice }: { choice: ModelChoice }) {
  return (
    <>
      <div className="ai-model-purpose-heading">
        <PipelineTile task={choice.task} pipeline={choice.pipeline} />
        <div><h2>{choice.title}</h2><p>{pipelineLabel(choice.task, choice.pipeline)} · {choice.source}</p></div>
      </div>
      <p className="ai-wizard-muted">{choice.note}</p>
      <ModelExample choice={choice} />
      {'repo' in choice ? (
        <>
          {(choice.library || choice.datasets?.length || choice.downloads !== undefined) ? (
            <dl className="ai-wizard-facts">
              {choice.library ? <div><dt>Library</dt><dd>{choice.library}</dd></div> : null}
              {choice.datasets?.length ? <div><dt>Datasets</dt><dd>{choice.datasets.join(', ')}</dd></div> : null}
              {choice.downloads !== undefined ? <div><dt>Hub downloads</dt><dd>{choice.downloads.toLocaleString()}</dd></div> : null}
            </dl>
          ) : null}
          <a className="link" href={`https://huggingface.co/${choice.repo}`} target="_blank" rel="noreferrer">Read model card</a>
        </>
      ) : null}
    </>
  );
}

const compactNumber = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

export function ModelChoiceRow({ choice, selected, disabled, onClick }: {
  choice: ModelChoice; selected: boolean; disabled: boolean; onClick(): void;
}) {
  const downloads = 'downloads' in choice ? choice.downloads : undefined;
  const library = 'library' in choice ? choice.library : undefined;
  return (
    <button type="button" className="ai-wizard-choice" aria-pressed={selected} disabled={disabled} onClick={onClick}>
      <PipelineTile task={choice.task} pipeline={choice.pipeline} />
      <span className="ai-wizard-choice-body">
        <span className="ai-wizard-choice-heading">
          <strong dir="auto">{choice.title}</strong>
          {choice.badge ? <span className={`ai-wizard-badge ${choice.kind === 'example' ? 'ready' : choice.kind === 'training' ? 'active' : 'attention'}`}>{choice.badge}</span> : null}
        </span>
        <span className="ai-wizard-choice-note">{choice.note}</span>
        <small className="ai-wizard-choice-meta">
          <span>{pipelineLabel(choice.task, choice.pipeline)}</span>
          <span>{choice.source}</span>
          {library ? <span>{library}</span> : null}
          {downloads !== undefined ? <span><Download size={12} aria-hidden /> {compactNumber.format(downloads)} downloads</span> : null}
        </small>
      </span>
    </button>
  );
}
