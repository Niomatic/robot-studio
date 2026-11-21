import { PencilRuler } from 'lucide-react';
import { useApp } from '@/state/store';
import '@/features/inspector/inspector.css';

/** New Part uses the same workspace from the Robot and Parts entry points. */
export function NewDesign({ onDone }: { onDone: () => void }) {
  const openWindow = useApp((s) => s.openWindow);
  return (
    <div className="add-form">
      <p className="add-lead">
        Start with a sketch or choose a starting shape. Saved designs appear in Parts and can be placed in the robot.
      </p>
      <div className="add-form-foot">
        <button
          className="btn primary"
          onClick={() => {
            onDone();
            openWindow({ newDesign: crypto.randomUUID() });
          }}
        >
          <PencilRuler size={14} /> New part
        </button>
      </div>
    </div>
  );
}
