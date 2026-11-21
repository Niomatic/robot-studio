import { Play } from 'lucide-react';
import { useState } from 'react';
import { standardMakingGuide, type MakingGuideRef } from '@core/makingGuides';
import { GuideArt } from './GuideArt';
import { GuideDialog } from './GuideDialog';
import './makingGuide.css';

export function GuideButton({ guide, part, note }: { guide: MakingGuideRef; part: string; note?: string }) {
  const [open, setOpen] = useState(false);
  const model = guide.kind === 'custom' ? { title: guide.title, phases: guide.frames } : standardMakingGuide(guide.id);
  if (!model?.phases.length) return null;
  return (
    <>
      <button type="button" className="mg-trigger" aria-label={`Watch guide: ${model.title} · ${part}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className="mg-thumb"><GuideArt guide={guide} phase={0} /></span>
        <span className="mg-trigger-label"><Play size={12} aria-hidden="true" /> Guide</span>
      </button>
      {open && <GuideDialog guide={guide} title={model.title} phases={model.phases} part={part} note={note} close={() => setOpen(false)} />}
    </>
  );
}
