import { ClipboardList, Image as ImageIcon, MessageSquareText } from 'lucide-react';
import type { MakingGuideDetail, MakingGuidePhase } from '@core/makingGuides';

interface Props {
  phases: readonly MakingGuidePhase[];
  details?: readonly MakingGuideDetail[];
  current: number;
  playing: boolean;
  note?: string;
  select(index: number): void;
}

export function GuideSteps({ phases, details, current, playing, note, select }: Props) {
  return (
    <div className="mg-steps">
      <ol className="mg-step-list" aria-label="Guide steps">
        {phases.map((phase, index) => {
          const detail = details?.find((item) => item.phase === index + 1);
          const selected = index === current;
          const DetailIcon = detail?.images?.length ? ImageIcon : MessageSquareText;
          return (
            <li key={index} className={selected ? 'is-current' : undefined}>
              <button type="button" className="mg-step" aria-current={selected ? 'step' : undefined} onClick={() => select(index)}>
                <span className="mg-step-number">{index + 1}</span>
                <strong>{phase.title}</strong>
                {detail && <DetailIcon size={14} aria-hidden="true" />}
              </button>
              {selected && (
                <div className="mg-step-branches" aria-live={playing ? 'off' : 'polite'}>
                  <p>{phase.description}</p>
                  {detail && (
                    <section className="mg-step-detail" aria-label="Project details">
                      <strong>Project details</strong>
                      {detail.text && <p>{detail.text}</p>}
                      {detail.images?.map((image, imageIndex) => (
                        <figure key={imageIndex} className="mg-step-image">
                          <img src={image.dataUrl} alt={image.alt} decoding="async" />
                          {image.caption && <figcaption>{image.caption}</figcaption>}
                        </figure>
                      ))}
                    </section>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {note && (
        <aside className="mg-part-note">
          <ClipboardList size={15} aria-hidden="true" />
          <div><strong>Part instructions</strong><p>{note}</p></div>
        </aside>
      )}
    </div>
  );
}
