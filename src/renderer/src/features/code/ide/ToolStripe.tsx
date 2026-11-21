import { useCode } from './codeStore';
import { TOOL_WINDOWS, type ToolId } from './toolWindows';

/**
 * A stripe of tool window buttons along the edge of the place, as JetBrains has them — with the
 * name under each icon (brief 39: an icon alone tells a person nothing). The left stripe holds
 * the left windows at the top and the bottom windows at its foot.
 */
export function ToolStripe({ edge, badges }: { edge: 'left' | 'right'; badges: Partial<Record<ToolId, number>> }) {
  const open = useCode((s) => s.open);
  const toggle = useCode((s) => s.toggleTool);
  const button = (id: ToolId) => {
    const t = TOOL_WINDOWS.find((w) => w.id === id)!;
    const Icon = t.icon;
    const on = open[t.side] === id;
    const badge = badges[id];
    return (
      <button key={id} className={`ide-sbtn${on ? ' on' : ''}${id === 'agent' ? ' agent' : ''}`} aria-pressed={on} title={`${t.name}${t.keys ? ` (${t.keys})` : ''} — ${t.about}`} onClick={() => toggle(id)}>
        <Icon size={16} />
        <span>{t.name}</span>
        {badge ? <i className="badge">{badge > 99 ? '99+' : badge}</i> : null}
      </button>
    );
  };
  const ids = (side: 'left' | 'bottom' | 'right') => TOOL_WINDOWS.filter((t) => t.side === side).map((t) => t.id);
  return (
    <nav className={`ide-stripe ${edge}`}>
      <div className="grp">{(edge === 'left' ? ids('left') : ids('right')).map(button)}</div>
      <div className="grp">{edge === 'left' ? ids('bottom').map(button) : null}</div>
    </nav>
  );
}
