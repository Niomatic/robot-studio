import { ArrowRight, FileInput } from 'lucide-react';
import type { AiTask } from '@core/ai/types';
import language from './art/language.svg';
import policy from './art/motion.svg';
import vision from './art/vision.svg';
import speech from './art/voice.svg';
import { CAPABILITIES } from './capabilities';
import { CapabilityArt } from './overview/CapabilityArt';
import './addWizard.css';

const ART = { vision, speech, policy, language };
const ORDER = ['vision', 'speech', 'policy', 'language'] as const;
const OVERVIEW_DESCRIPTIONS = {
  vision: 'Recognise or locate objects.',
  speech: 'Turn speech into text.',
  policy: 'Let a model guide movement.',
  language: 'Understand or generate text.',
};

/** The capability choices shared by the AI home and the first step of the wizard. */
export function CapabilityCards({ onChoose, onImport, animated = false }: {
  onChoose(task: AiTask): void;
  onImport?(): void;
  animated?: boolean;
}) {
  return (
    <div className="ai-capability-grid">
      {ORDER.map((task) => (
        <button key={task} type="button" className={`ai-capability-card capability-${task}`} data-animated={animated || undefined}
          onClick={() => onChoose(task)}>
          <span className="ai-capability-art">
            {animated ? <CapabilityArt kind={task} /> : <img src={ART[task]} alt="" width={240} height={120} />}
          </span>
          <span className="ai-capability-copy">
            <span><strong>{CAPABILITIES[task].title}</strong><ArrowRight size={15} aria-hidden /></span>
            <small>{animated ? OVERVIEW_DESCRIPTIONS[task] : CAPABILITIES[task].description}</small>
          </span>
        </button>
      ))}
      {onImport && (
        <button type="button" className="ai-capability-card capability-import" data-animated={animated || undefined} onClick={onImport}>
          <span className="ai-capability-art">
            {animated ? <CapabilityArt kind="import" /> : <FileInput size={39} strokeWidth={1.45} aria-hidden />}
          </span>
          <span className="ai-capability-copy">
            <span><strong>Import files</strong><ArrowRight size={15} aria-hidden /></span>
            <small>{animated ? 'Add a model from this PC.' : 'Add a model from this computer.'}</small>
          </span>
        </button>
      )}
    </div>
  );
}
