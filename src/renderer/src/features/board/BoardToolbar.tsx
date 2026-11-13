import { Eye, EyeOff, MousePointer2, RotateCw, Route, Scan, Trash2 } from 'lucide-react';
import type { PcbSide } from '@core/types';

interface BoardToolbarProps {
  tool: 'select' | 'route';
  setTool(tool: 'select' | 'route'): void;
  /** The layer new copper goes on, and which layers are shown. */
  layer: PcbSide;
  setLayer(layer: PcbSide): void;
  shown: Record<PcbSide, boolean>;
  toggleShown(layer: PcbSide): void;
  canRotate: boolean;
  canRemove: boolean;
  onRotate(): void;
  onRemove(): void;
  onFit(): void;
}

const LAYERS: { id: PcbSide; label: string; color: string }[] = [
  { id: 'top', label: 'Top', color: 'var(--copper-top)' },
  { id: 'bottom', label: 'Bottom', color: 'var(--copper-bottom)' },
];

/** The board's tools, one row: arrange, draw copper by hand, the two layers, the selection. */
export function BoardToolbar({ tool, setTool, layer, setLayer, shown, toggleShown, canRotate, canRemove, onRotate, onRemove, onFit }: BoardToolbarProps) {
  return (
    <div className="view-toolbar">
      <button className={`icon-btn ${tool === 'select' ? 'on' : ''}`} title="Arrange: drag parts on the board (V)" onClick={() => setTool('select')}>
        <MousePointer2 size={16} />
      </button>
      <button className={`icon-btn ${tool === 'route' ? 'on' : ''}`} title="Draw copper by hand: click a pad, click corners, click a pad of the same net (X)" onClick={() => setTool('route')}>
        <Route size={16} />
      </button>
      <div className="sep" />
      {LAYERS.map((l) => (
        <span key={l.id} className={`layer-chip ${layer === l.id ? 'on' : ''} ${shown[l.id] ? '' : 'hidden'}`}>
          <button className="name" title={`Draw on the ${l.label.toLowerCase()} copper layer`} onClick={() => setLayer(l.id)}>
            <span className="dot" style={{ background: l.color }} />
            {l.label}
          </button>
          <button className="eye" title={shown[l.id] ? `Hide the ${l.label.toLowerCase()} copper` : `Show the ${l.label.toLowerCase()} copper`} onClick={() => toggleShown(l.id)}>
            {shown[l.id] ? <Eye size={12} /> : <EyeOff size={12} />}
          </button>
        </span>
      ))}
      <div className="sep" />
      <button className="icon-btn" title="Turn the selected part a quarter (R)" disabled={!canRotate} onClick={onRotate}>
        <RotateCw size={16} />
      </button>
      <button className="icon-btn" title="Remove the selected copper, or take the selected part off the board (Del)" disabled={!canRemove} onClick={onRemove}>
        <Trash2 size={16} />
      </button>
      <button className="icon-btn" title="Fit the board in the view" onClick={onFit}>
        <Scan size={16} />
      </button>
    </div>
  );
}
