import { Boxes } from 'lucide-react';

export function AssemblyCategory({ count, selected, onClick }: { count: number; selected: boolean; onClick(): void }) {
  return (
    <button className="parts-process parts-assembly-category" aria-pressed={selected} onClick={onClick}>
      <span className="parts-process-count">{count} {count === 1 ? 'assembly' : 'assemblies'}</span>
      <Boxes aria-hidden="true" strokeWidth={1.15} size={52} />
      <strong>Assembly</strong>
      <small>Parts arranged together</small>
    </button>
  );
}
