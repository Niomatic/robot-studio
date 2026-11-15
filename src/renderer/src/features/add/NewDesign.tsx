import { ArrowRight } from 'lucide-react';
import { TEMPLATES } from '@core/templates';
import { useApp } from '@/state/store';
import '@/features/inspector/inspector.css';

/** A part made for this robot is designed in the Parts place: this says so, shows what can be made there, and goes there. */
export function NewDesign({ onDone }: { onDone: () => void }) {
  const setWorkspace = useApp((s) => s.setWorkspace);
  return (
    <div className="add-form">
      <p className="add-lead">
        A part made to measure for this robot is designed in the Parts place: pick a shape, set its measures, and it becomes a real solid that can be 3D printed or machined. Once it exists it is in the catalogue here, marked “Made here”, and can
        be added like any other part.
      </p>
      <div className="section-title">Shapes to start from</div>
      <div className="facts" style={{ marginTop: 0 }}>
        {TEMPLATES.map((t) => (
          <span key={t.id} className="fact" title={t.description}>
            {t.name}
          </span>
        ))}
      </div>
      <div className="add-form-foot">
        <button
          className="btn primary"
          onClick={() => {
            onDone();
            setWorkspace('mechanical');
          }}
        >
          Design one in Parts <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}
