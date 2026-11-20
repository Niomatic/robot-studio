import { BrainCircuit, Cloud, HardDrive } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp, useLookup } from '@/state/store';
import { AddModelDialog } from './add/AddModelDialog';
import { modelFindings } from './aiModel';
import { ModelList } from './ModelList';
import { ModelSheet } from './sheet/ModelSheet';
import { useModels } from './useModels';
import './ai.css';

/** The model shown, kept while the person visits other places. */
let lastModel: string | null = null;

/**
 * The AI place (brief 220): the robot's AI models — every trained network it runs — made and managed in one place of
 * their own. On the left the models by what they are for; on the right the one that is picked: what it reads and
 * gives, the computer it runs on, what that computer's code is given, its files. The Code place only uses a model.
 */
export function AiView() {
  const project = useApp((s) => s.project);
  const lookup = useLookup();
  const tools = useModels();
  const [picked, setPicked] = useState<string | null>(lastModel);
  const [adding, setAdding] = useState<'computer' | 'hub' | null>(null);
  const pick = (id: string | null) => {
    lastModel = id;
    setPicked(id);
  };
  const model = tools.models.find((m) => m.id === picked) ?? tools.models[0];
  const findings = useMemo(() => (project ? modelFindings(project, lookup, tools.state?.missing) : new Map()), [project, lookup, tools.state]);

  // A model that went (removed, another project) is no longer the one shown.
  useEffect(() => {
    if (picked && !tools.models.some((m) => m.id === picked)) pick(null);
  }, [picked, tools.models]);

  if (!project) return null;
  return (
    <div className="ai-place">
      <ModelList models={tools.models} parts={project.parts} findings={findings} selected={model?.id ?? null} onPick={pick} onAdd={() => setAdding('computer')} />
      {model ? (
        <ModelSheet key={model.id} model={model} findings={findings.get(model.id) ?? []} tools={tools} />
      ) : (
        <section className="float ai-sheet ai-none">
          <div className="ai-none-box">
            <span className="ai-none-icon">
              <BrainCircuit size={26} />
            </span>
            <h2>The robot has no AI model yet</h2>
            <p>
              A model is the robot's trained brain: a policy that walks or grasps, a network that sees, one that understands speech or language. It is made and managed here — its weights, where it came from, which computer of the robot runs it — and the robot's code only uses it.
            </p>
            <div className="ai-none-ways">
              <button className="btn primary" onClick={() => setAdding('computer')}>
                <HardDrive size={14} /> Bring one in from this computer
              </button>
              <button className="btn" onClick={() => setAdding('hub')}>
                <Cloud size={14} /> Find one on Hugging Face
              </button>
            </div>
          </div>
        </section>
      )}
      {adding && (
        <AddModelDialog
          tools={tools}
          start={adding}
          onClose={() => setAdding(null)}
          onDone={(id) => {
            setAdding(null);
            pick(id);
          }}
        />
      )}
    </div>
  );
}
