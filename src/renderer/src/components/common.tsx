import {
  Battery,
  Bolt,
  Box,
  CircleDot,
  Cog,
  Cpu,
  Disc,
  Monitor,
  Radio,
  Ruler,
  ScanEye,
  Shapes,
  Workflow,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import type { Category, ModuleDef } from '@core/types';

export const CATEGORY_ICON: Record<Category, LucideIcon> = {
  bearing: CircleDot,
  motor: Cog,
  controller: Cpu,
  driver: Zap,
  sensor: ScanEye,
  power: Battery,
  comms: Radio,
  display: Monitor,
  fastener: Bolt,
  structure: Box,
  transmission: Workflow,
  linear: Ruler,
  wheel: Disc,
  custom: Shapes,
};

export function CategoryIcon({ category, size = 15 }: { category: Category; size?: number }) {
  const Icon = CATEGORY_ICON[category] ?? Shapes;
  return <Icon size={size} />;
}

/** One-line technical summary shown under a module name. */
export function moduleSummary(m: ModuleDef): string {
  const s = m.specs;
  if (m.category === 'bearing' && s.bore_mm !== undefined) return `${m.subcategory} · Ø${s.bore_mm} bore`;
  if (m.category === 'motor' && s.holding_torque_Nm !== undefined) return `${m.subcategory} · ${s.holding_torque_Nm} N·m`;
  if (m.category === 'motor' && s.stall_torque_kgcm !== undefined) return `${m.subcategory} · ${s.stall_torque_kgcm} kg·cm`;
  if (m.category === 'controller' && s.mcu !== undefined) return `${s.mcu} · ${s.logic_V} V logic`;
  return m.subcategory ?? '';
}

export const specLabel = (key: string): string => {
  const units: [RegExp, string][] = [
    [/_mm$/, 'mm'], [/_V$/, 'V'], [/_A$/, 'A'], [/_Nm$/, 'N·m'], [/_N$/, 'N'], [/_rpm$/, 'rpm'], [/_kgcm$/, 'kg·cm'], [/_deg$/, '°'],
    [/_ohm$/, 'Ω'], [/_mAh$/, 'mAh'], [/_Wh$/, 'Wh'], [/_MHz$/, 'MHz'], [/_GHz$/, 'GHz'], [/_kB$/, 'kB'], [/_MB$/, 'MB'], [/_kg$/, 'kg'],
    [/_W$/, 'W'], [/_mA$/, 'mA'], [/_pct$/, '%'], [/_kHz$/, 'kHz'], [/_m$/, 'm'], [/_cm$/, 'cm'], [/_g$/, 'g'], [/_C$/, 'C'], [/_in$/, 'in'], [/_dps$/, '°/s'],
  ];
  for (const [re, unit] of units) {
    if (re.test(key)) return `${key.replace(re, '').replace(/_/g, ' ')} (${unit})`;
  }
  return key.replace(/_/g, ' ');
};

interface NumberFieldProps {
  value: number;
  onCommit(v: number): void;
  step?: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  className?: string;
  title?: string;
}

/** Numeric input that commits on Enter or blur and reverts on Escape. */
export function NumberField({ value, onCommit, step = 1, min, max, disabled, className = '', title }: NumberFieldProps) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  const commit = () => {
    const n = Number(text);
    if (text.trim() === '' || !Number.isFinite(n)) {
      setText(String(value));
      return;
    }
    const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
    setText(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
    else if (e.key === 'Escape') {
      setText(String(value));
      (e.target as HTMLInputElement).blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const n = Number(text);
      if (!Number.isFinite(n)) return;
      const d = (e.shiftKey ? step * 10 : step) * (e.key === 'ArrowUp' ? 1 : -1);
      const next = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, Math.round((n + d) * 1000) / 1000));
      setText(String(next));
      if (next !== value) onCommit(next);
    }
    e.stopPropagation();
  };

  return (
    <input
      className={`input num ${className}`}
      value={text}
      disabled={disabled}
      title={title}
      spellCheck={false}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={onKey}
      onFocus={(e) => e.target.select()}
    />
  );
}

interface TextFieldProps {
  value: string;
  onCommit(v: string): void;
  className?: string;
  placeholder?: string;
  /** Let the field be cleared (commits ""); otherwise an empty value reverts. */
  allowEmpty?: boolean;
}

export function TextField({ value, onCommit, className = 'input', placeholder, allowEmpty = false }: TextFieldProps) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <input
      className={className}
      value={text}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if ((text.trim() || allowEmpty) && text.trim() !== value) onCommit(text.trim());
        else setText(value);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setText(value);
          (e.target as HTMLInputElement).blur();
        }
        e.stopPropagation();
      }}
    />
  );
}

export const AUTO_NET = /^N\$\d+$/;

/** Stable colour for a net: red for supplies, grey for ground, a hashed hue for signals. */
export function netColor(name: string): string {
  const n = name.toUpperCase();
  if (n === 'GND' || n.startsWith('GND_') || n === 'AGND') return 'var(--net-ground)';
  if (/^\d+V\d*(_\d+)?$/.test(n) || /^(VCC|VDD|VIN|VBAT|VMOT|VM|VBUS)/.test(n)) return 'var(--net-power)';
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return `hsl(${150 + (h % 150)}, 72%, 64%)`;
}
