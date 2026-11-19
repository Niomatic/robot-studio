import { BatteryFull, Blocks, CircuitBoard, Cog, Component, Cpu, FileText, Layers, type LucideProps } from 'lucide-react';
import type { SchematicAddKind } from '@/features/wiring/schematicUi';

export function SchematicIcon({ kind, ...props }: LucideProps & { kind: SchematicAddKind | 'overview' | 'boards' | 'actuators' | 'batteries' | 'modules' }) {
  const Icon = kind === 'board' || kind === 'boards' ? CircuitBoard : kind === 'sheet' ? FileText : kind === 'component' ? Component : kind === 'actuator' || kind === 'actuators' ? Cog : kind === 'battery' || kind === 'batteries' ? BatteryFull : kind === 'module' || kind === 'modules' ? Cpu : kind === 'block' ? Blocks : Layers;
  return <Icon {...props} />;
}
