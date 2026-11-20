import { CodeXml } from 'lucide-react';
import { deployedPath } from '@core/ai/models';
import type { AiModel } from '@core/ai/types';
import { generatedNames, languageOf } from '@core/codegen';
import { ident } from '@core/codegen/emit';
import { useApp, useLookup } from '@/state/store';

/** How a program gets at the model, in the language of the board it runs on: the generated file's own names. */
function example(model: AiModel, python: boolean): string {
  if (python) return `from robot_ai import MODELS\n\nmodel = MODELS["${model.id}"]\nmodel["file"]     # "${deployedPath(model.id, model.main)}"\nmodel["inputs"]   # its tensors: name, type, shape`;
  const name = `MODEL_${ident(model.id)}`;
  return `#include "robot_ai.h"\n\n${name}_FILE   // "${deployedPath(model.id, model.main)}"\nROBOT_AI_MODELS[${name}]   // its name, format and file`;
}

/**
 * The code side of a model (brief 220). The AI place makes and manages the model; the code of the computer it runs
 * on only uses it — through a file Robot Studio writes for that computer, which names the model's file and tensors.
 */
export function InCode({ model }: { model: AiModel }) {
  const project = useApp((s) => s.project)!;
  const openCode = useApp((s) => s.openCode);
  const lookup = useLookup();
  const host = project.parts.find((p) => p.id === model.runsOn);
  const def = host && lookup(host.moduleId);
  const file = def?.programmable ? generatedNames(def).find((g) => g.id === 'ai')!.path : null;
  return (
    <section className="ai-block" id="ai-block-code">
      <h3>How code uses it</h3>
      {!host ? (
        <p className="ai-quiet">Once the model is on a computer, that computer's code is given a file that names this model, where its file is and what it reads and gives. Code never holds the weights or their making: it loads the model and calls it.</p>
      ) : !file ? (
        <p className="ai-quiet">
          {host.name} is not programmed in Robot Studio, so no code here is given the model. Its files are in the project folder for whatever runs on it.
        </p>
      ) : (
        <>
          <p className="ai-quiet">
            The code of {host.name} is given <b>{file}</b>, written from this page and read only. When that code is run or deployed, the model's files are copied beside it, under <code>models/{model.id}/</code>.
          </p>
          <pre className="ai-code">{example(model, languageOf(def!) === 'python')}</pre>
          <button className="btn" onClick={() => openCode({ partId: host.id, path: file, line: 1 })}>
            <CodeXml size={14} /> Open {file} in Code
          </button>
        </>
      )}
    </section>
  );
}
