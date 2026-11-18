import { memo } from 'react';
import type { PcbScopedRule } from '@core/pcbScopedRules';

interface Props { rules: PcbScopedRule[] | undefined; scale: number }

/**
 * The areas of the board's area rules (brief 159), as Altium draws a room: a dashed outline in the rules' colour, its name
 * and what it asks at a corner. Not picked or dragged here: they are edited in Board setup → Scoped rules.
 */
export const BoardRuleAreas = memo(function BoardRuleAreas({ rules, scale }: Props) {
  const areas = (rules ?? []).filter((rule) => rule.scope.kind === 'area');
  if (!areas.length) return null;
  const k = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return <g className="pcb-rule-areas" pointerEvents="none">
    {areas.map((rule) => {
      if (rule.scope.kind !== 'area') return null;
      const points = rule.scope.polygon, top = points.reduce((best, point) => point[1] < best[1] || (point[1] === best[1] && point[0] < best[0]) ? point : best);
      const asks = [rule.clearance !== undefined ? `clearance ${rule.clearance}` : '', rule.trackWidth?.min !== undefined ? `track ≥ ${rule.trackWidth.min}` : '', rule.trackWidth?.max !== undefined ? `track ≤ ${rule.trackWidth.max}` : ''].filter(Boolean).join(' · ');
      return <g key={rule.id} data-rule-area={rule.id} opacity={rule.disabled ? .4 : 1}>
        <polygon points={points.map((point) => point.join(',')).join(' ')} fill="var(--pcb-rule-area)" fillOpacity={.06} stroke="var(--pcb-rule-area)" strokeWidth={1.2 / k} strokeDasharray={`${6 / k} ${4 / k}`} />
        <text x={top[0] + 4 / k} y={top[1] + 12 / k} fontSize={10.5 / k} fontFamily="var(--font)" fontWeight={600} fill="var(--pcb-rule-area)">{rule.name}{rule.disabled ? ' (off)' : ''}</text>
        <text x={top[0] + 4 / k} y={top[1] + 24 / k} fontSize={9.5 / k} fontFamily="var(--mono)" fill="var(--pcb-rule-area)" fillOpacity={.85}>{asks} mm</text>
      </g>;
    })}
  </g>;
});
