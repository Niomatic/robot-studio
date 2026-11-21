import { ArrowRight } from 'lucide-react';
import type { AiTask } from '@core/ai/types';
import language from './art/language.svg';
import policy from './art/motion.svg';
import vision from './art/vision.svg';
import speech from './art/voice.svg';
import { CAPABILITIES } from './capabilities';
import './addWizard.css';

const ART = { vision, speech, policy, language };
const ORDER = ['vision', 'speech', 'policy', 'language'] as const;

/** The capability choices shared by the AI home and the first step of the wizard. */
export function CapabilityCards({ onChoose }: { onChoose(task: AiTask): void }) {
  return (
    <div className="ai-capability-grid">
      {ORDER.map((task) => (
        <button key={task} type="button" className={`ai-capability-card capability-${task}`} onClick={() => onChoose(task)}>
          <span className="ai-capability-art"><img src={ART[task]} alt="" width={240} height={120} /></span>
          <span className="ai-capability-copy">
            <span><strong>{CAPABILITIES[task].title}</strong><ArrowRight size={15} aria-hidden /></span>
            <small>{CAPABILITIES[task].description}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
